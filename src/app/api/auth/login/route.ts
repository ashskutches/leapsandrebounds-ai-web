import { NextRequest, NextResponse } from "next/server";
import { createToken, sessionCookie } from "@/app/lib/session";
import { checkLogin, loginConfigured } from "@/app/lib/logins";

/**
 * Sign in with an ID and a password. Accounts and the fallback to the shared
 * passwords are described in lib/logins.ts.
 *
 * A wrong ID and a wrong password get the same answer after the same delay, so
 * the response does not say which of the two was wrong.
 */
export async function POST(req: NextRequest) {
    let body: { id?: unknown; password?: unknown };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const secret = process.env.SESSION_SECRET ?? "";
    if (!secret || !loginConfigured()) {
        console.error("Sign-in is not configured: SESSION_SECRET and LOGIN_USERS or DASHBOARD_PASSWORD are needed");
        return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });
    }

    const result = checkLogin(body.id, body.password);
    if (!result) {
        await new Promise((r) => setTimeout(r, 600)); // slows guessing
        return NextResponse.json({ error: "Invalid sign-in" }, { status: 401 });
    }

    const res = NextResponse.json({ ok: true, role: result.role });
    res.cookies.set(sessionCookie(await createToken(result.role, secret, result.user)));
    return res;
}
