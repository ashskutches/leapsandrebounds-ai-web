import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, roleFromToken } from "@/app/lib/session";
import { LEGACY_CC_TABS, LEGACY_SOCIAL_TABS, canAccess, isAdminPath, landingFor } from "@/app/lib/access";

/**
 * Three tiers on one cookie:
 *   no valid session  -> /login   (Discord, or break-glass password)
 *   guest             -> GUEST_PATHS only (the lobby)
 *   teammate          -> GUEST_PATHS + TEAMMATE_PATHS
 *   admin             -> everything
 *
 * Both lower tiers are allowlists, so a page nobody opted in is admin-only. See
 * lib/access.ts.
 *
 * The policy itself lives in lib/access.ts so the sidebar cannot drift from the gate.
 * A higher tier never loses access to a lower tier's pages.
 *
 * The tier comes from the signer's Discord roles at sign-in time (see
 * src/app/lib/discord.ts). This middleware only reads what the cookie says; it never
 * calls Discord, because it runs on every request and an API round trip per navigation
 * would be both slow and rate-limited.
 */

// Exact path or subtree. `/admin` is the break-glass elevation form; it has to be
// reachable by someone holding no session at all, otherwise you would have to log in
// as a viewer first just to reach the admin prompt. `/no-access` is where a valid
// Discord sign-in with no qualifying role lands — gating it would bounce those people
// to /login and make a role problem look like a password problem.
//
// `/api/raven/pipeline` is public *to this middleware only*: it authenticates itself
// with a bearer token (RAVEN_API_TOKEN) because its caller is Raven, a machine that
// holds no session cookie. Listed as the full route path rather than `/api/raven` so
// the subtree rule above cannot silently exempt a future sibling route — a second
// Raven endpoint has to be added here on purpose.
//
// `/reports` is public on purpose. The reports under it were published as Claude
// artifacts, which are shareable only with people holding a seat in the same
// Claude organisation — so the team they were written for could not open a single
// one. They are exported to `public/reports/claude/*.html` and served from here
// instead.
//
// ⚠️ The matcher at the bottom of this file excludes `.png`/`.txt`/`.json` and
// friends but NOT `.html`, so without this entry every exported report would be
// 307'd to /login. Adding html to that extension list instead would exempt any
// .html anywhere; this is the narrower change.
//
// Anyone with the link can read them, and some carry real revenue figures. That
// is accepted rather than overlooked — see the docblock on
// app/reports/claude/page.tsx and the SECURITY_HOLD note in its manifest for what
// is deliberately NOT published there.
const PUBLIC_PATHS = ["/login", "/admin", "/no-access", "/api/auth", "/api/raven/pipeline", "/reports"];

const isPublic = (pathname: string) =>
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));

export async function middleware(req: NextRequest) {
    const { pathname } = req.nextUrl;

    if (isPublic(pathname)) return NextResponse.next();

    const token = req.cookies.get(COOKIE_NAME)?.value;
    const secret = process.env.SESSION_SECRET ?? "";
    const role = await roleFromToken(token, secret);

    // An /api/ caller is fetch(), not a browser following redirects. Sending it to
    // the login page means it parses HTML as JSON and reports the failure somewhere
    // unrelated to the expired session that caused it. /api/bot in particular builds
    // its own JSON 401 for exactly this reason, and a redirect here would preempt it.
    const isApi = pathname.startsWith("/api/");

    if (!role) {
        if (isApi) {
            return NextResponse.json(
                { error: "Not signed in", detail: "Dashboard session required." },
                { status: 401 },
            );
        }
        const loginUrl = new URL("/login", req.url);
        loginUrl.searchParams.set("from", pathname);
        return NextResponse.redirect(loginUrl);
    }

    // The bot proxy owns its own authorization; this gate must not second-guess it.
    //
    // canAccess() answers "may this tier open this PAGE", and the lower tiers are
    // allowlists — so asking it about an upstream API path like
    // "/api/bot/admin/insights" is asking whether that string is a teammate page. It
    // never is, so every write routed through the proxy 403'd for teammate and guest
    // with `needs a higher tier than "teammate"`. That took out recording an insight
    // from /pipeline and posting on an insight thread — both on a page teammates are
    // deliberately given (see the /pipeline note in lib/access.ts), and both routed
    // through the proxy on purpose, because it stamps who is speaking from the signed
    // session rather than trusting the browser.
    //
    // The proxy is documented as admitting ANY signed-in session (a guest legitimately
    // reads /admin/agents) and lists the exceptions itself in ADMIN_ONLY. The session
    // requirement above still applies, and the proxy re-checks it rather than trusting
    // this matcher.
    // The Command Center lives at /dashboard/*. The bare domain, and /dashboard for
    // someone who can't open At a glance, go to that person's own landing tab rather
    // than an error page; an old "/?tab=" link goes to the tab it named.
    if (pathname === "/" || (pathname === "/dashboard" && !canAccess(role, "/dashboard"))) {
        const legacy = pathname === "/" ? LEGACY_CC_TABS[req.nextUrl.searchParams.get("tab") ?? ""] : undefined;
        const dest = new URL(legacy && canAccess(role, legacy) ? legacy : landingFor(role), req.url);
        const sub = req.nextUrl.searchParams.get("sub");
        if (sub && legacy) dest.searchParams.set("sub", sub);
        return NextResponse.redirect(dest);
    }

    // Social's tabs were ?tab= until they became routes; an old link goes to its page.
    const socialTab = pathname === "/social" ? req.nextUrl.searchParams.get("tab") : null;
    if (socialTab && LEGACY_SOCIAL_TABS[socialTab] && LEGACY_SOCIAL_TABS[socialTab] !== "/social") {
        return NextResponse.redirect(new URL(LEGACY_SOCIAL_TABS[socialTab], req.url));
    }

    const isBotProxy = pathname === "/api/bot" || pathname.startsWith("/api/bot/");
    if (isBotProxy || canAccess(role, pathname)) return NextResponse.next();

    if (isApi) {
        return NextResponse.json(
            {
                error: isAdminPath(pathname) ? "Admin required" : "Insufficient access",
                detail: `This endpoint needs a higher tier than "${role}".`,
            },
            { status: 403 },
        );
    }

    // Signed in, just not high enough. Where we send them depends on what would
    // actually help: a guest needs a role from an admin, whereas a teammate short of
    // an admin page can still get there with the break-glass password.
    //
    // The agency is neither: nothing outside Facebook Ads is ever for them, and the
    // /admin password prompt would be an invitation to guess. Back to their page.
    if (role === "agency") {
        return NextResponse.redirect(new URL(landingFor(role), req.url));
    }
    if (role === "guest") {
        const denied = new URL("/no-access", req.url);
        denied.searchParams.set("reason", "need_role");
        denied.searchParams.set("from", pathname);
        return NextResponse.redirect(denied);
    }

    const adminUrl = new URL("/admin", req.url);
    adminUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(adminUrl);
}

export const config = {
    // Run on all routes except Next.js internals and static files.
    // The trailing extension group excludes public/ assets (hero banner,
    // wordmark, icons, svgs) so they aren't 307-redirected to /login for
    // logged-out visitors — otherwise the login page's own background and
    // logo fail to load.
    matcher: [
        "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpe?g|gif|svg|ico|webp|avif|txt|xml|json|woff2?)$).*)",
    ],
};
