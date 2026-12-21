export const HARNESSES = ["OMP", "OpenCode", "Antigravity CLI"] as const;
export type Harness = (typeof HARNESSES)[number];
export interface Source {
  harness: Harness;
  path: string;
  scope: "user" | "project";
  project: string | null;
  status: "loaded" | "missing" | "error";
  issue: string | null;
}
export interface Server {
  id: string;
  name: string;
  harness: Harness;
  source: string;
  project: string | null;
  scope: "user" | "project";
  transport: "stdio" | "http" | "sse" | "ws" | "unknown";
  state: "configured" | "disabled" | "invalid";
}
export interface GatewayConnection {
  slug: string;
  name: string;
  enabled: boolean;
  urlHost: string;
}
export interface Inventory {
  scannedAt: string;
  servers: Server[];
  sources: Source[];
  truncated: boolean;
  /** BB gateway global (source of truth). Empty when unreachable. */
  gateway: GatewayConnection[];
  gatewayOk: boolean;
}
export function mergeConnections(servers: Server[]): Server[][] {
  const groups = new Map<string, Server[]>();
  for (const server of servers) {
    const key = JSON.stringify([server.harness, server.name]);
    groups.set(key, [...(groups.get(key) ?? []), server]);
  }
  return [...groups.values()];
}
