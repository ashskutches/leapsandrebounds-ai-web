"use client";
import { ApiError, api, errorText } from "@/app/lib/api";

const POLL_MS = 3_000, HIDDEN_MS = 15_000;
const following = new Set<string>();

/**
 * Asks the server how far some work is until it is over. `take` puts an answer where
 * it belongs and says whether to go on. One question at a time for each job.
 */
export async function followJob<J>(o: { id: string; path: string; first?: J | undefined; take: (job: J) => boolean; /** The server does not know it any more. */ lost: () => void; /** Signed out. */ refused: (text: string) => void }) {
  if (following.has(o.id)) return;
  following.add(o.id);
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
  } finally { following.delete(o.id); }
}
