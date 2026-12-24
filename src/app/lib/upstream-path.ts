/**
 * The path as the API will read it, for matching the proxy's rules against.
 *
 * Express ignores letter case and a trailing slash, and an address resolves its
 * own dots, so `admin/studio/Batches/1/` reaches the same route as
 * `admin/studio/batches/1`. A rule matched against what was typed could be walked
 * around by typing it differently.
 */
export function upstreamPathOf(target: URL): string {
  let path = target.pathname;
  try { path = decodeURIComponent(path); } catch { /* not valid encoding: matched as it is */ }
  return path.replace(/\/{2,}/g, "/").replace(/^\/|\/$/g, "").toLowerCase();
}
