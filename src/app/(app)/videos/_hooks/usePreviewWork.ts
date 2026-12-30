"use client";
/** Making the previews. The server does the work; this asks how far it is, on any step, and also after a refresh. */
import { useEffect } from "react";
import { ApiError, errorText, invalidate, post } from "@/app/lib/api";
import { FRONT } from "@/components/rebounder/angle";
import { anglePicture } from "@/components/rebounder/picture";
import { newId } from "@/app/lib/new-id";
import { colorOf } from "../draft";
import { adoptJob, startJob, takeJob, type Job } from "../previews";
import { promptInput, versionOf } from "../prompt";
import { followJob, isAsking, noAnswer, whileAsking } from "./followJob";
import { perVideo } from "./perVideo";
import { activeVideo, changeDraft, readDraft, videoIdOf } from "./useVideoDraft";

interface Work { job: Job | null; error: string | null }
const IDLE: Work = { job: null, error: null };
const work = perVideo<Work>(IDLE);
export const usePreviewWork = work.use;

const path = "/admin/studio/videos/previews";
const forget = (key: string) => changeDraft(d => ({ ...d, previews: { ...d.previews, job: null } }), key);

const follow = (key: string, id: string, first?: Job) => followJob<Job>({
  key, id, path, first,
  take: job => {
    changeDraft(d => takeJob(d, job), key);
    // What could not be made stays on show, with why, until something else is made.
    work.set(key, { job, error: null });
    const going = readDraft(key).previews.job?.id === id;
    if (!going) { invalidate("/admin/studio/summary"); invalidate("/admin/studio/earlier-images"); }
    return going;
  },
  lost: () => { forget(key); work.set(key, { job: null, error: "The server restarted while these were being made, or never got the request. Pictures that were finished are in Image Studio. Make the missing ones again." }); },
  refused: error => work.set(key, { ...work.get(key), error }),
});

/** Pays for the pictures in `only`. The others stay, and the new ones are made to match them. Only ever called from a button. */
export async function makePreviews(only: readonly number[], people: readonly { id: string }[], { key = activeVideo(), fix = "" }: { key?: string; /** What was wrong with the last ones. */ fix?: string } = {}) {
  const d = readDraft(key), v = versionOf(d), input = promptInput(d, colorOf(d), people);
  if (d.previews.job || !v || !input || !only.length) return;
  const id = newId();
  changeDraft(now => startJob(now, id, input, only), key);
  work.set(key, IDLE);
  try {
    const job = await whileAsking(id, async () => {
      const { color, size, view = FRONT } = input.choices, angle = await anglePicture({ color, size: size === "48" ? "48" : "40", view });
      return post<Job>(path, {
        id, ...input, ...(angle ? { rebounder_view_url: angle } : {}), only, ...videoIdOf(key), ...(fix ? { fix } : {}), look: v.look ?? "", beats: v.beats.map(({ name, shows, caption, says, camera }) => ({ name, shows, caption, says, camera })),
        keep: d.previews.shots.flatMap((s, i) => (s && !only.includes(i + 1) ? [{ n: i + 1, url: s.url }] : [])),
      });
    });
    changeDraft(now => adoptJob(now, id, job.id), key);
    void follow(key, job.id, job);
  } catch (err) {
    if (noAnswer(err)) { void follow(key, id); return; }
    forget(key);
    const off = err instanceof ApiError && err.status === 404;
    work.set(key, { job: null, error: off ? "Making previews is not turned on for this server yet." : errorText(err, "The previews could not be started.") });
  }
}
export async function stopPreviews() {
  const key = activeVideo(), id = readDraft(key).previews.job?.id;
  if (!id) return;
  try { const job = await post<Job>(`${path}/${id}/cancel`, {}); changeDraft(d => takeJob(d, job), key); work.set(key, { job, error: null }); }
  catch (err) { work.set(key, { ...work.get(key), error: errorText(err, "The previews could not be stopped.") }); }
}

/** Carry on with work that was going when the page was closed or refreshed. */
export function useFollowPreviews(id: string | undefined) {
  useEffect(() => {
    if (!id) return;
    // After the press that started it, which follows it itself.
    const key = activeVideo(), t = setTimeout(() => { if (!isAsking(id)) void follow(key, id); }, 1500);
    return () => clearTimeout(t);
  }, [id]);
}
