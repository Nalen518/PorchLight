// API_CONTRACT §2.6 / NFR-11: the kill switch and daily limits.
// shortcut: counts live in memory, so they reset on redeploy and only work on one instance; move to a store if Railway ever runs more than one.
import { logSecurity } from "./security-log.ts";

export type GatedRoute = "chat" | "extract" | "token";

// Per cookie, per IP address (a caller can drop the cookie, not the IP), and for the whole app.
const LIMITS: Record<GatedRoute, { visitor: number; ip: number; app: number }> = {
  chat: { visitor: 30, ip: 60, app: 100 },
  extract: { visitor: 10, ip: 20, app: 30 },
  token: { visitor: 200, ip: 300, app: 3000 },
};

let day = "";
const counts = new Map<string, number>();

/**
 * Call right before the outside call. Returns the contract's 503 or 429 response, or null and counts
 * the call. `now` is only for tests. DEMO_LOCKED pauses the model routes only: history keeps working.
 */
export function demoGate(route: GatedRoute, who: { visitor: string; ip: string }, now = new Date()): Response | null {
  if (route !== "token" && process.env.DEMO_LOCKED === "1") {
    logSecurity("demo_locked", { route, ...who });
    return Response.json({ error: { message: "Demo paused" } }, { status: 503 });
  }

  const today = now.toISOString().slice(0, 10); // UTC day
  if (today !== day) {
    day = today;
    counts.clear();
  }

  const keys = { visitor: `${route}:v:${who.visitor}`, ip: `${route}:i:${who.ip}`, app: `${route}:*` } as const;
  const hit = (["visitor", "ip", "app"] as const).find((k) => (counts.get(keys[k]) ?? 0) >= LIMITS[route][k]);
  if (hit) {
    logSecurity(hit === "app" ? "app_cap_hit" : "rate_limited", { route, by: hit, ...who });
    return Response.json(
      { error: { message: "Daily demo limit reached. Try tomorrow.", type: "demo_limit" } },
      { status: 429 },
    );
  }

  for (const k of Object.values(keys)) counts.set(k, (counts.get(k) ?? 0) + 1);
  return null;
}
