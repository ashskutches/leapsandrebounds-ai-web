"use client";
/** Making the previews. The server does the work; this asks how far it is, on any step, and also after a refresh. */
import { useEffect, useSyncExternalStore } from "react";
import { ApiError, api, errorText, invalidate, post } from "@/app/lib/api";
import { newId } from "../../studio/batches";
import { colorOf } from "../draft";
import { startJob, takeJob, type Job } from "../previews";
import { promptInput, versionOf } from "../prompt";
import { changeDraft, readDraft } from "./useVideoDraft";

const POLL_MS = 3_000, HIDDEN_MS = 15_000;
interface Work { job: Job | null; error: string | null }
const IDLE: Work = { job: null, error: null };
let work = IDLE;
const watching = new Set<() => void>();
const tell = (next: Work) => { work = next; watching.forEach(f => f()); };
const subscribe = (f: () => void) => { watching.add(f); return () => { watching.delete(f); }; };
export const usePreviewWork = () => useSyncExternalStore(subscribe, () => work, () => IDLE);

const path = "/admin/studio/videos/previews";
const forget = () => changeDraft(d => ({ ...d, previews: { ...d.previews, job: null } }));
let following = "";

async function follow(id: string, first?: Job) {
  if (following === id) return;
  following = id;
  let job = first;
  try {
    for (;;) {
      if (job) {
        const now = job;
        changeDraft(d => takeJob(d, now));
        // What could not be made stays on show, with why, until something else is made.
        tell({ job: now, error: null });
      }
      if (readDraft().previews.job?.id !== id) break;
      await new Promise(r => setTimeout(r, document.hidden ? HIDDEN_MS : POLL_MS));
      try { job = await api<Job>(`${path}/${id}`, { cache: "no-store" }); }
      catch (err) {
        // The server was restarted, or the work is a day old. Anything else is a bad moment: ask again.
        if (err instanceof ApiError && err.status === 404) { forget(); tell({ job: null, error: "The server restarted while these were being made. Pictures that were finished are in Image Studio. Make the missing ones again." }); break; }
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) { tell({ ...work, error: errorText(err, "Sign in again to see your previews.") }); break; }
      }
    }
  } finally { following = ""; invalidate("/admin/studio/summary"); invalidate("/admin/studio/earlier-images"); }
}

/** Pays for the pictures in `only`. The others stay, and the new ones are made to match them. Only ever called from a button. */
export async function makePreviews(only: readonly number[], people: readonly { id: string }[]) {
  const d = readDraft(), v = versionOf(d), input = promptInput(d, colorOf(d), people);
  if (d.previews.job || !v || !input || !only.length) return;
  const id = newId();
  changeDraft(now => startJob(now, id, input, only));
  tell(IDLE);
  try {
    const job = await post<Job>(path, {
      id, ...input, only, look: v.look ?? "", beats: v.beats.map(({ name, shows, caption, says, camera }) => ({ name, shows, caption, says, camera })),
      keep: d.previews.shots.flatMap((s, i) => (s && !only.includes(i + 1) ? [{ n: i + 1, url: s.url }] : [])),
    });
    void follow(id, job);
  } catch (err) {
    forget();
    const off = err instanceof ApiError && err.status === 404;
    tell({ job: null, error: off ? "Making previews is not turned on for this server yet." : errorText(err, "The previews could not be started.") });
  }
}
export async function stopPreviews() {
  const id = readDraft().previews.job?.id;
  if (!id) return;
  try { const job = await post<Job>(`${path}/${id}/cancel`, {}); changeDraft(d => takeJob(d, job)); tell({ job, error: null }); }
  catch (err) { tell({ ...work, error: errorText(err, "The previews could not be stopped.") }); }
}

/** Carry on with work that was going when the page was closed or refreshed. */
export function useFollowPreviews(id: string | undefined) {
  useEffect(() => {
    if (!id) return;
    // After the press that started it, which follows it itself.
    const t = setTimeout(() => void follow(id), 1500);
    return () => clearTimeout(t);
  }, [id]);
}
