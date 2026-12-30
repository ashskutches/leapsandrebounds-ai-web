"use client";
import { ApiError, api, errorText } from "@/app/lib/api";

const POLL_MS = 3_000, HIDDEN_MS = 15_000;
/** No answer is not a no: the page was left, or the line dropped, just after the press. The server may well be at work, and it is paid for, so it is asked. */
export const noAnswer = (err: unknown) => err instanceof ApiError && err.code === "offline";

const following = new Set<string>();
/**
 * Work whose request is still on its way. The server does not know it yet, so asking about it would look as if it
 * was lost. The press that sends the request follows it as soon as it is answered.
 */
const asking = new Set<string>();
export const isAsking = (id: string) => asking.has(id);
export async function whileAsking<T>(id: string, send: () => Promise<T>): Promise<T> { asking.add(id); try { return await send(); } finally { asking.delete(id); } }

/**
 * Asks the server how far some work is until it is over. `take` puts an answer where
 * it belongs and says whether to go on. One question at a time for each video and job.
 */
export async function followJob<J>(o: { /** The video it is for. */ key: string; id: string; path: string; first?: J | undefined; take: (job: J) => boolean; /** The server does not know it any more. */ lost: () => void; /** Signed out. */ refused: (text: string) => void }) {
  // A video that was just moved to the server is followed there while the old one is still letting go.
  const mine = `${o.key} ${o.id}`;
  if (following.has(mine)) return;
  following.add(mine);
  let job = o.first;
  try {
    for (;;) {
      if (job && !o.take(job)) break;
      if (job) await new Promise(r => setTimeout(r, document.hidden ? HIDDEN_MS : POLL_MS));
      try { job = await api<J>(`${o.path}/${o.id}`, { cache: "no-store" }); }
      catch (err) {
        if (err instanceof ApiError && err.status === 404) { o.lost(); break; }
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) { o.refused(errorText(err, "Sign in again to see how far it is.")); break; }
        // A bad moment: ask again.
        await new Promise(r => setTimeout(r, POLL_MS));
      }
    }
  } finally { following.delete(mine); }
}
