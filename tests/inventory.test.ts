import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { scanInventory } from "../src/inventory";

async function fixture(
  run: (
    home: string,
    put: (path: string, content: string) => Promise<void>,
  ) => Promise<void>,
) {
  const home = await mkdtemp(join(tmpdir(), "mcp-inventory-"));
  try {
    await run(home, async (path, content) => {
      const file = join(home, path);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, content);
    });
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

test("reads three harness formats and excludes launch details and credentials", async () =>
  fixture(async (home, put) => {
    await put(
      ".omp/agent/mcp.json",
      JSON.stringify({
        mcpServers: {
          docs: {
            command: "SECRET_COMMAND",
            args: ["SECRET_ARG"],
            env: { TOKEN: "SECRET_ENV" },
          },
          remote: {
            url: "https://SECRET_URL",
            headers: { Authorization: "SECRET_HEADER" },
          },
        },
      }),
    );
    await put(
      ".gemini/config/mcp_config.json",
      '{"mcpServers":{"agy":{"httpUrl":"https://SECRET_AGY"}}}',
    );
    await put(
      ".config/opencode/opencode.jsonc",
      '{// comment\n"mcp":{"open":{"type":"local","command":["node","SECRET_SCRIPT"]},"off":{"type":"remote","url":"https://example.com/off","enabled":false}}}',
    );
    await put(
      "project/opencode.json",
      '{"mcp":{"local":{"type":"local","command":["node"]}}}',
    );
    const result = await scanInventory({
      home,
      env: {},
      projects: [join(home, "project")],
    });
    assert.equal(result.servers.length, 6);
    assert.equal(new Set(result.servers.map((s) => s.harness)).size, 3);
    assert.equal(
      result.servers.find((s) => s.harness === "OMP" && s.name === "remote")
        ?.state,
      "configured",
    );
    assert.equal(
      result.servers.find((s) => s.harness === "OpenCode" && s.name === "off")
        ?.state,
      "disabled",
    );
    assert.equal(
      result.servers.find((s) => s.name === "local")?.project,
      join(home, "project"),
    );
    assert.doesNotMatch(JSON.stringify(result), /SECRET/);
  }));

test("reports malformed files without leaking parser snippets and keeps other sources", async () =>
  fixture(async (home, put) => {
    await put(
      ".gemini/config/mcp_config.json",
      '{"mcpServers":{"token":"SECRET_BAD}',
    );
    await put(
      ".config/opencode/opencode.json",
      '{"mcp":{"ok":{"command":["node"]},"bad":null}}',
    );
    const result = await scanInventory({ home, env: {} });
    assert.equal(result.servers.length, 2);
    assert.equal(
      result.servers.find((s) => s.name === "bad")?.state,
      "invalid",
    );
    assert.equal(result.sources.filter((s) => s.status === "error").length, 1);
    assert.doesNotMatch(JSON.stringify(result), /SECRET_BAD/);
  }));

test("preserves project entries and reports SSE transport", async () =>
  fixture(async (home, put) => {
    await put(
      ".config/opencode/opencode.json",
      '{"mcp":{"docs":{"type":"local","command":["node"]}}}',
    );
    await put(
      "project/opencode.json",
      '{"mcp":{"docs":{"type":"sse","url":"https://example.com/sse"},"legacy":{"type":"local","command":["node"],"enabled":true}}}',
    );
    const result = await scanInventory({
      home,
      env: {},
      projects: [join(home, "project")],
    });
    assert.equal(result.servers.length, 3);
    const override = result.servers.find(
      (s) => s.harness === "OpenCode" && s.name === "docs" && s.scope === "project",
    );
    assert.equal(override?.state, "configured");
    assert.equal(override?.transport, "sse");
    assert.equal(
      result.servers.find((s) => s.harness === "OpenCode" && s.name === "legacy")
        ?.state,
      "configured",
    );
    assert.doesNotMatch(JSON.stringify(result), /SECRET/);
  }));

test("preserves same-name project and user entries without inventing effective precedence", async () =>
  fixture(async (home, put) => {
    const config = '{"mcp":{"docs":{"type":"local","command":["node"]}}}';
    await put(".config/opencode/opencode.json", config);
    await put("project/opencode.json", config);
    const result = await scanInventory({
      home,
      env: {},
      projects: [join(home, "project"), join(home, "project")],
    });
    assert.equal(result.servers.length, 2);
    assert.equal(new Set(result.servers.map((s) => s.id)).size, 2);
    assert.deepEqual(
      result.servers.map((s) => s.scope),
      ["user", "project"],
    );
  }));

test("bounds files and result size", async () =>
  fixture(async (home, put) => {
    await put(".omp/agent/mcp.json", " ".repeat(1024 * 1024 + 1));
    await put(
      ".config/opencode/opencode.json",
      JSON.stringify({
        mcp: Object.fromEntries(
          Array.from({ length: 300 }, (_, i) => [
            `server-${i}`,
            { type: "local", command: ["node"] },
          ]),
        ),
      }),
    );
    const result = await scanInventory({ home, env: {} });
    assert.equal(result.servers.length, 250);
    assert.equal(result.truncated, true);
    assert.equal(
      result.sources.find((s) => s.harness === "OMP" && s.scope === "user")
        ?.status,
      "error",
    );
  }));

test("honors XDG and OpenCode config overrides", async () =>
  fixture(async (home, put) => {
    await put(
      "custom/opencode.json",
      '{"mcp":{"override":{"type":"local","command":["node"]}}}',
    );
    await put(
      "xdg/opencode/opencode.json",
      '{"mcp":{"xdg":{"type":"local","command":["node"]}}}',
    );
    const result = await scanInventory({
      home,
      env: {
        OPENCODE_CONFIG: join(home, "custom/opencode.json"),
        XDG_CONFIG_HOME: join(home, "xdg"),
      },
    });
    assert.deepEqual(
      result.servers.map((s) => s.name),
      ["xdg", "override"],
    );
  }));

test("rejects relative project paths and observes cancellation", async () => {
  await assert.rejects(scanInventory({ projects: ["relative"] }), /absolute/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(scanInventory({ signal: controller.signal }), {
    name: "AbortError",
  });
});

test("includes BB Global gateway without leaking header values", async () =>
  fixture(async (home, put) => {
    await put(".config/opencode/opencode.json", '{"mcp":{}}');
    const result = await scanInventory({
      home,
      env: {},
      projects: [],
      gateway: async () => ({
        connections: [
          {
            slug: "persona",
            name: "Persona",
            url: "http://203.0.113.10:8766/mcp",
            enabled: true,
            headerNames: ["Authorization"],
          },
          {
            slug: "off",
            name: "Off",
            url: "https://example.com/x",
            enabled: false,
          },
        ],
      }),
    });
    assert.equal(result.gatewayOk, true);
    assert.equal(result.gateway.length, 2);
    assert.doesNotMatch(JSON.stringify(result.gateway), /Authorization/);
    assert.equal(result.gateway[0].urlHost, "203.0.113.10");
    assert.equal(result.gateway[1].enabled, false);
  }));

test("gateway failure is fail-soft", async () =>
  fixture(async (home) => {
    const result = await scanInventory({
      home,
      env: {},
      projects: [],
      gateway: async () => {
        throw new Error("no bb here");
      },
    });
    assert.equal(result.gatewayOk, false);
    assert.deepEqual(result.gateway, []);
    assert.equal(result.servers.length, 0);
  }));
