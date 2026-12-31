"use client";
import { fileName } from "../editing";
import { describe, videoName } from "../saved";
import { readDraft, readOpen } from "./useVideoDraft";

/** Saves a video or its thumbnail on the person's computer. A plain link to another address would open it in the browser instead. */
export async function saveFile(url: string, key: string, ext?: "mp4" | "jpg", /** Tells files of one video apart. */ note = ""): Promise<void> {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const file = URL.createObjectURL(await r.blob()), a = document.createElement("a");
    a.href = file; a.download = fileName(videoName({ name: readOpen(key).name, title: describe(readDraft(key)).title }), ext).replace(/(\.\w+)$/, `${note && `-${note}`}$1`);
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(file), 60_000);
  } catch { window.location.assign(url); }
}
