/**
 * How this app (leapsandrebounds-ai-web) names itself to the API
 * (leapsandrebounds-ai-api), and the stored values that carry that name.
 *
 * Everything here used to say "mission-control". Rows written before the rename
 * keep the old values, so every read goes through a helper that accepts both.
 */

/**
 * The API's production origin, used when no BOT_ORIGIN / INTERNAL_BOT_URL is set.
 * This is Railway's generated domain for the service and must stay exactly as is,
 * whatever the service is called.
 */
export const RAILWAY_API_ORIGIN = "https://gravity-claw-production-fb9e.up.railway.app";

/** Bare host of RAILWAY_API_ORIGIN, for places that substitute a host into a URL. */
export const RAILWAY_API_HOST = new URL(RAILWAY_API_ORIGIN).host;

/** `x-forwarded-by` on requests this app proxies to the API. */
export const FORWARDED_BY = "leapsandrebounds-ai-web";

/** `x-forwarded-by` on the API calls the Raven pipeline route makes. */
export const FORWARDED_BY_RAVEN = "leapsandrebounds-ai-web-raven";

/** Name this app writes into `created_by` / `by` / `set_by` fields it fills itself. */
export const WEB_ACTOR = "leapsandrebounds-ai-web";

/** `agent_name` for images made in Content > Generate (the studio). */
export const STUDIO_AGENT_NAME = "web/studio";

/** The value rows written before the rename still carry. Read-only: never write it. */
export const LEGACY_STUDIO_AGENT_NAME = "mission-control/studio";

/** Prefixes this app has used on agent_name values it writes, newest first. */
const WEB_AGENT_PREFIXES = ["web/", "mission-control/"] as const;

/** True for an image made in the studio, under either the current or the legacy name. */
export function isStudioAgentName(agentName: string | null | undefined): boolean {
    return agentName === STUDIO_AGENT_NAME || agentName === LEGACY_STUDIO_AGENT_NAME;
}

/** agent_name for display: drops this app's own prefix ("web/studio" and the legacy form both read "studio"). */
export function agentNameLabel(agentName: string): string {
    for (const prefix of WEB_AGENT_PREFIXES) {
        if (agentName.startsWith(prefix)) return agentName.slice(prefix.length);
    }
    return agentName;
}

/**
 * Where the browser goes for the few API paths that cannot run through the
 * /api/bot proxy: the Google OAuth starts (/auth/*, a full-page navigation whose
 * callback lands on the API) and the voice form (/voice/*, authorised by its own
 * signed token). The proxy forwards /admin/* only, so once NEXT_PUBLIC_BOT_URL is
 * the relative "/api/bot" these would 403. Everything else must keep using
 * NEXT_PUBLIC_BOT_URL, or it skips the proxy's session check.
 */
const PUBLIC_BOT_URL = (process.env.NEXT_PUBLIC_BOT_URL ?? "").trim();
export const BOT_DIRECT_ORIGIN =
    (process.env.NEXT_PUBLIC_BOT_ORIGIN ?? "").trim() ||
    (/^https?:\/\//.test(PUBLIC_BOT_URL) ? PUBLIC_BOT_URL : RAILWAY_API_ORIGIN);
