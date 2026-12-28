/**
 * Where to go after signing in, when the address asks for a page.
 *
 * Only a page on this site is accepted. Anything else would let a link to our
 * own sign-in page send somebody to another site the moment they had typed a
 * password, which is how phishing links are built.
 */
const HERE = "https://here.invalid";

export function safePath(raw: string | null | undefined, fallback = "/dashboard"): string {
  // Browsers read "\" as "/", and "//host" as another site.
  if (!raw || !raw.startsWith("/") || /^\/[\\/]/.test(raw) || /[\u0000-\u001f\\]/.test(raw)) return fallback;
  try {
    const u = new URL(raw, HERE);
    return u.origin === HERE ? u.pathname + u.search + u.hash : fallback;
  } catch { return fallback; }
}
