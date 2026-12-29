/**
 * The one way the browser reaches the API, and the cache in front of it.
 *
 * Every call goes through this app's own proxy (/api/bot), which checks the
 * session and adds the admin key on the server. The key and the API's address
 * never reach the browser.
 *
 * ── Caching ──────────────────────────────────────────────────────────────────
 * Most of what the screens read changes rarely: the product list changes when
 * someone adds a photo, the platforms only with a deploy.
 * Asking for them again on every page visit made each visit wait on the network.
 *
 *   cached()      a GET, kept for a time-to-live. One request per URL at a time:
 *                 two components asking together share the same call.
 *   useCached()   the same for a component: shows what is stored straight away,
 *                 and refreshes quietly in the background once it is stale.
 *   postCached()  a POST whose answer depends only on its body (a prompt
 *                 preview, a composed scene): the same body is not sent twice.
 *   invalidate()  drop what a write has made out of date.
 *
 * Stored in memory and in sessionStorage, so it survives a page change and a
 * reload but ends with the tab. Nothing here is kept across sign-ins: signing
 * out clears it.
 */
import { useCallback, useEffect, useState } from "react";

export const API = "/api/bot";

/** How long each kind of answer stays fresh. */
export const TTL = {
  /** Fixed lists that only change with a deploy. */
  static: 60 * 60_000,
  /** The studio's options. They say which features are on, so an open tab must notice a change soon. */
  options: 60_000,
  /** Lists people add to: products, reference photos, avatars. */
  list: 5 * 60_000,
  /** Figures: fresh enough to trust, short enough to move. */
  figures: 60_000,
  /** The answer to a POST with the same body. */
  derived: 10 * 60_000,
} as const;

const STORE_PREFIX = "lr-cache-v3:";

interface Entry { at: number; data: unknown }
const memory = new Map<string, Entry>();
const inFlight = new Map<string, Promise<unknown>>();

function readEntry(key: string): Entry | undefined {
  const hit = memory.get(key);
  if (hit) return hit;
  if (typeof window === "undefined") return undefined;
  try {
    const raw = sessionStorage.getItem(STORE_PREFIX + key);
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as Entry;
    memory.set(key, entry);
    return entry;
  } catch {
    return undefined;
  }
}

function writeEntry(key: string, data: unknown): void {
  const entry = { at: Date.now(), data };
  memory.set(key, entry);
  if (typeof window === "undefined") return;
  try { sessionStorage.setItem(STORE_PREFIX + key, JSON.stringify(entry)); } catch { /* storage full or blocked: memory still holds it */ }
}

const isFresh = (entry: Entry | undefined, ttl: number) => !!entry && Date.now() - entry.at < ttl;

/** A refusal from the API. `code` is a name that does not change; `message` is for the person. Status 0 means nothing answered. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); }
}
export const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * One call to the app's own API.
 *
 * When the proxy says the API server could not be reached at all, the request
 * never arrived, so it is safe to send again: a server that is restarting is
 * back within a few seconds. Any other failure is reported at once.
 */
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try { res = await fetch(url, init); }
    catch { throw new ApiError("You appear to be offline. Check your connection and try again.", 0, "offline"); }
    const json = await res.json().catch(() => ({}));
    if (res.ok) return json as T;
    const { error, code, detail } = json as { error?: string; code?: string; detail?: string };
    if (error === "Bot unreachable") {
      if (attempt < 4) { await wait(2500); continue; }
      throw new ApiError("The studio's server is not answering. Wait a moment and try again.", 0, "unreachable");
    }
    throw new ApiError((error === "Forbidden" && detail) || error || `Request failed (${res.status})`, res.status, code ?? "");
  }
}

/** A plain, uncached call. Use for anything that changes something. */
export const api = <T,>(path: string, init?: RequestInit) => request<T>(`${API}${path}`, init);

export const post = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const patch = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const put = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const del = <T,>(path: string) => api<T>(path, { method: "DELETE" });

/** What is stored for a key, whatever its age. */
export function peek<T>(key: string): T | undefined {
  return readEntry(key)?.data as T | undefined;
}

/** Share one request between everyone asking for the same key at the same moment. */
function once<T>(key: string, run: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = run().then(data => { writeEntry(key, data); return data; }).finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

/** GET a URL through the cache. `url` is a full same-origin path, e.g. `/api/auth/me`. */
export function cachedUrl<T>(url: string, ttl: number, opts: { force?: boolean } = {}): Promise<T> {
  const entry = readEntry(url);
  if (!opts.force && isFresh(entry, ttl)) return Promise.resolve(entry!.data as T);
  return once(url, () => request<T>(url, { cache: "no-store" }));
}

/** GET an API path through the cache. */
export const cached = <T,>(path: string, ttl: number, opts?: { force?: boolean }) => cachedUrl<T>(`${API}${path}`, ttl, opts);

/** POST through the cache: the same path and body is answered from the store while fresh. */
export function postCached<T>(path: string, body: unknown, ttl: number = TTL.derived): Promise<T> {
  const key = `POST ${path} ${JSON.stringify(body)}`;
  const entry = readEntry(key);
  if (isFresh(entry, ttl)) return Promise.resolve(entry!.data as T);
  return once(key, () => post<T>(path, body));
}

/** Drop every stored answer whose key contains `part`. Call after a write. No argument clears everything. */
/** Put a known-good answer into the cache, so a change made here does not need a refetch to show. */
export const remember = (path: string, data: unknown): void => writeEntry(`${API}${path}`, data);

export function invalidate(part = ""): void {
  for (const key of [...memory.keys()]) if (key.includes(part)) memory.delete(key);
  if (typeof window === "undefined") return;
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(STORE_PREFIX) && k.includes(part)) sessionStorage.removeItem(k);
    }
  } catch { /* nothing to clear */ }
}

export interface Cached<T> {
  data: T | undefined;
  /** True only when there is nothing to show yet. A background refresh does not set it. */
  loading: boolean;
  /** True while a newer copy is being fetched behind what is on screen. */
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
}

/**
 * Read a URL in a component. What is stored shows at once, even if stale, and a
 * fresh copy replaces it when it arrives, so a screen someone has seen before
 * never opens on a spinner.
 */
export function useCachedUrl<T>(url: string, ttl: number): Cached<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let dead = false;
    const stored = readEntry(url);
    // Read after mount, not during render: the server has no store, and rendering from it would mismatch.
    void Promise.resolve().then(() => {
      if (dead) return;
      if (stored) setData(stored.data as T);
      if (isFresh(stored, ttl) && tick === 0) return;
      setRefreshing(true);
      cachedUrl<T>(url, ttl, { force: tick > 0 })
        .then(fresh => { if (!dead) { setData(fresh); setError(null); } })
        .catch(e => { if (!dead) setError(e instanceof Error ? e.message : "Could not load"); })
        .finally(() => { if (!dead) setRefreshing(false); });
    });
    return () => { dead = true; };
  }, [url, ttl, tick]);

  const refresh = useCallback(() => setTick(t => t + 1), []);
  return { data, loading: data === undefined && !error, refreshing, error, refresh };
}

export const useCached = <T,>(path: string, ttl: number) => useCachedUrl<T>(`${API}${path}`, ttl);
