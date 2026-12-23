/**
 * Sign-in with an ID and a password.
 *
 * Accounts come from the LOGIN_USERS environment variable, a JSON list:
 *
 *   [{ "id": "ash", "password": "…", "role": "admin", "name": "Ash" }]
 *
 * `role` is guest, teammate or admin (default teammate). `name` is what the
 * sidebar shows (default: the id).
 *
 * When LOGIN_USERS is not set, the shared passwords still work with any ID:
 * DASHBOARD_PASSWORD gives a teammate session and ADMIN_PASSWORD an admin one,
 * and the ID typed is shown as the person's name. That keeps a server that has
 * only the old password variables usable.
 *
 * Passwords are compared in constant time. Nothing here is sent to the browser.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { Role, SessionUser } from "./session";

export interface LoginAccount { id: string; password: string; role: Role; name: string }
export interface LoginResult { role: Role; user: SessionUser }

const ROLES: Role[] = ["guest", "teammate", "admin"];
const ID_SHAPE = /^[a-z0-9][a-z0-9._@-]{1,63}$/;

export const normaliseId = (raw: unknown): string => String(raw ?? "").trim().toLowerCase();

/** Equal without leaking, through timing, how much of the password matched. */
function same(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function parseAccounts(raw: string | undefined): LoginAccount[] {
  if (!raw?.trim()) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .map(a => ({
        id: normaliseId(a?.id),
        password: typeof a?.password === "string" ? a.password : "",
        role: (ROLES.includes(a?.role) ? a.role : "teammate") as Role,
        name: typeof a?.name === "string" && a.name.trim() ? a.name.trim().slice(0, 60) : "",
      }))
      .filter(a => ID_SHAPE.test(a.id) && a.password.length >= 8)
      .map(a => ({ ...a, name: a.name || a.id }));
  } catch {
    return [];
  }
}

const userFor = (id: string, name: string): SessionUser => ({ id: `local:${id}`, username: name, avatar: null });

/** The session an ID and password earn, or null. */
export function checkLogin(idRaw: unknown, passwordRaw: unknown, env: Record<string, string | undefined> = process.env): LoginResult | null {
  const id = normaliseId(idRaw);
  const password = typeof passwordRaw === "string" ? passwordRaw : "";
  if (!ID_SHAPE.test(id) || !password) return null;

  const accounts = parseAccounts(env.LOGIN_USERS);
  if (accounts.length) {
    // Every account is compared, so an unknown ID takes as long as a known one.
    let match: LoginAccount | null = null;
    for (const a of accounts) if (same(a.id, id) && same(a.password, password)) match = a;
    return match ? { role: match.role, user: userFor(match.id, match.name) } : null;
  }

  if (env.ADMIN_PASSWORD && same(env.ADMIN_PASSWORD, password)) return { role: "admin", user: userFor(id, id) };
  if (env.DASHBOARD_PASSWORD && same(env.DASHBOARD_PASSWORD, password)) return { role: "teammate", user: userFor(id, id) };
  return null;
}

/** Whether ID and password sign-in can work on this server at all. */
export const loginConfigured = (env: Record<string, string | undefined> = process.env): boolean =>
  parseAccounts(env.LOGIN_USERS).length > 0 || Boolean(env.DASHBOARD_PASSWORD || env.ADMIN_PASSWORD);
