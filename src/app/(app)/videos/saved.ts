/**
 * A saved video as the server keeps it, and what the list shows of it. No network
 * and no React.
 */
import { newId } from "../../lib/new-id.ts";
import { EMPTY, SCENES, ownPicture, parseDraft, reach, scenePicture, type VideoDraft } from "./draft.ts";
import { STEPS } from "./steps.ts";

export interface VideoCard {
  id: string; name: string; title: string; step: number; cover_url: string | null; version: number;
  created_by: string | null; created_at: string; updated_at: string; archived_at: string | null;
}
export interface VideoPage { videos: VideoCard[]; next_cursor: string | null }

/** What the list needs to know about a draft, written with every save. */
export function describe(d: VideoDraft): { title: string; step: number; cover_url: string | null } {
  const own = ownPicture(d), scene = d.start === "scene" ? SCENES.find(s => s.id === d.scene) : undefined;
  const title = d.start === "own" ? d.own.trim() : d.start === "research" ? d.research?.idea || d.research?.text || "" : d.start === "picture" ? d.picture?.note ?? "" : scene?.title ?? "";
  // The step to carry on with: the furthest one that is open, as far as there is something to do there.
  const step = Math.min(reach(d, STEPS.length), 3) + 1;
  return { title: title.slice(0, 200), step, cover_url: d.previews.shots.find(s => s)?.url ?? (d.start === "own" ? own?.url : undefined) ?? (scene ? scenePicture(scene.id) : null) };
}
export const videoName = (v: Pick<VideoCard, "name" | "title">) => v.name || (v.title.length > 60 ? `${v.title.slice(0, 57).trimEnd()}...` : v.title) || "Untitled video";

/** A draft read from anywhere: the server, this browser, or a copy of either. Versions from before they had ids get one. */
export function openDraft(raw: unknown): VideoDraft {
  const d = parseDraft(JSON.stringify(raw ?? null));
  return d.versions.every(v => v.id) ? d : { ...d, versions: d.versions.map(v => (v.id ? v : { ...v, id: newId() })) };
}
/** The same video under a new id. Its versions get ids of their own, and work going on for the first one stays with that one. */
export const copyDraft = (d: VideoDraft): VideoDraft => ({ ...d, versions: d.versions.map(v => ({ ...v, id: newId() })), previews: { ...d.previews, job: null }, ownJob: null });
export const isEmpty = (d: VideoDraft) => !d.start && !d.own && !d.versions.length && !d.research && !d.picture && d.previews.shots.every(s => !s) && (Object.keys(EMPTY.choices) as (keyof VideoDraft["choices"])[]).every(k => JSON.stringify(d.choices[k]) === JSON.stringify(EMPTY.choices[k]));
