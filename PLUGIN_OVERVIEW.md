## Every MCP connection in one list

Simpul reads the MCP configuration for OMP, OpenCode, and Antigravity CLI on an
enrolled host, including project-level files for up to 20 folders. It shows
those connections beside the BB Global gateway connections so missing remote
entries are visible as drift.

## Find, check, and fix

Filter by harness, search by name, and see configured, disabled, incomplete,
connected, or sign-in-required status. Same-name entries are grouped per
harness with a configuration selector. Reconnect runs the harness CLI's own
sign-in flow where supported, and Remove deletes one declaration after
confirmation while keeping a private backup beside the file.

## Metadata only by design

The inventory carries server names, harnesses, transport kinds, states, and
source paths. Commands, arguments, URLs, headers, environment values, and
credentials are excluded from output. Status checks run on the host and return
only a state and message.

## Requirements

BB 0.43 or later and an enrolled host with the host daemon available. Harness
CLIs are optional and only needed for Reconnect. See the repository README for
config paths, status probe rules, settings, and the `bb simpul` CLI.
