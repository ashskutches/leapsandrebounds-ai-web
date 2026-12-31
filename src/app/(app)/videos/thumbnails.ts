/** Step 7, which is optional: a thumbnail for the finished video. The server draws it; here is what can be asked for. No network and no React. */
import { clipsOf, endOf, inFile, isOn, wordsOf, type Media, type Project, type Words } from "../../../components/video-editor/project.ts";

export type ThumbType = "frame" | "headline" | "product" | "scene" | "cover";
export type Shape = "video" | "tall" | "wide" | "square" | "portrait";
export interface Headline { text: string; look: "plain" | "bold" | "box" | "poster"; x: number; y: number; size: number; color: string }
export interface Thumbnail {
  id: string; /** The first version of the same one. */ root: string; parent: string | null; version: number; type: ThumbType; status: "waiting" | "running" | "done" | "failed";
  /** The check of a changed picture. Null when there was none. */ ok: boolean | null; note: string; /** What was asked for to get here. */ request: string; /** The picture itself was changed. */ ai: boolean;
  at: number; headline: Headline | null; captions: boolean; url: string | null; /** Made from the edit as it is now. */ current: boolean; by: string | null; made_at: string;
  shape: Shape; w: number; h: number;
}
export interface ThumbPage { /** The video's own first words. */ hook: string; color: string; /** A product card suits this video. */ card: boolean; thumbnails: Thumbnail[] }

export const TYPES: { id: ThumbType; label: string; says: string; /** Only older ones have it. */ old?: true }[] = [
  { id: "cover", label: "Eye-catching cover", says: "AI makes 3 bold, realistic pictures from big ideas, each with its own headline. A few minutes." },
  { id: "frame", label: "Video frame", says: "One moment of your video, as it is." },
  { id: "headline", label: "Frame with headline", says: "A moment with a few large words on it." },
  { id: "product", label: "Product card", says: "The real product photo with your words." },
  { id: "scene", label: "Improved scene", says: "", old: true },
];
/** The same ids and words as the API (thumbnail/settings.ts). */
export const READY: { id: string; label: string; for: "words" | "cover" | "look" | "picture" | "card" }[] = [
  { id: "bolder", label: "Bolder colors and light", for: "picture" }, { id: "energy", label: "More energy", for: "picture" },
  { id: "clean", label: "Cleaner background", for: "picture" }, { id: "soft_light", label: "Softer light", for: "picture" }, { id: "blur", label: "Blur the background", for: "picture" }, { id: "declutter", label: "Remove distractions", for: "picture" },
  { id: "brighter", label: "Brighter", for: "look" }, { id: "contrast", label: "More contrast", for: "look" }, { id: "closer", label: "Closer", for: "look" },
  { id: "clear", label: "Move text off the face", for: "words" }, { id: "bigger", label: "Bigger headline", for: "words" }, { id: "higher", label: "Move headline up", for: "words" }, { id: "lower", label: "Move headline down", for: "words" }, { id: "color", label: "Another headline color", for: "words" }, { id: "font", label: "Another headline style", for: "cover" },
  { id: "tint", label: "Another background color", for: "card" },
];
export const SHAPES: { id: Shape; label: string }[] = [{ id: "video", label: "Same as video" }, { id: "wide", label: "YouTube 16:9" }, { id: "tall", label: "Reel, Shorts 9:16" }, { id: "square", label: "Square 1:1" }, { id: "portrait", label: "Instagram post 4:5" }];
const RATIO: Record<Exclude<Shape, "video">, number> = { wide: 16 / 9, tall: 9 / 16, square: 1, portrait: 4 / 5 }, near = (a: number, b: number) => Math.abs(a - b) < 0.02;
const videoRatio = (p: Pick<Project, "format" | "crop">) => { const [w, h] = p.format.split(":").map(Number) as [number, number]; return (w / h) * (p.crop ? p.crop.w / p.crop.h : 1); };
export const ratioOf = (shape: Shape, p: Pick<Project, "format" | "crop">) => (shape === "video" ? videoRatio(p) : RATIO[shape]);
/** The sizes there are to choose from. One that is the video's own is not offered twice. */
export const shapesFor = (p: Pick<Project, "format" | "crop">) => SHAPES.filter(s => s.id === "video" || !near(RATIO[s.id], videoRatio(p)));
/** What this thumbnail can be made into. */
export const otherSizes = (p: Pick<Project, "format" | "crop">, t: Pick<Thumbnail, "w" | "h">) => shapesFor(p).filter(s => !near(ratioOf(s.id, p), t.w / t.h));
export const COVER_WORDS_MAX = 40, HEADLINE_MAX = 80, REQUEST_MAX = 300;
/** What can be pressed for this one. A card is drawn anew each time, so only its color can change. */
export const readyFor = (t: Pick<Thumbnail, "type" | "headline">) => READY.filter(r => (t.type === "product" ? r.for === "card" : r.for === "words" ? !!t.headline : r.for === "cover" ? t.headline?.look === "poster" : r.for !== "card"));
export const pending = (t: Pick<Thumbnail, "status">) => t.status === "waiting" || t.status === "running";
export const versionsOf = (all: Thumbnail[], t: Thumbnail) => all.filter(x => x.root === t.root).sort((a, b) => a.version - b.version);
/** The newest version of each, newest first. */
export const newestOf = (all: Thumbnail[]) => all.filter(t => !all.some(o => o.root === t.root && o.version > t.version)).sort((a, b) => Date.parse(b.made_at) - Date.parse(a.made_at));

const sizeFor = (text: string) => (text.length <= 18 ? 0.12 : text.length <= 36 ? 0.095 : 0.075);
/** A headline in the style of the video's captions, high enough to stay off them. */
export function headlineFor(text: string, project: Project): Headline {
  const like = wordsOf(project)[0];
  return { text, look: like?.look === "box" ? "box" : "bold", x: 0.5, y: 0.24, size: sizeFor(text), color: like?.color ?? "#ffffff" };
}
/** Other words. The size follows, unless somebody chose one. */
export const reworded = (h: Headline, text: string): Headline => ({ ...h, text, size: h.size === sizeFor(h.text) ? sizeFor(text) : h.size });

export const HEADLINE = "thumbnail-headline";
/** The edit as the thumbnail would show it: with or without its captions, and with the headline on top. */
export function preview(p: Project, captions: boolean, headline: Headline | null): Project {
  const end = Math.max(0, ...clipsOf(p).map(endOf)), words: Words[] = [...(captions ? wordsOf(p) : []), ...(headline?.text.trim() ? [{ ...headline, look: headline.look === "poster" ? "bold" as const : headline.look, id: HEADLINE, start: 0, end: end + 1 }] : [])];
  return { ...p, tracks: [...p.tracks.filter(t => t.kind === "video"), { id: "words", kind: "text", items: words }] };
}
export const captionsAt = (p: Project, at: number) => wordsOf(p).some(w => isOn(w, at) && w.text.trim());

export interface Moment { at: number; source: string; /** Seconds into that file. */ second: number }
/** Moments spread over what was filmed. A still end card is only offered when there is nothing else. */
export function moments(p: Project, media: readonly Media[], count = 6): Moment[] {
  const kind = new Map(media.map(m => [m.id, m.kind])), all = clipsOf(p), filmed = all.filter(c => kind.get(c.source) === "video"), clips = filmed.length ? filmed : all;
  const total = clips.reduce((n, c) => n + endOf(c) - c.start, 0);
  if (!total) return [];
  return Array.from({ length: count }, (_, i) => {
    let left = total * (i + 0.5) / count;
    const clip = clips.find(c => { const long = endOf(c) - c.start; if (left < long) return true; left -= long; return false; }) ?? clips.at(-1)!;
    const at = Math.round((clip.start + left) * 30) / 30;
    return { at, source: clip.source, second: inFile(clip, at) };
  });
}
