// Two jobs. (1) Pages nobody should reach answer with the same 404 as any unknown page, so a scanner learns nothing, and each try is logged.
// (2) On the Vercel front door (API_ORIGIN set), /api/* is forwarded to the Railway API, with proof of who is calling and the visitor's real IP.
import { NextResponse, type NextRequest } from "next/server";
import { isSensitivePath } from "./lib/sensitive-path";
import { clientIp, logSecurity } from "./lib/security-log";

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (isSensitivePath(pathname)) {
    logSecurity("probe", { path: pathname.slice(0, 60), ip: clientIp(req) });
    return NextResponse.rewrite(new URL("/__not_found", req.url), { status: 404 });
  }

  const origin = process.env.API_ORIGIN;
  const secret = process.env.EDGE_SECRET;
  if (origin && secret && pathname.startsWith("/api/")) {
    const headers = new Headers(req.headers);
    headers.set("x-porchlight-edge", secret);
    // Vercel sets these two itself, so the browser can't choose them.
    headers.set("x-porchlight-ip", req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown");
    return NextResponse.rewrite(new URL(pathname + search, origin), { request: { headers } });
  }
  return NextResponse.next();
}

// Everything except Next's own static files.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
