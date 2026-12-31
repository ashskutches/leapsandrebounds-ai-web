"use client";
/**
 * The edit of each open video: saving it, and making and downloading its file. Outside React, because both
 * go on while the person walks between Edit and Thumbnail.
 */
import { useEffect } from "react";
import { ApiError, api, errorText, post, put } from "@/app/lib/api";
import { whileGenerating } from "@/components/LeaveWarning";
import type { Project } from "@/components/video-editor";
import { beingMade, type EditCard, type EditedFile } from "../editing";
import type { MakingCard } from "../making";
import { perVideo } from "./perVideo";
import { saveFile } from "./saveFile";

const POLL_MS = 3_000, path = (id: string) => `/admin/studio/videos/${id}`;

// ── Saving ───────────────────────────────────────────────────────────────────

/** The last save of each edit, and what it could not save. */
const saves = new Map<string, { job: Promise<unknown>; lost: { project: Project; version: number; clash: boolean } | null }>();
export const isClash = (err: unknown) => err instanceof ApiError && err.code === "studio_video_conflict";
export async function saveEdit(id: string, version: number, project: Project): Promise<number> {
  const job = put<{ version: number }>(`${path(id)}/edit`, { version, project });
  saves.set(id, { job, lost: null });
  try { return (await job).version; }
  catch (err) { saves.set(id, { job, lost: { project, version, clash: isClash(err) } }); throw err; }
}
/** Waits for what the editor was still saving when it closed. Answers what could not be saved. */
export async function editSaved(id: string) {
  for (let job: Promise<unknown> | undefined; (job = saves.get(id)?.job); await new Promise(r => setTimeout(r, 0))) {
    await job.catch(() => undefined);
    // The editor sends what is left right after the save before it.
    await new Promise(r => setTimeout(r, 0));
    if (saves.get(id)?.job === job) break;
  }
  return saves.get(id)?.lost ?? null;
}
export const forgetLost = (id: string) => { saves.delete(id); };

// ── The file ─────────────────────────────────────────────────────────────────

export interface FileWork { doing: "" | "making" | "saved"; error: string | null }
const IDLE: FileWork = { doing: "", error: null };
const work = perVideo<FileWork>(IDLE);
/** The file made last, and the edit it is of: the same edit is not made twice. */
const made = new Map<string, { of: string; file: EditedFile }>(), running = new Map<string, { of: string; job: Promise<void> }>();
/** The screens that show this video's file. With none left, nothing is downloaded by itself. */
const watched = new Map<string, number>();
const keyOf = (p: Project) => JSON.stringify(p);

export const rememberFile = (id: string, card: EditCard) => {
  if (card.export?.current && card.export.status !== "failed") made.set(id, { of: keyOf(card.project), file: card.export });
  if (work.get(id).doing !== "making") work.set(id, IDLE);
};
export function useVideoFile(id: string): FileWork {
  useEffect(() => { watched.set(id, (watched.get(id) ?? 0) + 1); return () => { watched.set(id, watched.get(id)! - 1); }; }, [id]);
  return work.use();
}
/** One press: the file is made if this edit has none yet, and then saved on the person's computer. `untouched`: nothing was ever edited, so it is the finished video itself. */
export function downloadVideo(id: string, project: Project, untouched: boolean): Promise<void> {
  const of = keyOf(project), now = running.get(id);
  if (now?.of === of) return now.job;
  const job = (now?.job ?? Promise.resolve()).catch(() => undefined).then(() => whileGenerating("video", () => make(id, project, of, untouched))).finally(() => { if (running.get(id)?.job === job) running.delete(id); });
  running.set(id, { of, job });
  return job;
}
async function make(id: string, project: Project, of: string, untouched: boolean) {
  work.set(id, { doing: "making", error: null });
  try {
    let url = untouched ? (await api<MakingCard>(`${path(id)}/make`, { cache: "no-store" })).make?.cut?.download : null;
    if (!url) {
      let file = made.get(id)?.of === of ? made.get(id)!.file : null;
      if (!file) { file = (await post<{ export: EditedFile }>(`${path(id)}/export`, { project })).export; made.set(id, { of, file }); }
      while (beingMade(file)) {
        await new Promise(r => setTimeout(r, POLL_MS));
        if (!watched.get(id)) { work.set(id, IDLE); return; }
        // A bad moment: ask again.
        file = await api<{ export: EditedFile }>(`${path(id)}/export`, { cache: "no-store" }).then(r => r.export, () => file!);
        made.set(id, { of, file });
      }
      if (file.status === "failed") { made.delete(id); throw new Error(file.note); }
      url = file.download;
    }
    if (!url) throw new Error("The file could not be found. Try again.");
    await saveFile(url, id);
    work.set(id, { doing: "saved", error: null });
  } catch (err) { work.set(id, { doing: "", error: errorText(err, "The video could not be downloaded. Try again.") }); throw err; }
}
