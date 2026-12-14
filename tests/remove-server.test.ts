import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mkdtemp,
  writeFile,
  readFile,
  readdir,
  rm,
  symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withoutServer, removeServer } from "../src/remove-server";
import { configSources } from "../src/inventory";
import type { Server } from "../src/model";

const server: Server = {
  id: "1",
  name: "docs",
  harness: "OpenCode",
  source: "/home/test/.config/opencode/opencode.json",
  scope: "user",
  project: null,
  transport: "http",
  state: "configured",
};

test("removes only the selected OpenCode entry and preserves other entries", () => {
  const root = {
    theme: "dark",
    mcp: {
      docs: { type: "remote", url: "https://docs.example" },
      other: { type: "local", command: ["node"] },
    },
  };
  const result = JSON.parse(withoutServer(JSON.stringify(root), server));
  assert.equal(result.theme, "dark");
  assert.ok(result.mcp.other);
  assert.equal(result.mcp.docs, undefined);
  assert.throws(() => withoutServer("{}", server));
});

test("removes an mcpServers entry for OMP and Antigravity configs", () => {
  const text = JSON.stringify({
    mcpServers: {
      docs: { command: "docs" },
      keep: { command: "keep" },
    },
  });
  for (const harness of ["OMP", "Antigravity CLI"] as const) {
    const result = JSON.parse(
      withoutServer(text, { ...server, harness }),
    );
    assert.ok(result.mcpServers.keep);
    assert.equal(result.mcpServers.docs, undefined);
  }
});

test("creates an exact private backup and refuses symlink configurations", async () => {
  const directory = await mkdtemp(join(tmpdir(), "mcp-remove-"));
  try {
    const source = join(directory, "mcp.json");
    const text =
      '// keep comment\n{"mcpServers":{"docs":{"command":"docs"},"keep":{"command":"keep"}}}\n';
    await writeFile(source, text);
    await removeServer({ ...server, harness: "OMP", source });
    assert.ok((await readFile(source, "utf8")).includes("// keep comment"));
    const backup = (await readdir(directory)).find((name) =>
      name.includes(".backup-"),
    )!;
    assert.equal(await readFile(join(directory, backup), "utf8"), text);
    const link = join(directory, "link.json");
    await symlink(source, link);
    await assert.rejects(
      removeServer({ ...server, harness: "OMP", source: link }),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("honors XDG configuration directory and OpenCode config override", () => {
  const sources = configSources("/home/test", [], {
    XDG_CONFIG_HOME: "/custom/xdg",
    OPENCODE_CONFIG: "/custom/opencode.json",
  });
  assert.ok(
    sources.some((s) => s.path === "/custom/xdg/opencode/opencode.json"),
  );
  assert.ok(sources.some((s) => s.path === "/custom/opencode.json"));
});
