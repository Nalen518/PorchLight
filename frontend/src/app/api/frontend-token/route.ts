import { CLOUD_TIMEOUT_MS, withTimeout } from "@/lib/timeouts";
import { demoGate } from "@/lib/limits";
import { openui, visitorId } from "@/lib/openui";
import { clientIp, logSecurity } from "@/lib/security-log";
import { NextResponse } from "next/server";

/**
 * Mints the short-lived fct_ token the browser uses for the storage plane.
 * The token binds its scope: storage calls are locked to its user_id/app_id.
 * user_id is this browser's visitor id (cl_vid cookie), never the request body.
 */
export async function POST(req: Request) {
  const userId = await visitorId();
  const blocked = demoGate("token", { visitor: userId, ip: clientIp(req) });
  if (blocked) return blocked;
  try {
    const { token, expires_at } = await openui.createFrontendToken({ userId }, { signal: withTimeout(CLOUD_TIMEOUT_MS) });
    return NextResponse.json({ token, expires_at });
  } catch (error) {
    // The upstream message may name internals: it goes to the server log only.
    logSecurity("cloud_failed", { route: "token" });
    console.error("[frontend-token] mint failed:", (error as { status?: number }).status, (error as Error).message);
    return NextResponse.json({ error: { message: "Couldn't reach chat history. Try again." } }, { status: 502 });
  }
}
