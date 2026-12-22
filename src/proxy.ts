import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, roleFromToken } from "@/app/lib/session";
import { HOME, canAccess } from "@/app/lib/access";

/**
 * Runs before every page. Three outcomes:
 *   no valid session  → /login, remembering where the person was going
 *   signed in, at /   → the dashboard
 *   signed in, closed → the dashboard (default-deny: see lib/access.ts)
 *
 * It reads the signed cookie only. The tier was decided at sign-in, so nothing
 * here calls Discord or the API.
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const role = await roleFromToken(req.cookies.get(COOKIE_NAME)?.value, process.env.SESSION_SECRET ?? "");

  if (pathname === "/login") {
    return role && role !== "agency" ? NextResponse.redirect(new URL(HOME, req.url)) : NextResponse.next();
  }
  if (!role || role === "agency") {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }
  if (pathname === "/" || !canAccess(role, pathname)) return NextResponse.redirect(new URL(HOME, req.url));
  return NextResponse.next();
}

// Pages only. API routes check the session themselves and answer with JSON, not a redirect.
export const config = { matcher: ["/((?!api/|_next/|brand/|favicon.ico|icon.svg|robots.txt).*)"] };
