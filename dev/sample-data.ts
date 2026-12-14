import type { Inventory, Server } from "../src/model";
const entries: Array<
  [string, Server["harness"], Server["transport"], Server["state"]]
> = [
  ["context7", "OMP", "http", "configured"],
  ["context7", "OpenCode", "http", "configured"],
  ["github", "OMP", "stdio", "configured"],
  ["github", "OpenCode", "stdio", "configured"],
  ["github", "OMP", "http", "configured"],
  ["linear", "OMP", "http", "configured"],
  ["linear", "OpenCode", "http", "configured"],
  ["playwright", "OpenCode", "stdio", "configured"],
  ["playwright", "OMP", "stdio", "configured"],
  ["filesystem", "Antigravity CLI", "stdio", "disabled"],
  ["figma", "OMP", "http", "configured"],
  ["notion", "OpenCode", "unknown", "invalid"],
  ["sequential-thinking", "OMP", "stdio", "configured"],
];
const paths: Record<Server["harness"], string> = {
  OMP: "/home/demo/.omp/agent/mcp.json",
  OpenCode: "/home/demo/.config/opencode/opencode.json",
  "Antigravity CLI": "/home/demo/.gemini/config/mcp_config.json",
};
export const sampleInventory: Inventory = {
  scannedAt: "2026-09-23T09:41:00Z",
  truncated: false,
  servers: entries.map(([name, harness, transport, state], index) => ({
    id: String(index),
    name,
    harness,
    transport,
    state,
    source: paths[harness],
    scope: "user",
    project: null,
  })),
  sources: Object.entries(paths).map(([harness, path]) => ({
    harness: harness as Server["harness"],
    path,
    scope: "user",
    project: null,
    status: "loaded",
    issue: null,
  })),
};
