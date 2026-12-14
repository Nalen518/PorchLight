// Pages nobody should reach answer with the same 404 as any unknown page, so a scanner learns nothing, and each try is logged (audit: threat detection).
import { NextResponse, type NextRequest } from "next/server";
import { isSensitivePath } from "./lib/sensitive-path";
import { clientIp, logSecurity } from "./lib/security-log";

export function proxy(req: NextRequest) {
  if (!isSensitivePath(req.nextUrl.pathname)) return NextResponse.next();
  logSecurity("probe", { path: req.nextUrl.pathname.slice(0, 60), ip: clientIp(req) });
  return NextResponse.rewrite(new URL("/__not_found", req.url), { status: 404 });
}

// Everything except Next's own static files.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
