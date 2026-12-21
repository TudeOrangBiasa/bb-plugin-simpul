# Configuration and status

## Configuration files

| Harness | User | Project |
| --- | --- | --- |
| OMP | `~/.omp/agent/mcp.json` | `.mcp.json`, `mcp.json` |
| OpenCode | `~/.config/opencode/opencode.json` or `.jsonc` | `opencode.json`, `opencode.jsonc` |
| Antigravity CLI | `~/.gemini/config/mcp_config.json` | `.gemini/config/mcp_config.json` |

OpenCode also honours an absolute `OPENCODE_CONFIG` path from the host worker's
environment. Projects are only scanned when listed in the `projectPaths`
setting (up to 20 absolute folders, one per line). Refresh after changing
settings.

Only those named files are scanned. Plugin-bundled servers, cloud connectors,
managed settings, runtime overrides, and parent-directory inheritance are
outside this version's coverage. Limits are 1 MiB per file and 250 entries.

## What is shown

Inventory entries carry: id, server name, harness, source path, project (or
null), scope (`user` or `project`), transport (`stdio`, `http`, `sse`, `ws`, or
`unknown`), and state (`configured`, `disabled`, or `invalid`). Commands,
arguments, URLs, headers, environment values, and credentials are never
included in inventory output.

The BB Global summary comes from `bb mcp-gateway list --json`. Only the slug,
display name, enabled flag, and URL hostname are retained. A configured remote
connection whose name is absent from the gateway list appears as drift.

## Status checks

Checks run in the background at plugin startup and on Refresh. Opening the
panel reads the cached snapshot and polls pending checks without launching new
probes.

- **stdio**: launches the configured command on the host and sends an MCP
  `initialize` request. A JSON response with id 1 marks the server connected.
  Missing CLIs report unknown status; timeouts and failures report not
  connected.
- **HTTP**: sends an MCP `initialize` POST with an 8-second timeout. `401` or
  `403` reports sign-in required; a matching JSON or SSE `data:` response marks
  it connected.
- **SSE**: reports manual status.
- **Disabled or incomplete entries**: report unknown/disabled without probing.

Counts show unique names per harness, including disabled entries.

## Reconnect

Browser sign-in uses the harness CLI on the host:

| Harness | Command |
| --- | --- |
| OMP | `omp mcp login -- <name>` |
| OpenCode | `opencode mcp auth -- <name>` |
| Antigravity CLI | `agy mcp login -- <name>` |

Local stdio entries are not reconnected here; manage their credentials in the
harness. The CLI must be on the host's `PATH`. On Linux the job sets
`BROWSER=xdg-open`, on macOS `BROWSER=open`. Jobs time out after five minutes
and at most three wait for sign-in at once.

## Removal

Removal requires confirmation in the UI, writes a private backup beside the
configuration file, and deletes only the selected declaration. It does not
revoke OAuth tokens. JSONC edits preserve comments. The removal code validates
that the target still matches before writing.

See [icon sources](../assets/ICON-SOURCES.md) for logo attribution.
