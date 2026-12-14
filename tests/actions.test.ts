import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { authorizationUrl, AuthJobs, checkServer, checkServers } from "../src/actions";
import type { Server } from "../src/model";

function makeServer(overrides: Partial<Server> = {}): Server {
  return {
    id: "test",
    name: "docs",
    harness: "OpenCode",
    source: "/tmp/test/opencode.json",
    scope: "user",
    project: null,
    transport: "http",
    state: "configured",
    ...overrides,
  };
}

test("only authorization links without credentials are returned", () => {
  const url =
    "https://example.com/authorize?client_id=sample&response_type=code";
  assert.equal(authorizationUrl("Open " + url), url);
  for (const unsafe of [
    url + "&access_token=secret",
    url + "&code=secret",
    url.replace("https://", "https://user:pass@"),
    url.replace("https:", "http:"),
  ])
    assert.equal(authorizationUrl(unsafe), null);
});

test("reads the link from terminal hyperlink output", () => {
  const url =
    "https://example.com/authorize?response_type=code&client_id=sample&resource=https%3A%2F%2Fmcp.example.com%2F";
  assert.equal(
    authorizationUrl(
      `If the browser didn't open, visit:\r\n  \x1b]8;;${url}\x07${url}\x1b]8;;\x07\r\n`,
    ),
    url,
  );
});

test("probes remote servers without exposing endpoint details", async () => {
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const directory = await mkdtemp(join(tmpdir(), "mcp-probe-test-"));
  const config = join(directory, "opencode.json");
  const writeEntry = async (entry: unknown) => {
    await writeFile(config, JSON.stringify({ mcp: { docs: entry } }));
  };
  let mode: "ok" | "auth" = "ok";
  const http = createServer((_req, res) => {
    if (mode === "auth") {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: {} }));
  });
  await new Promise<void>((resolve) =>
    http.listen(0, "127.0.0.1", resolve),
  );
  try {
    const port = (http.address() as AddressInfo).port;
    const url = `http://127.0.0.1:${port}/mcp`;
    const server = makeServer({ source: config });

    await writeEntry({ type: "remote", url });
    const connected = await checkServer(server);
    assert.equal(connected.state, "connected");
    assert.ok(!JSON.stringify(connected).includes("127.0.0.1"));

    mode = "auth";
    const auth = await checkServer(server);
    assert.equal(auth.state, "auth-required");
    assert.ok(!JSON.stringify(auth).includes("127.0.0.1"));
    mode = "ok";

    await writeEntry({ type: "sse", url });
    assert.equal((await checkServer(server)).state, "manual");

    await writeEntry({ type: "remote", url, enabled: false });
    const disabled = await checkServer(server);
    assert.equal(disabled.state, "unknown");
    assert.match(disabled.message, /Disabled in OpenCode/);

    await writeEntry({
      type: "local",
      command: ["definitely-not-a-real-binary-xyz"],
    });
    assert.equal((await checkServer(server)).state, "unknown");

    await assert.rejects(
      checkServers([server, makeServer({ id: "other", harness: "OMP" })]),
      /Mixed harness contexts/,
    );
  } finally {
    http.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("stdio flows give manual guidance with the harness login command", () => {
  const jobs = new AuthJobs();
  try {
    const local = makeServer({ transport: "stdio" });
    assert.equal(jobs.start(local).state, "manual");
    assert.equal(
      jobs.start(local).command,
      "'opencode' 'mcp' 'auth' '--' 'docs'",
    );
    assert.equal(
      jobs.start({ ...local, harness: "OMP" }).command,
      "'omp' 'mcp' 'login' '--' 'docs'",
    );
    assert.equal(
      jobs.start({ ...local, harness: "Antigravity CLI" }).command,
      "'agy' 'mcp' 'login' '--' 'docs'",
    );
    assert.equal(jobs.poll("missing").state, "failed");
  } finally {
    jobs.dispose();
  }
});

test("sign-in jobs expose only the login link, deduplicate, and cancel", async () => {
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const directory = await mkdtemp(join(tmpdir(), "mcp-auth-test-"));
  const originalPath = process.env.PATH;
  const jobs = new AuthJobs();
  try {
    await writeFile(
      join(directory, "opencode"),
      '#!/bin/sh\necho "private-token-not-for-ui"\necho "https://example.com/authorize?client_id=test&response_type=code"\nexec sleep 30\n',
      { mode: 0o700 },
    );
    process.env.PATH = directory + ":" + originalPath;
    const server = makeServer();
    const started = jobs.start(server);
    assert.equal(started.state, "waiting");
    assert.ok(started.taskId);
    assert.equal(jobs.start(server).taskId, started.taskId);
    for (let i = 0; i < 100 && !jobs.poll(started.taskId!).url; i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(
      jobs.poll(started.taskId!).url,
      "https://example.com/authorize?client_id=test&response_type=code",
    );
    assert.ok(
      !JSON.stringify(jobs.poll(started.taskId!)).includes("private-token"),
    );
    assert.equal(jobs.stop(started.taskId!).state, "failed");
    assert.equal(jobs.poll(started.taskId!).url, null);
  } finally {
    jobs.dispose();
    process.env.PATH = originalPath;
    await rm(directory, { recursive: true, force: true });
  }
});
