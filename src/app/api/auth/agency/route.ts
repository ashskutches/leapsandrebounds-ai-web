import { NextRequest, NextResponse } from "next/server";
import { createToken, sessionCookie } from "@/app/lib/session";

/**
 * Agency sign-in: a name and the shared AGENCY_PASSWORD -> an "agency" session.
 *
 * For the Facebook ad agency, whose people are not in our Discord. The session
 * reaches Facebook Ads and nothing else (lib/access.ts for pages, the bot proxy
 * for API calls).
 *
 * The name is not a credential, it is a byline. One shared password cannot tell
 * people apart, so each person says who they are and that name is signed into the
 * session. It is what Ad Studio records on every batch and every thumbs up or down,
 * so "who made this" has an answer. Someone could type a colleague's name; the
 * password is the boundary, the name is attribution inside it.
 *
 * Rotating AGENCY_PASSWORD stops new sign-ins only. Sessions already issued last
 * their 30 days; rotating SESSION_SECRET is the kill switch for those (and signs
 * everyone else out too).
 */

const NAME_MIN = 2;
const NAME_MAX = 40;

function slug(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "member";
}

export async function POST(req: NextRequest) {
    const agencyPassword = process.env.AGENCY_PASSWORD;
    const secret = process.env.SESSION_SECRET ?? "";

    if (!agencyPassword) {
        return NextResponse.json({ error: "Agency access is not set up" }, { status: 503 });
    }
    if (!secret) {
        console.error("SESSION_SECRET is not set");
        return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });
    }

    let body: { name?: unknown; password?: unknown };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
    if (name.length < NAME_MIN || name.length > NAME_MAX) {
        return NextResponse.json({ error: `Enter your name (${NAME_MIN} to ${NAME_MAX} characters).` }, { status: 400 });
    }

    if (typeof body.password !== "string" || body.password !== agencyPassword) {
        // Small delay to slow brute force
        await new Promise((r) => setTimeout(r, 500));
        return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }

    const user = { id: `agency:${slug(name)}`, username: name, avatar: null };
    const res = NextResponse.json({ ok: true, role: "agency" });
    res.cookies.set(sessionCookie(await createToken("agency", secret, user)));
    return res;
}
