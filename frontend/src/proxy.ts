// Pages nobody should reach answer with the same 404 as any unknown page, so a scanner learns nothing, and each try is logged (audit: threat detection).
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, logSecurity } from "./lib/security-log";

const SENSITIVE =
  /^\/(admin|administrator|wp-admin|wp-login|wp-content|phpmyadmin|dashboard|console|manage|internal|debug|private|backup|config|server-status|actuator|api\/(admin|internal|debug))(\/|$)|\/\.(env|git|svn|aws|ssh|ht)|\.(sql|bak|old|swp|pem|key|log|map)$|^\/(spike|e2e|docs|backend)(\/|$)/i;

export function proxy(req: NextRequest) {
  if (!SENSITIVE.test(req.nextUrl.pathname)) return NextResponse.next();
  logSecurity("probe", { path: req.nextUrl.pathname.slice(0, 60), ip: clientIp(req) });
  return NextResponse.rewrite(new URL("/__not_found", req.url), { status: 404 });
}

// Everything except Next's own static files.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
