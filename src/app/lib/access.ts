/**
 * Who can open what, in version 2.
 *
 * Every screen (see `MIN_TIER`) is open to every signed-in person.
 * None shows revenue or staff data, so the guest, teammate and admin tiers
 * see the same thing. The tier is still read at sign-in and kept on the
 * session, so a screen that needs a higher tier can be added to
 * `MIN_TIER` without touching the sign-in flow.
 *
 * The agency tier (an outside ad agency's password sign-in in version 1) has
 * no screen here and is refused.
 */

export type Tier = "guest" | "teammate" | "admin" | "agency";

export const HOME = "/dashboard";

const RANK: Record<Tier, number> = { agency: 0, guest: 1, teammate: 2, admin: 3 };

/** The lowest tier that may open each section. A path not listed is closed to everyone. */
export const MIN_TIER: Record<string, Tier> = {
  "/dashboard": "guest",
  "/studio": "guest",
  "/videos": "guest",
  "/library": "guest",
  "/campaigns": "guest",
};

const matches = (prefix: string, pathname: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

export function canAccess(tier: Tier, pathname: string): boolean {
  const section = Object.keys(MIN_TIER).find(p => matches(p, pathname));
  return !!section && RANK[tier] >= RANK[MIN_TIER[section]!];
}

/** Where a person lands after signing in. */
export function landingFor(tier: Tier): string {
  void tier; // every tier lands in the same place today; the parameter keeps the call sites ready for when one does not
  return HOME;
}

/** No agency surface exists in version 2, so the API proxy lets nothing through for that tier. */
export function isAgencyUpstream(upstreamPath: string): boolean {
  void upstreamPath;
  return false;
}
