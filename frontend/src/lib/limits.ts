// API_CONTRACT §2.6 / NFR-11: the kill switch and daily limits for the model routes.
// shortcut: counts live in memory, so they reset on redeploy and only work on one instance; move to a store if Railway ever runs more than one.

export type ModelRoute = "chat" | "extract";

const PER_VISITOR: Record<ModelRoute, number> = { chat: 30, extract: 10 };
const APP_WIDE: Record<ModelRoute, number> = { chat: 100, extract: 30 };

let day = "";
const counts = new Map<string, number>();

/**
 * Call right before the Gateway call. Returns the contract's 503 or 429 response, or null and counts
 * the call. `now` is only for tests.
 */
export function demoGate(route: ModelRoute, visitor: string, now = new Date()): Response | null {
  if (process.env.DEMO_LOCKED === "1") {
    return Response.json({ error: { message: "Demo paused" } }, { status: 503 });
  }

  const today = now.toISOString().slice(0, 10); // UTC day
  if (today !== day) {
    day = today;
    counts.clear();
  }

  const visitorKey = `${route}:${visitor}`;
  const appKey = `${route}:*`;
  const mine = counts.get(visitorKey) ?? 0;
  const all = counts.get(appKey) ?? 0;
  if (mine >= PER_VISITOR[route] || all >= APP_WIDE[route]) {
    return Response.json(
      { error: { message: "Daily demo limit reached. Try tomorrow.", type: "demo_limit" } },
      { status: 429 },
    );
  }

  counts.set(visitorKey, mine + 1);
  counts.set(appKey, all + 1);
  return null;
}
