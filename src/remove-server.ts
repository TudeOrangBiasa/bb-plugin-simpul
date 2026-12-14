import { randomUUID } from "node:crypto";
import { lstat, readFile, rename, unlink, writeFile } from "node:fs/promises";
import {
  parse,
  modify,
  applyEdits,
  type ParseError,
} from "jsonc-parser/lib/esm/main.js";
import type { Server } from "./model";

export function withoutServer(text: string, server: Server): string {
  if (server.name.length >= 160)
    throw new Error("Server name is too long to remove safely.");
  const errors: ParseError[] = [];
  const root = parse(text, errors, { allowTrailingComma: true });
  if (errors.length || !root || typeof root !== "object")
    throw new Error("Invalid configuration");
  const key = server.harness === "OpenCode" ? "mcp" : "mcpServers";
  const path = [key, server.name];
  let container = root;
  for (const part of path.slice(0, -1)) {
    if (
      !container ||
      typeof container !== "object" ||
      !Object.hasOwn(container, part)
    )
      throw new Error("Entry no longer exists");
    container = container[part];
  }
  if (!container || !Object.hasOwn(container, server.name))
    throw new Error("Entry no longer exists");
  return applyEdits(
    text,
    modify(text, path, undefined, {
      formattingOptions: { insertSpaces: true, tabSize: 2 },
    }),
  );
}
const active = new Set<string>();
export async function removeServer(server: Server): Promise<void> {
  if (active.has(server.source))
    throw new Error("Configuration is being updated. Try again.");
  active.add(server.source);
  const temporary = server.source + "." + randomUUID() + ".tmp";
  try {
    const before = await lstat(server.source);
    if (!before.isFile() || before.isSymbolicLink() || before.size > 1048576)
      throw new Error("Unsupported configuration file");
    const original = await readFile(server.source, "utf8");
    const updated = withoutServer(original, server);
    await writeFile(server.source + ".backup-" + randomUUID(), original, {
      flag: "wx",
      mode: 0o600,
    });
    await writeFile(temporary, updated, {
      flag: "wx",
      mode: before.mode & 0o777,
    });
    const current = await lstat(server.source);
    if (
      current.ino !== before.ino ||
      current.mtimeMs !== before.mtimeMs ||
      (await readFile(server.source, "utf8")) !== original
    )
      throw new Error("Configuration changed. Refresh and try again.");
    await rename(temporary, server.source);
  } finally {
    active.delete(server.source);
    await unlink(temporary).catch(() => {});
  }
}
