/**
 * Server-side proxy to the leapsandrebounds.ai API (leapsandrebounds-ai-api).
 *
 * ## Why this exists
 *
 * `/admin/*` on leapsandrebounds-ai-api had no authentication and CORS `*`. Measured
 * 2026-08-11, `GET /admin/logistics/warranty` returned real customer email
 * addresses to an unauthenticated curl. DASHBOARD_PASSWORD gates this dashboard,
 * not the API the dashboard calls — and because `NEXT_PUBLIC_BOT_URL` is
 * client-exposed, every one of the ~410 call sites in this app talks to the bot
 * straight from the browser, which is exactly why the API had to stay open.
 *
 * The admin key therefore cannot live in the browser. It lives here, server-side,
 * in `BOT_API_KEY` — deliberately NOT prefixed `NEXT_PUBLIC_`, or Next would
 * inline it into the client bundle and we would have published the key instead of
 * the data.
 *
 * ## How the 410 call sites move over without being edited
 *
 * They all read `process.env.NEXT_PUBLIC_BOT_URL`. Setting that to the relative
 * path `/api/bot` makes every existing `${BOT_URL}/admin/…` resolve to this route
 * on our own origin. No component changes, no import churn, and any call site
 * added later inherits it. Deploy order matters — see the note at the bottom.
 *
 * ## This must not become an open relay
 *
 * A proxy that forwards anything to anyone is the hole it was built to close, so
 * it refuses without a valid dashboard session, and it only ever forwards to
 * `/admin/*` on the configured bot host. `middleware.ts` already redirects
 * sessionless traffic, but a redirect is not a check: middleware config changes,
 * and a proxy holding a credential should not depend on someone else's matcher.
 */

import { upstreamPathOf } from "../../../lib/upstream-path";
import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, roleFromToken, sessionFromToken } from "@/app/lib/session";
import { isAgencyUpstream } from "@/app/lib/access";
import { FORWARDED_BY, RAILWAY_API_ORIGIN } from "@/app/lib/apiIdentity";

/**
 * The real bot origin. Server-side only — never the relative proxy path.
 *
 * NEXT_PUBLIC_BOT_URL is read as a fallback so a developer pointing the app at a
 * local bot does not have this proxy quietly forward to production; it is used
 * only while it is an absolute URL, since the whole point of setting it to
 * `/api/bot` is to route through here.
 */
const PUBLIC_BOT_URL = (process.env.NEXT_PUBLIC_BOT_URL ?? "").trim();
const BOT_ORIGIN =
    process.env.BOT_ORIGIN ??
    process.env.INTERNAL_BOT_URL ??
    (/^https?:\/\//.test(PUBLIC_BOT_URL) ? PUBLIC_BOT_URL : undefined) ??
    RAILWAY_API_ORIGIN;

const BOT_API_KEY = process.env.BOT_API_KEY ?? "";

/**
 * Hop-by-hop and identity headers that must not be copied through. `host` in
 * particular: forwarding the dashboard's Host to Railway routes the request to
 * the wrong service.
 */
const STRIP_REQUEST = new Set([
    "host", "connection", "content-length", "accept-encoding",
    "cookie", "x-admin-key", "authorization",
]);
const STRIP_RESPONSE = new Set([
    "content-encoding", "content-length", "transfer-encoding", "connection",
]);

/** Keys for the company's social accounts (Campaigns > Connect platforms). */
const CONNECTIONS = /^admin\/campaigns\/connections(\/|$)/;

/**
 * Upstream paths only an admin session may reach through this proxy. Kept as patterns
 * rather than a prefix so widening it is a deliberate edit.
 */
const ADMIN_ONLY = [
    /^admin\/team\/[^/]+\/permission$/,
    /**
     * Authorising an agent to email somebody outside the company, and the two
     * switches behind it (whether outreach sends at all, and what it signs as).
     *
     * This is the owner's call, and the split against approving an individual
     * draft — which is open to teammates below — is the shape of the whole
     * feature. A mandate says what the business is willing to offer a stranger;
     * reviewing a draft checks copy against a standard somebody else already set.
     * Reversing the two makes the owner a copy editor and leaves the decision
     * unowned.
     */
    /^admin\/outreach\/insight\/[^/]+\/mandate$/,
    /^admin\/outreach\/settings\//,
    // Closing a limitation out on /agent-behavior. It asserts that a capability
    // gap no longer exists, which only the person who built the tool or granted
    // the access can know — and a wrongly-closed one silently removes the
    // evidence that the same wall keeps being hit. Reading the page stays open to
    // the team (lib/access.ts); this one write does not.
    /^admin\/agent-behavior\/limitations\/[^/]+$/,
    // Keys for the company's social accounts: saving, checking and removing them.
    CONNECTIONS,
];

/**
 * Insight writes: closed to guests, open to teammate and above.
 *
 * `methods` is the point of the shape — the GETs beside these must stay open, or
 * the detail page cannot render for the person it was built for.
 *
 * ## Why teammate and not admin
 *
 * The obvious-looking rule is "only the owner directs work", and it is wrong here.
 * `/pipeline` was opened to teammates precisely so a teammate DM'd a question by
 * `ask_human` could open the insight and discharge it, and `InsightActions` — Mark
 * done, Hand back, Set a date, Dismiss — is that feature. Every one of those four
 * lands on a path below. Gating them to admin would 403 the assignee on their own
 * assignment and put the follow-up sweep back to re-sending a reminder nobody can
 * act on, which is the exact failure that feature was built to end.
 *
 * What is actually being closed is the tier that cannot see this page at all. A
 * guest has no /pipeline route, but the proxy is a route of its own, and before
 * this it forwarded a guest's POST to any of these with the admin key attached.
 * Membership of the Discord is not authority to close somebody else's finding.
 *
 * ⚠️ This only bites for traffic that comes through this proxy. While
 * NEXT_PUBLIC_BOT_URL points straight at leapsandrebounds-ai-api, a write sent the direct way
 * reaches none of it — see the DEPLOY ORDER note at the bottom, still on step 2.
 */
const NOT_GUESTS: { pattern: RegExp; methods?: string[] }[] = [
    // Hand back — to an agent (via /assign, the only route that creates the work
    // row) or to a person by DM.
    { pattern: /^admin\/insights\/[^/]+\/assign$/, methods: ["POST"] },
    { pattern: /^admin\/pipeline\/[^/]+\/reassign$/, methods: ["POST"] },
    // Mark done and Dismiss. /feedback is the path that writes section_id, which
    // is what get_section_feedback filters on.
    { pattern: /^admin\/insights\/[^/]+\/feedback$/, methods: ["POST"] },
    { pattern: /^admin\/pipeline\/[^/]+\/complete$/, methods: ["POST"] },
    // Set a date, and the rest of the editable columns.
    { pattern: /^admin\/insights\/[^/]+$/, methods: ["PATCH", "DELETE"] },
    // Board-wide, and irreversible for everyone. Admin, not teammate.
    { pattern: /^admin\/insights\/(sweep|purge)$/, methods: ["POST"] },
    /**
     * Approving or rejecting a live-fire action — which, for outreach, is an
     * email leaving the company over its own name.
     *
     * Teammate rather than admin, matching the rest of this list: the mandate it
     * is checked against is admin-only (see ADMIN_ONLY), so what is delegated
     * here is judgement about copy inside boundaries the owner already drew. A
     * guest is not on this page at all and has no business pressing Send.
     *
     * ⚠️ Every approve MUST come through this proxy and not NEXT_PUBLIC_BOT_URL.
     * It is what stamps `approved_by` from the signed session, and "a human
     * approved this email" is the entire safety claim of the outreach flow. The
     * work drawer was calling it direct and recorded no approver at all.
     */
    { pattern: /^admin\/tasks\/[^/]+\/(approve|reject)$/, methods: ["POST"] },
    // Ending an outreach conversation. Withdraws any draft still waiting on it.
    { pattern: /^admin\/outreach\/threads\/[^/]+\/close$/, methods: ["POST"] },
    /**
     * Social Studio: running research, drafting, editing, submitting and
     * withdrawing posts, making and curating images.
     *
     * Teammate and not admin, because the person who does this every day is the
     * social media manager, a teammate (/social is in TEAMMATE_PATHS). None of
     * these publishes anything: submit only queues an approval, and the publish
     * itself is the tasks approve above, which is identity-stamped. Reads stay
     * open like every other GET; a guest has no /social page to read them from.
     */
    { pattern: /^admin\/social(\/|$)/, methods: ["POST", "PATCH", "PUT", "DELETE"] },
    // Image Studio: deleting a batch removes it for the whole team.
    { pattern: /^admin\/studio\/batches\/[^/]+$/, methods: ["DELETE"] },
    // Video Studio: the same for a video.
    { pattern: /^admin\/studio\/videos\/[^/]+$/, methods: ["DELETE"] },
    // The library: the same for a collection or a picture, and for putting one back.
    { pattern: /^admin\/studio\/library\/(image|video)\/[^/]+$/, methods: ["DELETE"] },
    { pattern: /^admin\/studio\/library\/(items|(image|video)\/[^/]+)\/(delete|restore|purge)$/, methods: ["POST"] },
    // Saying yes to what a video costs, and taking it back.
    { pattern: /^admin\/studio\/videos\/[^/]+\/approval$/, methods: ["POST", "DELETE"] },
    // A recording or a track goes into the video for everybody.
    { pattern: /^admin\/studio\/videos\/[^/]+\/sounds(\/|$)/, methods: ["POST", "DELETE"] },
    // Making it costs money, and so does every answer about a shot.
    { pattern: /^admin\/studio\/videos\/[^/]+\/make(\/|$)/, methods: ["POST"] },
];

/** The two board-wide ones above are owner-only despite living in that list. */
const ADMIN_ONLY_WRITES = [/^admin\/insights\/(sweep|purge)$/];

/**
 * ⚠️ There is no admin-only action on an insight any more. Deliberately.
 *
 * Dismissing used to be owner-only while marking done was not — the argument
 * being that finishing the thing you were asked to do is yours to record, while
 * deciding a finding was never worth doing is a judgement about the business.
 * That argument is still true as a description of the two acts. It stopped being
 * a good rule because of what it cost in practice: the team hit a wall on Dismiss
 * and could not tell it apart from the walls that were bugs (a silently disabled
 * confirm button, an unpushed fix, a filter that hid their own rows), so every
 * one of those read as "the page will not let me". A permission people cannot
 * distinguish from a fault is worse than no permission.
 *
 * Ash's call, 2026-09-03: the team can do anything with an insight. Assign,
 * reassign, hand back, set a date, mark done, dismiss.
 *
 * ## What that means, and it is not nothing
 *
 * A dismissal writes `insight_feedback`, which is what `get_section_feedback`
 * hands the filing agent before it analyses that section again. So a teammate
 * dismissing something genuinely does retrain what the agents raise. The
 * mitigation is not a role check, it is the required note — both close panels
 * refuse an empty one, and the words go to the agent. A dismissal with a reason
 * from whoever knows the reason is better teaching than one from whoever happens
 * to hold the role.
 *
 * Still closed: `sweep` and `purge` above. Neither has a button anywhere in this
 * app — they clear the whole board in one call — so leaving them owner-only
 * blocks nobody and is not part of what was opened up.
 */

/**
 * Paths where the proxy stamps WHO is speaking, overriding whatever the client
 * sent.
 *
 * Posting to an insight's conversation attributes words to a person, and a
 * client-supplied name is a client-supplied name: any signed-in teammate could
 * post as the founder, or as an agent. The session cookie carries the Discord
 * identity inside the signed payload, so it cannot be edited without
 * invalidating the signature — that is the only trustworthy source here.
 *
 * Break-glass password sessions carry no user, and are refused rather than
 * attributed to nobody. An unsigned message on a shared record is worse than a
 * missing one.
 */
/**
 * Which field carries the identity, per path. A thread message is authored; an
 * insight a person filed is *recorded by* them — and `suggested_by`, the person
 * whose idea it actually was, is deliberately NOT stamped, because a manager
 * writing down what somebody said in a standup is two different people and
 * flattening them loses the attribution the feature exists to capture.
 */
/**
 * `optional: true` means "stamp the name if there is one, but do not refuse the
 * request when there is not".
 *
 * The default is the stricter reading, and it is right for a thread message: an
 * unsigned message on a shared record is worse than a missing one, so a
 * break-glass password session — which carries no Discord identity — is turned
 * away rather than attributed to nobody.
 *
 * Dispatching an insight to an agent is not that. The action is legitimate
 * whoever is doing it; we simply may not know their name, and the upstream route
 * already renders an unknown actor as an unqualified "Work assigned to X"
 * instead of inventing one. Refusing it would 403 the owner on a password login
 * for the sake of a byline.
 */
const IDENTITY_STAMPED: { pattern: RegExp; fields: { id: string; name: string }; optional?: boolean }[] = [
    { pattern: /^admin\/insights\/[^/]+\/messages$/, fields: { id: "author_id", name: "author_name" } },
    { pattern: /^admin\/insights$/, fields: { id: "recorded_by_id", name: "recorded_by" } },
    // Closing, dismissing or handing back an insight is a decision with a name on
    // it, and the DM'd teammate acting on their own assignment is exactly the
    // person a client-supplied name would misattribute. `completed_by` on the
    // pipeline route defaulted to "ash" server-side, so every close read as the
    // founder's.
    { pattern: /^admin\/insights\/[^/]+\/feedback$/, fields: { id: "actor_id", name: "actor_name" } },
    { pattern: /^admin\/pipeline\/[^/]+\/reassign$/, fields: { id: "actor_id", name: "actor_name" } },
    // Sending an insight to an agent. `approved_by` on this route defaulted to
    // the literal string "ash", so every agent assignment in every insight's
    // history read as the founder's regardless of who clicked it.
    { pattern: /^admin\/insights\/[^/]+\/assign$/, fields: { id: "actor_id", name: "actor_name" }, optional: true },
    // Closing out a limitation on /agent-behavior. A PATCH, not a POST — see the
    // method check below. Optional for the same reason /assign is: the write is
    // admin-gated either way, so a break-glass session should be able to make it
    // without a byline rather than be refused for lacking one.
    { pattern: /^admin\/agent-behavior\/limitations\/[^/]+$/, fields: { id: "resolved_by_id", name: "actor_name" }, optional: true },
    /**
     * Approving a live-fire action. NOT optional, and this is the strictest entry
     * in the table for a reason: an outreach approval is a person putting the
     * company's name to words a stranger will read, and the row it writes is the
     * only evidence anybody did. A break-glass password session carries no Discord
     * identity, so it is refused rather than recorded as approved by nobody.
     *
     * Before this the route stored `human_note` and nothing else, and the only UI
     * calling it went straight at NEXT_PUBLIC_BOT_URL — so the claim was not one
     * the data could support.
     */
    // Video edit plans: who approved or sent back a plan before it may render.
    { pattern: /^admin\/social\/video\/plans\/[^/]+\/(approve|reject)$/, fields: { id: "actor_id", name: "actor_name" }, optional: true },
    { pattern: /^admin\/tasks\/[^/]+\/approve$/, fields: { id: "approved_by_id", name: "approved_by" } },
    // Rejecting one. The reason is posted into the insight's conversation as a
    // `redirect`, so it is signed for the same reason a thread message is.
    { pattern: /^admin\/tasks\/[^/]+\/reject$/, fields: { id: "rejected_by_id", name: "rejected_by" } },
    // Authorising an agent to contact somebody, and ending that conversation.
    { pattern: /^admin\/outreach\/insight\/[^/]+\/mandate$/, fields: { id: "set_by_id", name: "set_by" } },
    { pattern: /^admin\/outreach\/threads\/[^/]+\/close$/, fields: { id: "closed_by_id", name: "closed_by" } },
    // Facebook Ad Studio: who started a batch, and who gave an image its thumbs up
    // or down. The agency signs in with a shared password, so the name signed into
    // its session is the only thing that tells its people apart. Optional so a
    // break-glass admin can still use the studio, recorded as nobody.
    { pattern: /^admin\/fb-ads\/batches$/, fields: { id: "created_by_id", name: "created_by" }, optional: true },
    // "Generate more" on a batch: who asked for the extra set.
    { pattern: /^admin\/fb-ads\/batches\/[^/]+\/more$/, fields: { id: "created_by_id", name: "created_by" }, optional: true },
    { pattern: /^admin\/fb-ads\/images\/[^/]+\/verdict$/, fields: { id: "verdict_by_id", name: "verdict_by" }, optional: true },
    // Who saved or removed a platform's keys.
    { pattern: CONNECTIONS, fields: { id: "actor_id", name: "actor_name" }, optional: true },
    // Image Studio batches: who made it, who asked for images, whose research. Daily
    // limits are counted per person, so a client must not be able to pick the name.
    { pattern: /^admin\/studio\/(batches|batch-images|research|videos|library)(\/|$)/, fields: { id: "actor_id", name: "actor_name" }, optional: true },
];

async function proxy(req: NextRequest, path: string[]) {
    const secret = process.env.SESSION_SECRET ?? "";
    const session = await sessionFromToken(req.cookies.get(COOKIE_NAME)?.value, secret);
    const role = session?.role ?? (await roleFromToken(req.cookies.get(COOKIE_NAME)?.value, secret));
    if (!role) {
        // JSON, not a redirect: the callers are fetch(), and handing them the
        // login page's HTML surfaces as a JSON parse error three layers away
        // from the actual cause.
        return NextResponse.json(
            { error: "Not signed in", detail: "Dashboard session required." },
            { status: 401 },
        );
    }

    // The agency tier is an allowlist here too, not a list of exceptions: it is
    // people outside the company, and everything else behind this proxy (orders,
    // support tickets, revenue) is ours. Facebook Ads only.
    //
    // Every rule here is matched against the address as the API will read it, not
    // as it was typed: dots resolved, no trailing slash, and in lower case, because
    // Express matches paths without regard to case and `Batches` reaches `batches`.
    const target = new URL(`/${path.join("/")}`, BOT_ORIGIN);
    const upstreamPath = upstreamPathOf(target);
    if (role === "agency" && !isAgencyUpstream(upstreamPath)) {
        return NextResponse.json(
            { error: "Forbidden", detail: "Agency access covers Facebook Ads only." },
            { status: 403 },
        );
    }
    // Within Facebook Ads the agency can make, pick, rename and archive, but not
    // delete: a batch is L&R's record of what was made, and archive already
    // clears it out of the agency's way.
    if (role === "agency" && req.method === "DELETE") {
        return NextResponse.json(
            { error: "Forbidden", detail: "Archive the batch instead. Deleting is for the L&R team." },
            { status: 403 },
        );
    }

    // Some upstream routes are admin-only regardless of what the bot itself enforces.
    //
    // This proxy admits ANY signed-in session, which is correct for almost everything
    // (a guest legitimately reads /admin/agents). Granting an access tier is the
    // exception: without this check a guest could PATCH themselves to admin using the
    // credential this proxy holds — turning the thing built to close a hole into one.
    if (role !== "admin" && ADMIN_ONLY.some((r) => r.test(upstreamPath))) {
        return NextResponse.json(
            { error: "Forbidden", detail: CONNECTIONS.test(upstreamPath) ? "Only an admin can connect or change a platform." : "Admin access is required to change permissions." },
            { status: 403 },
        );
    }
    if (role !== "admin" && ADMIN_ONLY_WRITES.some((r) => r.test(upstreamPath))) {
        return NextResponse.json(
            { error: "Forbidden", detail: "Only an admin can clear the board." },
            { status: 403 },
        );
    }
    if (
        role === "guest" &&
        NOT_GUESTS.some((r) => r.pattern.test(upstreamPath) && (!r.methods || r.methods.includes(req.method)))
    ) {
        return NextResponse.json(
            {
                error: "Forbidden",
                detail: /^admin\/studio\/videos\/[^/]+\/(approval|make|sounds)/.test(upstreamPath)
                    ? "Approving and making a video needs dashboard access. Ask Ash to add you to the team directory, then sign in again."
                    : upstreamPath.startsWith("admin/studio/library")
                    ? "Deleting and restoring needs dashboard access. Ask Ash to add you to the team directory, then sign in again."
                    : upstreamPath.startsWith("admin/studio")
                    ? "Deleting this needs dashboard access. Archive it instead."
                    : upstreamPath.startsWith("admin/social")
                    ? "Social Studio needs dashboard access. Ask Ash to add you to the team directory."
                    : "Changing an insight needs dashboard access. Ask Ash to add you to the team directory.",
            },
            { status: 403 },
        );
    }

    // Only /admin/* is reachable. The bot also serves /message (remote exec,
    // keyed on the Telegram token) and the OAuth callbacks; neither should be
    // reachable through a browser-facing proxy.
    if (!upstreamPath.startsWith("admin/")) {
        return NextResponse.json(
            { error: "Forbidden", detail: "This proxy only forwards /admin/* requests." },
            { status: 403 },
        );
    }

    target.search = req.nextUrl.search;

    const headers = new Headers();
    req.headers.forEach((v, k) => { if (!STRIP_REQUEST.has(k.toLowerCase())) headers.set(k, v); });
    if (BOT_API_KEY) headers.set("x-admin-key", BOT_API_KEY);
    // Lets the bot's audit log tell dashboard traffic from a stray script.
    headers.set("x-forwarded-by", FORWARDED_BY);

    const init: RequestInit = { method: req.method, headers, redirect: "manual" };
    if (req.method !== "GET" && req.method !== "HEAD") {
        // POST, PATCH and PUT. Every entry in the table is scoped by its own path
        // pattern, so admitting another verb widens nothing on its own — but the
        // check has to admit PATCH, or the limitation resolve silently loses its
        // actor, which is the exact failure this whole mechanism exists to fix,
        // and PUT for the same reason: the outreach mandate is a PUT (it creates
        // or updates one authorisation), and an unsigned mandate is not a mandate.
        //
        // An unlisted verb here fails in the dangerous direction — silently, with
        // the write going through unstamped — so this list and the routes' own
        // methods have to be kept in step by hand.
        //
        // DELETE is signed only in the studios, where Recently deleted says who did it, and for platform keys.
        const stamped = req.method === "POST" || req.method === "PATCH" || req.method === "PUT"
            || (req.method === "DELETE" && (upstreamPath.startsWith("admin/studio/") || CONNECTIONS.test(upstreamPath)))
            ? IDENTITY_STAMPED.find((r) => r.pattern.test(upstreamPath))
            : undefined;

        if (stamped) {
            let parsed: Record<string, unknown> = {};
            try { parsed = JSON.parse(new TextDecoder().decode(await req.arrayBuffer()) || "{}"); }
            catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }

            if (!session?.user && !stamped.optional) {
                return NextResponse.json(
                    {
                        error: "No identity on this session",
                        detail: "Signing your name to something on an insight requires a Discord sign-in, not a password session.",
                    },
                    { status: 403 },
                );
            }
            // Overwrite rather than default — a client that sent an author is
            // either confused or lying, and both are corrected the same way.
            // On an optional route with no identity behind the session, both
            // fields are cleared to null: leaving whatever the client sent is
            // exactly the forgery this stamp exists to prevent.
            parsed[stamped.fields.id] = session?.user?.id ?? null;
            parsed[stamped.fields.name] = session?.user?.username ?? null;

            init.body = JSON.stringify(parsed);
            headers.set("content-type", "application/json");
        } else {
            init.body = await req.arrayBuffer();
        }
    }

    let upstream: Response;
    try {
        upstream = await fetch(target, init);
    } catch (err: unknown) {
        // A dead bot must read as a bad gateway, not as a dashboard bug.
        return NextResponse.json(
            { error: "Bot unreachable", detail: err instanceof Error ? err.message : String(err) },
            { status: 502 },
        );
    }

    const out = new Headers();
    upstream.headers.forEach((v, k) => { if (!STRIP_RESPONSE.has(k.toLowerCase())) out.set(k, v); });

    // Streamed through rather than buffered — /admin/drive/img/* serves images
    // and some exports are large.
    return new NextResponse(upstream.body, { status: upstream.status, headers: out });
}

type Ctx = { params: Promise<{ path: string[] }> };
const handler = async (req: NextRequest, ctx: Ctx) => proxy(req, (await ctx.params).path ?? []);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;

/** Proxied responses are per-session and per-request; never cache them. */
export const dynamic = "force-dynamic";

/**
 * ⚠️ DEPLOY ORDER
 *
 * 1. leapsandrebounds-ai-api with ADMIN_AUTH_MODE=audit (blocks nothing, logs what it would)
 * 2. this proxy + BOT_API_KEY here, and the same value as ADMIN_API_KEY there
 * 3. NEXT_PUBLIC_BOT_URL=/api/bot on leapsandrebounds-ai-web — traffic moves onto the
 *    proxy while the bot is still permissive, so a mistake shows up as a broken
 *    panel rather than a broken dashboard
 * 4. only once the audit log is clean: ADMIN_AUTH_MODE=enforce
 *
 * Flipping 4 before 3 401s the whole dashboard. The storefront is unaffected
 * throughout — it calls the bot directly on allowlisted paths and never touches
 * this proxy.
 */
