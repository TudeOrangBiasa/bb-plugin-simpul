# Development setup: BB and Instabox

This repository is a BB plugin. BB loads its backend entry (`server.ts`), its
optional frontend (`app.tsx`) and host daemon (`host.ts`), its skills, and any
bundled Go core that the plugin ships.

## 1. BB and local development

Requirements:

- BB with the plugin engine range shown in `package.json` (`engines.bb` and
  `engines.bbPluginSdk`).
- Node.js 22 or newer and npm.
- Go 1.23 or newer when the repository has a `go/` core or `scripts/build-go.sh`.

Typical loop:

```sh
npm ci
npm run typecheck
npm test
npm run build          # bb plugin build -> dist/
bb plugin install . --yes
bb plugin logs <plugin-id> -f
```

While changing code, `bb plugin dev .` watches sources, rebuilds the frontend,
host and provider bundles, and reloads the plugin on every change. A one-off
rebuild can be applied with `bb plugin build && bb plugin reload <plugin-id>`.

Plugin settings:

```sh
bb plugin config <plugin-id>
bb plugin config <plugin-id> set <key> <value>
bb plugin token <plugin-id>   # for HTTP routes that use token auth
```

Go core:

```sh
sh scripts/build-go.sh        # build the native core into bin/
go test ./...                 # run from the Go module directory
```

The TypeScript entry points fall back to their TypeScript twins if a Go core
is missing or fails, so a missing `bin/` binary does not break the plugin.
Rebuild `bin/` before cutting a release.

## 2. Optional: Instabox compile-box

Instabox is a separate Linux build machine. It is useful for offloading a Go
build or test run when the machine running BB is short on CPU or memory, or
when you want the same Linux toolchain for every build. Credentials stay on
your machine; sign in with the Instabox CLI using its normal login or API key
flow.

```sh
instabox ls
# Only if you suspended the box manually:
instabox resume compile-box

# Check the box is reachable and has the toolchain:
instabox exec compile-box -- go version
```

The free box auto-pauses after 30 idle minutes and wakes on the next command.
Do not use `remote down`; let the idle pause do its job.

### Run this repository's checks on the box

This plugin has no Go core. Instabox is still useful when you want a clean
Linux environment for Node checks. Stream the working tree (without
`node_modules` or build output) and run the checks there:

```sh
tar --exclude=node_modules --exclude=dist --exclude=.git -czf - . \
  | instabox exec compile-box --stdin --cwd /tmp -- \
    'set -e
     rm -rf /tmp/plugin && mkdir -p /tmp/plugin
     tar xzf - -C /tmp/plugin
     cd /tmp/plugin
     npm ci --no-audit --no-fund
     npm run typecheck'
```

For plugins with a Go core, replace the second half of the remote command with
`sh scripts/build-go.sh` and `go test ./...` inside the Go module directory.

## 3. Release checklist

```sh
npm run typecheck
npm test
npm run build
bb plugin publish --check
```

Marketplace releases are read from a tagged commit (`vX.Y.Z`). Commit all
listing fields, screenshots and `PLUGIN_OVERVIEW.md`, push the commit, then
push an immutable release tag.
