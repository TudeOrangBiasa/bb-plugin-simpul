import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { parse as parseJsonc } from "jsonc-parser/lib/esm/main.js";
import type { Harness, Server } from "./model";

export interface ActionResult {
  state:
    | "unknown"
    | "connected"
    | "failed"
    | "credentials"
    | "auth-required"
    | "waiting"
    | "complete"
    | "manual";
  message: string;
  taskId: string | null;
  url: string | null;
  command: string | null;
}
export const result = (
  state: ActionResult["state"],
  message: string,
): ActionResult => ({ state, message, taskId: null, url: null, command: null });
const binaries: Record<Harness, string> = {
  OMP: "omp",
  OpenCode: "opencode",
  "Antigravity CLI": "agy",
};

type Entry = Record<string, unknown>;
function record(value: unknown): Entry | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Entry)
    : null;
}

async function readEntry(server: Server): Promise<Entry | null> {
  try {
    const text = await readFile(server.source, "utf8");
    if (text.length > 1048576) return null;
    const root = record(parseJsonc(text, [], { allowTrailingComma: true }));
    if (!root) return null;
    const key = server.harness === "OpenCode" ? "mcp" : "mcpServers";
    const entries = record(root[key]);
    return entries ? record(entries[server.name]) : null;
  } catch {
    return null;
  }
}

const INIT_MESSAGE = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "bb-plugin-simpul", version: "0" },
  },
};
const INIT_LINE = JSON.stringify(INIT_MESSAGE) + "\n";
const INITIALIZED_LINE =
  JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n";

function entryEnv(entry: Entry): Record<string, string> {
  const out: Record<string, string> = {};
  for (const source of [entry.environment, entry.env]) {
    const rec = record(source);
    if (!rec) continue;
    for (const [k, v] of Object.entries(rec)) {
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean")
        out[k] = String(v);
    }
  }
  return out;
}

function probeStdio(server: Server, entry: Entry): Promise<ActionResult> {
  const argv: string[] = [];
  if (typeof entry.command === "string") {
    argv.push(entry.command);
    if (Array.isArray(entry.args))
      for (const a of entry.args) if (typeof a === "string") argv.push(a);
  } else if (Array.isArray(entry.command)) {
    for (const a of entry.command) if (typeof a === "string") argv.push(a);
  }
  if (!argv.length)
    return Promise.resolve(result("unknown", "No command configured"));

  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    let child: ChildProcess;
    const done = (r: ActionResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill("SIGKILL");
      } catch {
        /* Already exited. */
      }
      resolve(r);
    };
    try {
      child = spawn(argv[0], argv.slice(1), {
        cwd: server.project ?? homedir(),
        env: { ...process.env, ...entryEnv(entry) },
        stdio: ["pipe", "pipe", "ignore"],
      });
    } catch {
      resolve(
        result(
          "unknown",
          "Status check failed. Check that the harness CLI is available.",
        ),
      );
      return;
    }
    timer = setTimeout(() => done(result("failed", "Not connected")), 8000);
    let buffer = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      for (const line of buffer.split("\n")) {
        try {
          const msg = JSON.parse(line) as { id?: unknown };
          if (String(msg?.id) === "1") {
            done(result("connected", "Connected"));
            return;
          }
        } catch {
          /* Non-JSON noise on stdout; keep scanning. */
        }
      }
      if (buffer.length > 262144) buffer = buffer.slice(-65536);
    });
    child.on("error", (err: NodeJS.ErrnoException) =>
      done(
        err.code === "ENOENT"
          ? result(
              "unknown",
              "Status check failed. Check that the harness CLI is available.",
            )
          : result("failed", "Not connected"),
      ),
    );
    child.on("close", () => done(result("failed", "Not connected")));
    child.stdin?.write(INIT_LINE);
    child.stdin?.write(INITIALIZED_LINE);
  });
}

async function probeRemote(server: Server, entry: Entry): Promise<ActionResult> {
  const rawUrl = entry.url ?? entry.httpUrl;
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0)
    return result("unknown", "No URL configured");
  try {
    const resp = await fetch(rawUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(INIT_MESSAGE),
      signal: AbortSignal.timeout(8000),
    });
    if (resp.status === 401 || resp.status === 403)
      return result("auth-required", "Sign-in required");
    if (!resp.ok) return result("failed", "Not connected");
    const text = await resp.text();
    const candidates = [
      text,
      ...text
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim()),
    ];
    for (const c of candidates) {
      try {
        const msg = JSON.parse(c) as { id?: unknown };
        if (String(msg?.id) === "1") return result("connected", "Connected");
      } catch {
        /* Try the next candidate. */
      }
    }
    return result("failed", "Not connected");
  } catch {
    return result("failed", "Not connected");
  }
}

async function probeServer(server: Server): Promise<ActionResult> {
  const entry = await readEntry(server);
  if (!entry) return result("unknown", "Entry not found in configuration");
  if (entry.enabled === false || entry.disabled === true)
    return result("unknown", `Disabled in ${server.harness}`);
  const url = entry.url ?? entry.httpUrl;
  const remote = typeof url === "string" && url.trim().length > 0;
  if (remote && entry.type === "sse")
    return result("manual", `Check connection status in ${server.harness}.`);
  if (remote) return probeRemote(server, entry);
  return probeStdio(server, entry);
}

export async function checkServers(
  servers: Server[],
  signal?: AbortSignal,
): Promise<Record<string, ActionResult>> {
  if (!servers.length) return {};
  const first = servers[0];
  if (
    servers.some(
      (server) =>
        server.harness !== first.harness || server.project !== first.project,
    )
  )
    throw new Error("Mixed harness contexts");
  const out: Record<string, ActionResult> = {};
  for (const server of servers) {
    signal?.throwIfAborted();
    out[server.id] = await probeServer(server);
  }
  return out;
}
export async function checkServer(
  server: Server,
  signal?: AbortSignal,
): Promise<ActionResult> {
  return (await checkServers([server], signal))[server.id];
}
export function authorizationUrl(output: string): string | null {
  // Control characters end a URL: some CLIs print OSC 8 hyperlinks
  // (ESC]8;;URL BEL URL ESC]8;;BEL), so BEL separates two copies of the link.
  for (const match of output.matchAll(/https:\/\/[^\s<>"\x00-\x1f\x7f]+/g)) {
    try {
      const url = new URL(match[0]);
      if (
        url.href.length <= 8192 &&
        !url.username &&
        !url.password &&
        !url.hash &&
        url.searchParams.has("client_id") &&
        url.searchParams.has("response_type") &&
        !["access_token", "id_token", "code", "client_secret"].some((key) =>
          url.searchParams.has(key),
        )
      )
        return url.href;
    } catch {
      /* Ignore terminal fragments. */
    }
  }
  return null;
}
interface Job {
  serverId: string;
  value: ActionResult;
  child: ChildProcess;
  timer: ReturnType<typeof setTimeout>;
}
export class AuthJobs {
  private jobs = new Map<string, Job>();
  start(server: Server): ActionResult {
    const args =
      server.harness === "OpenCode"
        ? ["mcp", "auth", "--", server.name]
        : ["mcp", "login", "--", server.name];
    const command = [binaries[server.harness], ...args]
      .map((value) => `'${value.replaceAll("'", "'\\''")}'`)
      .join(" ");
    if (server.transport === "stdio")
      return {
        ...result(
          "manual",
          "Manage credentials for this local server in its harness.",
        ),
        command,
      };
    for (const job of this.jobs.values())
      if (job.serverId === server.id && job.value.state === "waiting")
        return { ...job.value };
    if (
      [...this.jobs.values()].filter((job) => job.value.state === "waiting")
        .length >= 3
    )
      return result("failed", "Finish an existing sign-in first.");
    for (const [id, job] of this.jobs)
      if (this.jobs.size >= 20 && job.value.state !== "waiting")
        this.jobs.delete(id);
    const id = randomUUID();
    const child = spawn(binaries[server.harness], args, {
      cwd: server.project ?? homedir(),
      // Nothing is ever written to the child, so /dev/null is enough.
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
      // Native OAuth owns the localhost callback. Override inherited IDE browser
      // launchers so the harness opens the host desktop's default browser.
      env: {
        ...process.env,
        NO_COLOR: "1",
        ...(process.platform === "linux"
          ? { BROWSER: "xdg-open" }
          : process.platform === "darwin"
            ? { BROWSER: "open" }
            : {}),
      },
    });
    const job: Job = {
      serverId: server.id,
      child,
      value: {
        ...result("waiting", "Complete sign-in in your default browser."),
        taskId: id,
        command,
      },
      timer: setTimeout(
        () =>
          this.stop(
            id,
            "Sign-in timed out. Run the command in your harness terminal.",
          ),
        300000,
      ),
    };
    this.jobs.set(id, job);
    let output = "";
    const read = (chunk: Buffer) => {
      if (job.value.state !== "waiting") return;
      output += chunk.toString();
      if (output.length > 262144) {
        this.stop(
          id,
          "Sign-in output exceeded the limit. Use the harness terminal.",
        );
        return;
      }
      job.value.url = authorizationUrl(output);
    };
    child.stdout?.on("data", read);
    child.stderr?.on("data", read);
    const finish = (ok: boolean) => {
      clearTimeout(job.timer);
      if (job.value.state !== "waiting") return;
      job.value = {
        ...job.value,
        state: ok ? "complete" : "failed",
        url: null,
        message: ok
          ? "Sign-in completed. Refresh to verify the connection."
          : "The harness could not start browser sign-in. Check the server’s OAuth configuration and try again.",
      };
      output = "";
    };
    child.once("error", () => finish(false));
    child.once("close", (code) => finish(code === 0));
    return { ...job.value };
  }
  poll(id: string): ActionResult {
    return {
      ...(this.jobs.get(id)?.value ??
        result("failed", "Sign-in expired. Try again.")),
    };
  }
  stop(id: string, message = "Sign-in cancelled."): ActionResult {
    const job = this.jobs.get(id);
    if (!job || job.value.state !== "waiting") return this.poll(id);
    clearTimeout(job.timer);
    const kill = (signal: NodeJS.Signals) => {
      try {
        if (process.platform !== "win32" && job.child.pid)
          process.kill(-job.child.pid, signal);
        else job.child.kill(signal);
      } catch {
        /* Already exited. */
      }
    };
    kill("SIGTERM");
    const force = setTimeout(() => kill("SIGKILL"), 2000);
    force.unref();
    job.child.once("close", () => clearTimeout(force));
    job.value = { ...job.value, state: "failed", message, url: null };
    return this.poll(id);
  }
  dispose() {
    for (const id of this.jobs.keys()) this.stop(id);
  }
}
