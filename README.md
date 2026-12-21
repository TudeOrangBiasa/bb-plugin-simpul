# Simpul

One inventory for your MCP connections. Simpul reads the MCP configuration of
OMP, OpenCode, and Antigravity CLI on an enrolled host, adds the connections
configured in BB Global, shows drift between them, and lets you reconnect or
remove a connection from one place.

![Simpul inventory in light appearance](screenshots/inventory-light.png)

![Simpul inventory in dark appearance](screenshots/inventory-dark.png)

The screenshots show the production inventory component with sample
configurations (`npm run preview`).

## What you get

- **One list across harnesses**: OMP, OpenCode, and Antigravity CLI, with
  harness filters and counts.
- **BB Global gateway awareness**: lists BB Global connections and flags
  remote harness configurations that are missing from BB Global (drift).
- **User and project scope**: scans user config plus up to 20 project folders.
- **Search and grouping**: search by name; same-name connections are grouped
  per harness with a configuration selector.
- **Connection status**: background probes for local stdio servers (MCP
  `initialize` handshake) and remote HTTP servers, with explicit manual
  guidance for SSE and unsupported cases.
- **Reconnect and remove**: re-authenticate through the harness CLI with
  browser sign-in where supported; remove a declaration with confirmation and a
  private backup beside the file.
- **Metadata-only inventory**: commands, arguments, URLs, headers, environment
  values, and credentials never cross into the inventory view.
- **CLI**: `bb simpul list` and `bb simpul list --json`.

## Supported configuration files

| Harness | User config | Project config |
| --- | --- | --- |
| OMP | `~/.omp/agent/mcp.json` | `.mcp.json`, `mcp.json` |
| OpenCode | `~/.config/opencode/opencode.json` or `.jsonc`, plus an absolute `OPENCODE_CONFIG` path | `opencode.json`, `opencode.jsonc` |
| Antigravity CLI | `~/.gemini/config/mcp_config.json` | `.gemini/config/mcp_config.json` |

Only these named files and explicitly listed project folders are scanned.
Plugin-bundled servers, cloud connectors, managed settings, runtime overrides,
and parent-directory inheritance are outside this version's coverage.

Scans are capped at 20 project folders, 1 MiB per file, and 250 entries.
JSON/JSONC parsing preserves surrounding comments; removing a connection keeps
a backup beside the modified file.

## Install

```sh
bb plugin install git:https://github.com/TudeOrangBiasa/bb-plugin-simpul --yes
```

From a local clone:

```sh
npm ci
npm run build
bb plugin install . --yes
```

Requires BB `>=0.43`, Plugin SDK `>=0.4.104`, and an enrolled host. The host
daemon does the filesystem scan and status probes.

## Use it

Open **Simpul** in the sidebar. The page shows:

- the BB Global line with configured gateway connections and any drift,
- harness filters (All, OMP, OpenCode, Antigravity CLI) and counts,
- a search box,
- one row per connector with harness mark, status, Reconnect, and delete
  actions.

Click **Refresh** to rescan configurations and re-run background checks.
Opening the page reads the cached snapshot and polls pending results without
starting new probes.

### Status checks

- **stdio**: launches the configured command and sends an MCP `initialize`
  request. A successful response marks the server connected. Local commands
  and arguments stay on the host and are never returned to the UI.
- **HTTP**: sends an MCP `initialize` POST with an 8-second timeout. `401` and
  `403` report sign-in required.
- **SSE and unknown transports**: report manual or unknown status.

### Reconnect

Reconnect runs the harness CLI on the selected host:

| Harness | Command |
| --- | --- |
| OMP | `omp mcp login -- <name>` |
| OpenCode | `opencode mcp auth -- <name>` |
| Antigravity CLI | `agy mcp login -- <name>` |

Local stdio servers direct you to manage credentials in the harness itself. The
harness CLI must be on the host's `PATH`. At most three sign-in jobs run at
once; completed jobs are pruned and a job times out after five minutes.

### Remove

Delete asks for confirmation, keeps a private backup beside the configuration
file, and removes only the selected declaration. It does not revoke OAuth
tokens.

## CLI

```sh
bb simpul list
bb simpul list --json
```

The readable output lists `harness | name | state | transport | source`, then
read errors, the BB Global summary, and drift lines. The CLI reads inventory
metadata without running live status checks.

## Settings

```sh
bb plugin config simpul
```

| Key | Default | Meaning |
| --- | --- | --- |
| `hostId` | primary host | Enrolled host ID to scan |
| `projectPaths` | empty | Absolute project folders on that host, one per line, up to 20 |

## Architecture and tech stack

- **Frontend**: React 19, TypeScript, BB Plugin SDK app APIs, bundled harness
  and service marks, a self-contained preview build (`npm run preview`).
- **Backend**: TypeScript on the BB Plugin SDK, Zod RPC contracts, status cache
  in plugin storage, CLI registration.
- **Host entry (`host.ts`)**: filesystem scanning, JSONC parsing and safe
  edits, stdio/HTTP probes, browser sign-in jobs, and removal with backups.
- **Gateway integration**: runs `bb mcp-gateway list --json` with a 10-second
  timeout and keeps only slug, name, enabled, and URL hostname.
- **Tests**: `tsx --test` suite for parsing, inventory, view rendering,
  connection checks, and host/server RPC; Prettier formatting.

Key files: `app.tsx` (panel), `src/inventory.ts` (scan and allowlist),
`src/inventory-view.tsx` (UI), `src/actions.ts` (probes and auth jobs),
`src/remove-server.ts` (safe removal), `host.ts` (host RPC), `server.ts` (RPC
and CLI), `dev/` (preview harness).

## Development

See [docs/SETUP.md](docs/SETUP.md) for BB and Instabox setup.

```sh
npm ci
npm run typecheck
npm test
npm run format:check
npm run build
npm run preview          # dist/preview.html with sample data
bb plugin install . --yes
```

Follow logs with `bb plugin logs simpul -f`.

## Credits and license

Simpul is based on
[bb-mcp-manager](https://github.com/sankalpaacharya/bb-mcp-manager) by
Sankalpa Acharya (MIT). This fork narrows the scan to OMP, OpenCode, and
Antigravity CLI, adds the BB Global gateway summary and drift detection,
stdio/remote connection probes, the current inventory UI, and this
documentation. See [CREDITS.md](CREDITS.md).

[MIT](LICENSE)
