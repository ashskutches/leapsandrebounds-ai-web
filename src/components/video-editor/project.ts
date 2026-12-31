/**
 * The video being edited, as one plain document, and every change that can be made to it.
 *
 * No React, no network and no page: the preview, the timeline and whatever makes the final
 * file all read this, so they cannot disagree about what the video is. Each change returns
 * a new document and leaves the old one alone, which is what makes undo safe.
 *
 * The clips of the video track always follow each other with no gap. Everything else sits
 * at its own time, and two things on one track never overlap.
 */

export const FORMATS = ["9:16", "2:3", "3:4", "4:5", "1:1", "4:3", "3:2", "16:9", "21:9"] as const;
export type Format = (typeof FORMATS)[number];
/** The part of the whole frame that is kept, of any shape: its left top corner and its size, as parts of the frame. */
export interface Crop { x: number; y: number; w: number; h: number }
export type MediaKind = "video" | "image" | "audio";
/** A file the project can use. The project keeps only its id, so an address that expires can be replaced. */
export interface Media { id: string; kind: MediaKind; name: string; url: string; /** Not needed for an image. Read from the file when it is missing. */ seconds?: number }

/** `in` and `out` are seconds of the file; `start` is seconds of the video. */
export interface Clip { id: string; source: string; start: number; in: number; out: number; speed: number; volume: number; fadeIn: number; fadeOut: number; fit: "cover" | "contain";
  /** Which part of the picture is shown, and how near. The middle, as it is, when left out. */ zoom?: number; x?: number; y?: number; /** A slow move over an image, as a camera would make it. */ move?: Motion }
export type Motion = "still" | "push_in" | "follow";
export interface Sound { id: string; source: string; start: number; in: number; out: number; volume: number; fadeIn: number; fadeOut: number; /** Quieter while a voice speaks. */ duck: boolean }
/** `x` and `y` are the middle of the words, and `size` the letter height, as parts of the frame that is seen, after the crop (its shorter side for `size`). */
export interface Words { id: string; start: number; end: number; text: string; look: Look; x: number; y: number; size: number; color: string;
  /** With `word`: when each word lights up, in seconds after `start`, so it follows the voice. Spread evenly when left out. */ times?: number[] }
/** With `word` each word lights up when its turn comes. */
export type Look = "plain" | "bold" | "box" | "word";
export type Item = Clip | Sound | Words;

export type Track =
  | { id: string; kind: "video"; items: Clip[] }
  | { id: string; kind: "text"; items: Words[] }
  | { id: string; kind: "voice" | "music"; items: Sound[] };
export interface Project { version: 2; format: Format; /** All of the frame when left out. */ crop?: Crop; fps: 30; tracks: Track[] }

export const FPS = 30;
/** The shortest a thing can be, so it can still be seen and picked up. */
export const SHORTEST = 0.2;
export const IMAGE_SECONDS = 3;
const TEXT_SECONDS = 3, LONGEST_IMAGE = 60, DUCKED = 0.3;
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
export const TEXT_COLORS = [{ value: "#ffffff", name: "White" }, { value: "#2e2e2f", name: "Charcoal" }, { value: "#e88d1f", name: "Orange" }];
export const PRESETS: { name: string; words: Pick<Words, "text" | "look" | "y" | "size"> }[] = [
  { name: "Title", words: { text: "Your title", look: "bold", y: 0.3, size: 0.11 } },
  { name: "Caption", words: { text: "Your caption", look: "plain", y: 0.68, size: 0.06 } },
  { name: "Label", words: { text: "Your label", look: "box", y: 0.85, size: 0.05 } },
];

/** One text of it, by its id. */
export const wordsIn = (p: Project, id: string): Words | undefined => wordsOf(p).find(w => w.id === id);

/** The words now begin `by` seconds later, and each still lights up at the same time of the video. */
const later = (x: Words, by: number): Words => (x.times ? { ...x, times: x.times.map(t => Math.max(0, t - by)) } : x);

export const newId = () => crypto.randomUUID().slice(0, 8);
/** To a whole frame, so cuts land where a frame does. */
export const frame = (s: number) => Math.round(s * FPS) / FPS;
const EPS = 1 / FPS / 2;
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export const isWords = (x: Item): x is Words => "text" in x;
export const isClip = (x: Item): x is Clip => "speed" in x;
export const lengthOf = (x: Item) => (isWords(x) ? x.end - x.start : frame((x.out - x.in) / (isClip(x) ? x.speed : 1)));
export const endOf = (x: Item) => x.start + lengthOf(x);
export const clipsOf = (p: Project) => p.tracks.flatMap(t => (t.kind === "video" ? t.items : []));
export const wordsOf = (p: Project) => p.tracks.flatMap(t => (t.kind === "text" ? t.items : []));
export const soundsOf = (p: Project) => p.tracks.flatMap(t => (t.kind === "voice" || t.kind === "music" ? t.items : []));

export function find(p: Project, id: string | null): { track: Track; item: Item } | null {
  for (const track of p.tracks) { const item = (track.items as Item[]).find(x => x.id === id); if (item) return { track, item }; }
  return null;
}
/** The video is as long as its clips. Before there are any, as long as what there is. */
export function totalOf(p: Project): number {
  const clips = clipsOf(p);
  return clips.length ? endOf(clips.at(-1)!) : Math.max(0, ...p.tracks.flatMap(t => (t.items as Item[]).map(endOf)));
}

// ── Keeping it in order ──────────────────────────────────────────────────────

/** Clips one after the other, the rest by time, and no empty extra track. */
function tidy(p: Project): Project {
  const seen = new Set<string>();
  return { ...p, tracks: p.tracks.filter(t => { const first = !seen.has(t.kind); seen.add(t.kind); return first || t.items.length > 0; }).map(t => {
    if (t.kind !== "video") return { ...t, items: [...(t.items as Item[])].sort((a, b) => a.start - b.start) } as Track;
    let at = 0;
    return { ...t, items: t.items.map(c => { const start = frame(at); at = start + lengthOf(c); return c.start === start ? c : { ...c, start }; }) };
  }) };
}
const withItems = (p: Project, trackId: string, items: Item[]): Project => tidy({ ...p, tracks: p.tracks.map(t => (t.id === trackId ? { ...t, items } as Track : t)) });
const swap = (p: Project, id: string, make: (x: Item) => Item[]): Project => {
  const at = find(p, id);
  return at ? withItems(p, at.track.id, (at.track.items as Item[]).flatMap(x => (x.id === id ? make(x) : [x]))) : p;
};
const isFree = (items: Item[], start: number, length: number) => start >= -EPS && items.every(x => start + length <= x.start + EPS || start >= endOf(x) - EPS);
/** The free place nearest to `start`. There always is one, after the last item. */
export function place(items: Item[], start: number, length: number): number {
  const spots = [Math.max(0, start), ...items.flatMap(x => [endOf(x), x.start - length])].filter(s => isFree(items, s, length));
  return Math.max(0, frame(spots.reduce((best, s) => (Math.abs(s - start) < Math.abs(best - start) ? s : best))));
}

// ── Starting and adding ──────────────────────────────────────────────────────

const clipOf = (m: Media, id = newId()): Clip => ({ id, source: m.id, start: 0, in: 0, out: m.kind === "image" ? IMAGE_SECONDS : m.seconds ?? 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, fit: "cover" });

/** A project to start from. The videos and images given are put one after the other; their `seconds` must be known. */
export function newProject(format: Format = "9:16", media: Media[] = []): Project {
  return tidy({ version: 2, format, fps: FPS, tracks: [
    { id: "video", kind: "video", items: media.filter(m => m.kind === "image" || (m.kind === "video" && (m.seconds ?? 0) >= SHORTEST)).map(m => clipOf(m)) },
    { id: "text", kind: "text", items: [] }, { id: "voice", kind: "voice", items: [] }, { id: "music", kind: "music", items: [] },
  ] });
}
/** Put in at the cut nearest to `at`. */
export function addClip(p: Project, m: Media, at: number, id?: string): Project {
  const track = p.tracks.find(t => t.kind === "video");
  if (!track || track.kind !== "video") return p;
  const cuts = [0, ...track.items.map(endOf)], index = cuts.reduce((best, c, i) => (Math.abs(c - at) <= Math.abs(cuts[best]! - at) ? i : best), 0);
  return withItems(p, track.id, track.items.toSpliced(index, 0, clipOf(m, id)));
}
/** On a text track with room at that time, or on a new one. */
export function addWords(p: Project, words: Partial<Words>, at: number, id = newId()): Project {
  const total = totalOf(p), length = total ? Math.min(TEXT_SECONDS, Math.max(SHORTEST, total)) : TEXT_SECONDS, start = frame(total ? clamp(at, 0, total - length) : at);
  const item: Words = { text: "Your text", look: "plain", x: 0.5, y: 0.5, size: 0.06, color: TEXT_COLORS[0]!.value, ...words, id, start, end: start + length };
  const room = p.tracks.find(t => t.kind === "text" && isFree(t.items, start, length));
  if (room) return withItems(p, room.id, [...room.items, item]);
  const last = p.tracks.findLastIndex(t => t.kind === "text");
  return tidy({ ...p, tracks: p.tracks.toSpliced(last + 1, 0, { id: `text-${id}`, kind: "text", items: [item] }) });
}
/** Sound is cut to the end of the video, so a three minute song does not hang over a short ad. */
export function addSound(p: Project, m: Media, kind: "voice" | "music", at: number, id = newId()): Project {
  const track = p.tracks.find(t => t.kind === kind);
  if (!track) return p;
  const start = place(track.items, at, SHORTEST), next = Math.min(...(track.items as Item[]).filter(x => x.start >= start).map(x => x.start), Infinity), total = totalOf(p);
  const room = Math.min(next, total > start + SHORTEST ? total : Infinity) - start;
  const item: Sound = { id, source: m.id, start, in: 0, out: Math.min(m.seconds ?? 0, room), volume: kind === "music" ? 0.5 : 1, fadeIn: 0, fadeOut: 0, duck: kind === "music" };
  return withItems(p, track.id, [...track.items, item]);
}

// ── Changing ─────────────────────────────────────────────────────────────────

/** Settings of one item. Times are changed with `move` and `trim`, which keep them possible. */
export const update = (p: Project, id: string, patch: Partial<Omit<Clip, "id" | "start" | "in" | "out"> & Omit<Sound, "id" | "start" | "in" | "out"> & Omit<Words, "id" | "start" | "end">>): Project => swap(p, id, x => [{ ...x, ...patch } as Item]);
/** Another file in the place of a clip. It keeps its time as far as the new file is long enough. */
export function replace(p: Project, id: string, m: Media): Project {
  return swap(p, id, x => {
    if (!isClip(x)) return [x];
    const seconds = m.kind === "image" ? LONGEST_IMAGE : m.seconds ?? 0, long = Math.min(seconds, x.out - x.in);
    return long < SHORTEST ? [x] : [{ ...x, source: m.id, in: 0, out: long, zoom: 1, x: 0.5, y: 0.5, move: undefined }];
  });
}
export const remove = (p: Project, id: string): Project => swap(p, id, () => []);

/** To a new time. A clip changes places with its neighbors instead, by where its middle is. */
export function move(p: Project, id: string, start: number): Project {
  const at = find(p, id);
  if (!at) return p;
  const others = (at.track.items as Item[]).filter(x => x.id !== id), length = lengthOf(at.item);
  if (at.track.kind === "video") {
    // Measured with the clip taken out, so the answer does not change as the others make room.
    let edge = 0, index = 0;
    for (const x of others) { if (start <= edge + lengthOf(x) / 2) break; edge += lengthOf(x); index++; }
    return withItems(p, at.track.id, others.toSpliced(index, 0, at.item));
  }
  const to = place(others, start, length);
  return swap(p, id, x => [isWords(x) ? { ...x, start: to, end: to + length } : { ...x, start: to }]);
}
/** One place earlier or later on the video track. */
export function shift(p: Project, id: string, by: -1 | 1): Project {
  const at = find(p, id);
  if (at?.track.kind !== "video") return p;
  const from = at.track.items.findIndex(x => x.id === id), to = from + by;
  return to < 0 || to >= at.track.items.length ? p : withItems(p, at.track.id, at.track.items.toSpliced(from, 1).toSpliced(to, 0, at.item as Clip));
}
/** Moves one edge by `by` seconds of the video, as far as the file (`seconds` long) and the neighbors allow. */
export function trim(p: Project, id: string, edge: "start" | "end", by: number, seconds = LONGEST_IMAGE): Project {
  const at = find(p, id);
  if (!at) return p;
  const x = at.item, free = at.track.kind !== "video", others = (at.track.items as Item[]).filter(o => o.id !== id);
  const before = free ? Math.max(0, ...others.filter(o => o.start < x.start).map(endOf)) : -Infinity;
  const after = free ? Math.min(Infinity, ...others.filter(o => o.start > x.start).map(o => o.start)) : Infinity;
  const length = lengthOf(x), speed = isClip(x) ? x.speed : 1;
  if (edge === "start") {
    const room = isWords(x) ? before - x.start : Math.max(before - x.start, -x.in / speed), d = clamp(frame(by), room, length - SHORTEST);
    return swap(p, id, o => [isWords(o) ? { ...later(o, d), start: o.start + d } : { ...o, start: o.start + d, in: Math.max(0, o.in + d * speed) }]);
  }
  const room = isWords(x) ? after - endOf(x) : Math.min(after - endOf(x), (seconds - x.out) / speed), d = clamp(frame(by), SHORTEST - length, Math.max(0, room));
  return swap(p, id, o => [isWords(o) ? { ...o, end: o.end + d } : { ...o, out: Math.min(seconds, o.out + d * speed) }]);
}
/** In two at a time of the video. The same document comes back when either half would be too short. */
export function split(p: Project, id: string, at: number, rightId = newId()): Project {
  const x = find(p, id)?.item, cut = frame(at);
  if (!x || cut - x.start < SHORTEST - EPS || endOf(x) - cut < SHORTEST - EPS) return p;
  return swap(p, id, o => {
    if (isWords(o)) return [{ ...o, end: cut }, { ...later(o, cut - o.start), id: rightId, start: cut }];
    const inside = o.in + (cut - o.start) * (isClip(o) ? o.speed : 1);
    return [{ ...o, out: inside, fadeOut: 0 }, { ...o, id: rightId, start: cut, in: inside, fadeIn: 0 }];
  });
}
/** What a cut at this time would cut: the chosen item if it is there, or the clip on screen. */
export function toSplit(p: Project, chosen: string | null, at: number): string | null {
  const can = (x: Item) => at - x.start >= SHORTEST - EPS && endOf(x) - at >= SHORTEST - EPS, item = find(p, chosen)?.item;
  if (item) return can(item) ? item.id : null;
  return clipsOf(p).find(can)?.id ?? null;
}
export function duplicate(p: Project, id: string, copyId = newId()): Project {
  const at = find(p, id);
  if (!at) return p;
  if (at.track.kind === "video") return swap(p, id, x => [x, { ...x, id: copyId }]);
  const length = lengthOf(at.item), start = place(at.track.items, endOf(at.item), length);
  return withItems(p, at.track.id, [...at.track.items, (isWords(at.item) ? { ...at.item, id: copyId, start, end: start + length } : { ...at.item, id: copyId, start })]);
}

// ── The shape of the video ───────────────────────────────────────────────────

/** A side of the crop is never less than this part of the frame, so it can still be picked up. */
export const LEAST_CROP = 0.2;
export const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };
/** Another shape is the whole of its frame again. */
export const setFormat = (p: Project, format: Format): Project => (p.format === format && !p.crop ? p : { ...p, format, crop: undefined });
/** All of the frame is no crop. */
export function setCrop(p: Project, c: Crop): Project {
  const all = c.w > 0.999 && c.h > 0.999;
  return all && !p.crop ? p : { ...p, crop: all ? undefined : c };
}
/** Which sides are pulled: "n", "se" and so on. Without any, the whole box is moved. */
export type Side = "" | "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";
/** The crop after a pull, each side on its own and none past the frame. */
export function pullCrop(c: Crop, side: Side, dx: number, dy: number): Crop {
  if (!side) return { ...c, x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h) };
  const right = c.x + c.w, bottom = c.y + c.h;
  const x = side.includes("w") ? clamp(c.x + dx, 0, right - LEAST_CROP) : c.x, y = side.includes("n") ? clamp(c.y + dy, 0, bottom - LEAST_CROP) : c.y;
  return { x, y, w: (side.includes("e") ? clamp(right + dx, c.x + LEAST_CROP, 1) : right) - x, h: (side.includes("s") ? clamp(bottom + dy, c.y + LEAST_CROP, 1) : bottom) - y };
}
/** The sides of the frame against each other, of the whole or of what is kept. */
export function frameOf(p: Pick<Project, "format" | "crop">, whole = false): { w: number; h: number } {
  const [w, h] = p.format.split(":").map(Number) as [number, number], c = (!whole && p.crop) || WHOLE;
  return { w: w * c.w, h: h * c.h };
}

// ── What is seen and heard at a time ─────────────────────────────────────────

export const isOn = (x: Item, t: number) => t >= x.start - 1e-6 && t < endOf(x) - 1e-6;
/** The second of the file that plays at this time of the video. */
export const inFile = (x: Clip | Sound, t: number) => x.in + clamp(t - x.start, 0, lengthOf(x)) * (isClip(x) ? x.speed : 1);
/** From 0 to 1: how far it has faded in, or is not yet faded out. */
export const fadeAt = (x: Clip | Sound, t: number) => clamp(Math.min(x.fadeIn ? (t - x.start) / x.fadeIn : 1, x.fadeOut ? (endOf(x) - t) / x.fadeOut : 1), 0, 1);
/** How the picture of a clip is moved in its frame, from its crop and its slow move. Whatever makes the final file does the same. */
export function pictureStyle(c: Clip, t: number): { objectPosition: string; transform: string } | null {
  const zoom = c.zoom ?? 1, x = c.x ?? 0.5, y = c.y ?? 0.5, crop = c.fit === "cover" && (zoom !== 1 || x !== 0.5 || y !== 0.5);
  if (!crop && !c.move) return null;
  const done = clamp((t - c.start) / Math.max(EPS, lengthOf(c)), 0, 1), pc = (n: number) => `${Math.round(n * 1e4) / 100}%`;
  const slow = c.fit !== "cover" || !c.move ? "" : c.move === "push_in" ? `scale(${1 + 0.14 * done})` : c.move === "follow" ? `scale(1.1) translateX(${pc((done - 0.5) * 0.05 / 1.1)})` : `scale(${1 + 0.04 * done})`;
  return { objectPosition: crop ? `${pc(x)} ${pc(y)}` : "50% 50%", transform: [slow, crop && zoom !== 1 ? `translate(${pc((0.5 - x) * (zoom - 1))}, ${pc((0.5 - y) * (zoom - 1))}) scale(${zoom})` : ""].filter(Boolean).join(" ") || "none" };
}
/**
 * The lines words are broken into: about the same length, at most 88 percent of the frame wide. Whatever makes the
 * final file breaks them by the same rule, so the browser is not left to do it. `measure` says how wide a text is
 * with letters one high (in capitals for `bold`, which is shown in them), and the frame is given in the same units.
 */
export function linesOf(x: Pick<Words, "text" | "look" | "size">, frame: { w: number; h: number }, measure: (s: string) => number): string[][] {
  const px = x.size * Math.min(frame.w, frame.h), room = frame.w * 0.88 / px - (x.look === "box" ? 1.2 : 0);
  const cut = (word: string) => { const out: string[] = []; let now = ""; for (const c of word) { if (now && measure(now + c) > room) { out.push(now); now = c; } else now += c; } return [...out, now]; };
  const fill = (list: string[], most: number) => { const out: string[][] = [[]]; for (const w of list) { const row = out.at(-1)!; if (row.length && measure([...row, w].join(" ")) > most) out.push([w]); else row.push(w); } return out; };
  return x.text.split("\n").flatMap(p => {
    const list = p.split(/[ \t]+/).filter(Boolean).flatMap(cut);
    if (!list.length) return [[]];
    const count = fill(list, room).length;
    let low = 0, high = room;
    for (let i = 0; i < 12; i++) { const mid = (low + high) / 2; if (fill(list, mid).length <= count) high = mid; else low = mid; }
    return fill(list, high);
  });
}
/**
 * How many words have had their turn. With `times` they follow the voice. Without, or when those do not fit the words
 * and their length any more, they are spread evenly and the last one comes well before the end. The final file does the same.
 */
export const wordsSaid = (x: Words, t: number) => {
  const n = x.text.split(/\s+/).filter(Boolean).length, times = x.times;
  if (n && times?.length === n && times[n - 1]! < lengthOf(x)) return Math.max(1, times.filter(s => s <= t - x.start + 1e-6).length);
  return Math.min(n, Math.floor(clamp((t - x.start) / (x.end - x.start), 0, 1) * 1.25 * n) + 1);
};
export function volumeAt(p: Project, x: Clip | Sound, t: number): number {
  const quiet = !isClip(x) && x.duck && p.tracks.some(k => k.kind === "voice" && k.items.some(v => isOn(v, t)));
  return clamp(x.volume * fadeAt(x, t) * (quiet ? DUCKED : 1), 0, 1);
}

// ── Reading it ───────────────────────────────────────────────────────────────

/** Moves an edge to a nearby point worth stopping at. */
export function snap(edges: number[], points: number[], within: number): number {
  let best = 0, gap = within;
  for (const e of edges) for (const s of points) if (Math.abs(s - e) < gap) { gap = Math.abs(s - e); best = s - e; }
  return best;
}
export function clock(s: number): string {
  const tenths = Math.round(Math.max(0, s) * 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}
