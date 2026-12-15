// Threat detection (audit): one JSON line per security event, for Railway log monitors. Never put message, sheet or photo content in here.
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";

export type SecurityEvent =
  | "request_rejected" | "rate_limited" | "app_cap_hit" | "demo_locked"
  | "thread_forbidden" | "cloud_failed" | "gateway_failed" | "guardrail_flag" | "probe";

// shortcut: the salt is new on every restart, so ids can't be followed across restarts. It stops anyone reversing an IPv4 address from its hash.
const SALT = randomUUID();
const short = (v: string) => createHash("sha256").update(SALT + v).digest("hex").slice(0, 8);

export function logSecurity(event: SecurityEvent, fields: Record<string, string | number | undefined> = {}) {
  const { ip, visitor, ...rest } = fields;
  console.warn(JSON.stringify({ security: event, ...rest, ip: ip === undefined ? undefined : short(String(ip)), visitor: visitor === undefined ? undefined : short(String(visitor)) }));
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * The visitor's IP. Behind the Vercel front door (src/proxy.ts) it comes from x-porchlight-ip, but only when the request proves
 * itself with the shared EDGE_SECRET: anyone else could fake that header. Otherwise it is the last x-forwarded-for entry,
 * the one Railway's own proxy adds.
 * shortcut: that fallback is wrong if a second proxy sits in front; add a hop count then.
 */
export function clientIp(req: Request): string {
  const edge = process.env.EDGE_SECRET;
  const proof = req.headers.get("x-porchlight-edge");
  const forwarded = req.headers.get("x-porchlight-ip");
  if (edge && proof && forwarded && same(proof, edge)) return forwarded.slice(0, 64);
  return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}
