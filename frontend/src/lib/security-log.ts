// Threat detection (audit): one JSON line per security event, for Railway log monitors. Never put message, sheet or photo content in here.
import { createHash, randomUUID } from "node:crypto";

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

// shortcut: takes the last x-forwarded-for entry (the one Railway's proxy adds, so a caller can't fake it); wrong if more than one proxy sits in front.
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}
