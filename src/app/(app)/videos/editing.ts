/** Step 6: the edit of a finished video. The document belongs to components/video-editor; the server keeps it and makes the file. */
import type { Media, Project } from "@/components/video-editor";

export interface EditedFile { id: string; status: "waiting" | "running" | "done" | "failed"; note: string; seconds: number | null; url: string | null; download: string | null; /** Made from the edit as it is saved now. */ current: boolean }
export interface EditCard { project: Project; /** 0 until something was changed. */ version: number; by: string | null; /** The video was made again since this edit was begun. */ newer: boolean; media: Media[]; export: EditedFile | null }
export const FILE_MAX = 24 * 1024 * 1024;
export const beingMade = (e: EditedFile | null) => e?.status === "waiting" || e?.status === "running";

/** The name of a downloaded file. A picture says that it is the thumbnail. */
export const fileName = (name: string, ext: "mp4" | "jpg" = "mp4") => `${["leaps-and-rebounds", name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50).replace(/^-+|-+$/g, ""), ext === "jpg" ? "thumbnail" : ""].filter(Boolean).join("-")}.${ext}`;
