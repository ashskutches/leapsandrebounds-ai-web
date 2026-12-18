import { BOT_DIRECT_ORIGIN } from "@/app/lib/apiIdentity";

const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL ?? "";

/**
 * Start a Google OAuth flow on the API for one agent.
 *
 * The API's /auth/* start routes only accept a short-lived ticket bound to the
 * agent (security/oauth-ticket.ts in the api), which stops anyone outside from
 * attaching their own Google account to an agent. The ticket comes from
 * /admin/oauth-ticket through the session-checked proxy; the flow itself has to
 * be a full-page navigation to the API, so it goes to BOT_DIRECT_ORIGIN.
 *
 * If the ticket request fails the flow still starts without one: the API lets
 * that through while ADMIN_AUTH_MODE is audit and refuses it under enforce.
 */
export async function startGoogleOAuth(kind: "gmail" | "drive" | "calendar", agentId: string): Promise<void> {
    let ticket = "";
    try {
        const res = await fetch(`${BOT_URL}/admin/oauth-ticket?kind=${kind}&agent_id=${encodeURIComponent(agentId)}`);
        if (res.ok) ticket = ((await res.json()) as { ticket?: string }).ticket ?? "";
    } catch { /* fall through without a ticket */ }
    window.location.href =
        `${BOT_DIRECT_ORIGIN}/auth/${kind}?agent_id=${encodeURIComponent(agentId)}` +
        (ticket ? `&ticket=${encodeURIComponent(ticket)}` : "");
}
