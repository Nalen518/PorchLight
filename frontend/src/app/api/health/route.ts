// API_CONTRACT §2.7: no outside calls and no secrets, so it answers even when the Gateway is down.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    ok: true,
    env: process.env.NODE_ENV === "production" ? "production" : "development",
    demoLocked: process.env.DEMO_LOCKED === "1",
  });
}
