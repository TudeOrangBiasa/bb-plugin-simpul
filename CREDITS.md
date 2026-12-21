# Credits

Simpul (`bb-plugin-simpul`) is a renamed and modified fork of
[bb-mcp-manager](https://github.com/sankalpaacharya/bb-mcp-manager) by Sankalpa
Acharya, used under the MIT license in [LICENSE](LICENSE).

Upstream provided the original MCP Manager plugin: multi-harness MCP config
inventory, grouped rows, harness filters, search, connection checks, browser
reconnect flows, safe removal with backups, preview harness, and tests.

Changes in this repository:

- Renamed the plugin and package to Simpul (`bb-plugin-simpul`).
- Scoped the inventory to OMP, OpenCode, and Antigravity CLI.
- Added BB Global gateway connections and drift detection.
- Added direct stdio JSON-RPC initialize probes and remote HTTP probes.
- Updated the inventory UI and added the `bb simpul` CLI output for gateway
  connections and drift.
- Refreshed documentation, listing copy, screenshots, and metadata.

Brand marks and service icons follow the attributions in
[assets/ICON-SOURCES.md](assets/ICON-SOURCES.md).
