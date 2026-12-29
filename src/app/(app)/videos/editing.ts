/** Steps 6 and 7: the edit of a finished video. The document belongs to components/video-editor; the server keeps it and makes the file. */
import type { Media, Project } from "@/components/video-editor";

export interface EditedFile { id: string; status: "waiting" | "running" | "done" | "failed"; note: string; seconds: number | null; url: string | null; download: string | null; /** Made from the edit as it is saved now. */ current: boolean }
export interface EditCard { project: Project; /** 0 until something was changed. */ version: number; by: string | null; /** The video was made again since this edit was begun. */ newer: boolean; media: Media[]; export: EditedFile | null }
export const FILE_MAX = 24 * 1024 * 1024;
export const beingMade = (e: EditedFile | null) => e?.status === "waiting" || e?.status === "running";

/** The save of an edit that is on its way, so what comes after the editor can wait for it. */
const saving = new Map<string, Promise<boolean>>();
export function noteSave(id: string, work: Promise<unknown>) { saving.set(id, work.then(() => true, () => false)); }
/** Waits until nothing is being saved. False when the last one failed. */
export async function saved(id: string): Promise<boolean> {
  for (;;) {
    const now = saving.get(id);
    if (!now) return true;
    const ok = await now;
    // The editor starts its next save as soon as one ends.
    await new Promise(r => setTimeout(r, 0));
    if (saving.get(id) === now) { saving.delete(id); return ok; }
  }
}
/** The name of a downloaded file. */
export const fileName = (name: string) => `${["leaps-and-rebounds", name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50).replace(/^-+|-+$/g, "")].filter(Boolean).join("-")}.mp4`;
