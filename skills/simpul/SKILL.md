---
name: simpul
description: Inspect and manage MCP server connections across OMP, OpenCode, and Antigravity CLI, plus the BB Global gateway, using the Simpul BB plugin.
---

Run `bb simpul list --json` for inventory metadata, or `bb simpul list` for
readable output. The Simpul panel provides harness logo/count filters, search,
connection status, Reconnect, Remove, and Refresh.

The plugin scans the primary enrolled host by default. Its `hostId` setting
selects another enrolled host; `projectPaths` lists up to 20 absolute folders
on that host, separated by newlines. Configure them in Simpul settings or with
`bb plugin config simpul`.

Report entries as configured, disabled in configuration, or incomplete. The
CLI inventory does not run live status checks. The UI checks configured
connections in the background at startup and on Refresh; opening the page only
reads cached results and polls pending checks without launching new ones.

## Coverage

| Harness | User | Project |
| --- | --- | --- |
| OMP | `~/.omp/agent/mcp.json` | `.mcp.json`, `mcp.json` |
| OpenCode | `~/.config/opencode/opencode.json` or `.jsonc`, plus an absolute `OPENCODE_CONFIG` path | `opencode.json`, `opencode.jsonc` |
| Antigravity CLI | `~/.gemini/config/mcp_config.json` | `.gemini/config/mcp_config.json` |

Only named configuration files and explicitly listed project folders are
scanned. Plugin-bundled MCPs, cloud connectors, managed settings, runtime
overrides, and parent-directory inheritance are out of scope. Scans are
limited to 20 project folders, 1 MiB per file, and 250 entries. Parser errors
are summarized without including file snippets, because JSON files can contain
credentials.

Commands, arguments, URLs, headers, environment values, and credentials are
excluded from inventory output. Preserve source and project scope when
reporting duplicates. Read errors mean coverage is incomplete; missing files
are normal.

## BB Global and drift

Inventory includes BB Global gateway connections read with
`bb mcp-gateway list --json`. The CLI appends a `BB Global (N): ...` line and
one `Drift: <harness> remote "<name>" is not in BB Global` line for each
configured remote (`http`, `sse`, `ws`) harness connection whose name has no
matching gateway slug. The panel shows the same summary and drift note.

## Status checks and reconnect

- Local stdio servers are probed by launching the configured command and
  sending an MCP `initialize` request with an 8-second timeout.
- Remote HTTP servers are probed by POSTing `initialize`; `401`/`403` report
  sign-in required.
- SSE reports manual status; disabled and incomplete entries report unknown or
  disabled.
- Reconnect runs the harness CLI: `omp mcp login -- <name>`,
  `opencode mcp auth -- <name>`, or `agy mcp login -- <name>`. Local stdio
  servers direct the user to manage credentials in the harness. The harness
  CLI must be on the host's `PATH`; at most three sign-in jobs run at once and
  a job times out after five minutes.
- Remove runs after confirmation, keeps a private backup beside the file, and
  removes only the selected declaration. It does not revoke OAuth tokens.
  JSONC edits preserve comments; removing from OpenCode config preserves the
  surrounding structure.

The UI groups identical names within a harness and counts those rows. Select a
configuration for scoped reconnect or delete; grouping does not imply matching
endpoints. Never invent or print configuration values that the tool output
does not include.
