/**
 * Step 4: the six previews. Five are pictures; the sixth, the end card, is drawn
 * by the page. No network and no React. Each picture remembers what it was made
 * from, so one that no longer fits the script or the choices is known.
 */
import { isFront } from "../../../components/rebounder/angle.ts";
import type { VideoDraft } from "./draft.ts";
import type { PromptInput } from "./prompt.ts";
import { versionOf } from "./prompt.ts";

export const MADE = 5;
export const NUMBERS = [1, 2, 3, 4, 5] as const;

export interface PreviewShot {
  url: string; score: number | null;
  /** Null when nobody could look at it. */ ok: boolean | null; note: string;
  /** What it was made from. See `shotKey`. */ made: string;
}
export interface Previews {
  /** Pictures 1 to 5, in order. */ shots: (PreviewShot | null)[];
  together: { ok: boolean | null; note: string };
  /** Pictures the person says something is wrong with. The end card is 6. */ marks: number[];
  /** The work going on at the server, and what each picture in it is made from. */ job: { id: string; keys: Record<string, string>; /** Those that had a picture before. */ over: number[] } | null;
  /** Made again in the last round, so the person sees what changed. */ fresh: number[];
}
export const NO_PREVIEWS: Previews = { shots: [null, null, null, null, null], together: { ok: null, note: "" }, marks: [], job: null, fresh: [] };

export type ShotState = "waiting" | "making" | "checking" | "again" | "ready" | "failed" | "stopped";
/** The server's answer. */
export interface Job {
  id: string; status: "running" | "done" | "stopped"; together: { ok: boolean | null; note: string };
  shots: { n: number; state: ShotState; url: string | null; score: number | null; ok: boolean | null; note: string }[];
}

/** Everything a picture shows. The words on screen, the voice and the music can change without a new picture. */
export function shotKey(d: VideoDraft, input: PromptInput, n: number): string {
  const { color, who, shape, size, light, mood, theme, view } = input.choices;
  // The picture of the person's own scenario is only a guide for the room, so making that one again does not undo these.
  const scenario = input.scenario.kind === "own" ? { kind: "own", text: input.scenario.text } : input.scenario;
  const v = versionOf(d);
  return JSON.stringify([scenario, color, who, shape, size, light, mood, theme, v?.look?.trim() ?? "", v?.beats[n - 1]?.shows.trim() ?? "", ...(view && !isFront(view) ? [view.turn, view.tilt] : [])]);
}
export const outOfDate = (d: VideoDraft, input: PromptInput): number[] => NUMBERS.filter(n => { const s = d.previews.shots[n - 1]; return !!s && s.made !== shotKey(d, input, n); });
export const notMade = (d: VideoDraft): number[] => NUMBERS.filter(n => !d.previews.shots[n - 1]);
export const allMade = (d: VideoDraft): boolean => !notMade(d).length && !d.previews.job;

export const startJob = (d: VideoDraft, id: string, input: PromptInput, only: readonly number[]): VideoDraft =>
  ({ ...d, previews: { ...d.previews, fresh: [], job: { id, keys: Object.fromEntries(only.map(n => [n, shotKey(d, input, n)])), over: only.filter(n => d.previews.shots[n - 1]) } } });

/** Take in what the server has so far. A new picture takes the old one's place, and the mark on it goes. */
export function takeJob(d: VideoDraft, job: Job): VideoDraft {
  const p = d.previews;
  if (p.job?.id !== job.id) return d;
  const keys = p.job.keys, shots = p.shots.slice(), fresh = new Set<number>();
  for (const s of job.shots) {
    const old = shots[s.n - 1];
    if (!s.url || (s.state !== "ready" && s.state !== "checking")) continue;
    const made = keys[s.n] ?? old?.made;
    if (made === undefined) continue;
    if (old?.url !== s.url) fresh.add(s.n);
    shots[s.n - 1] = { url: s.url, score: keys[s.n] ? s.score : old?.score ?? null, ok: s.ok, note: s.note, made };
  }
  const over = job.status !== "running" && job.shots.every(s => ["ready", "failed", "stopped"].includes(s.state));
  return { ...d, previews: { shots, together: over ? job.together : p.together, marks: p.marks.filter(n => !fresh.has(n)), job: over ? null : p.job,
    fresh: NUMBERS.filter(n => p.fresh.includes(n) || (fresh.has(n) && p.job!.over.includes(n))) } };
}
export const toggleMark = (d: VideoDraft, n: number): VideoDraft =>
  ({ ...d, previews: { ...d.previews, marks: d.previews.marks.includes(n) ? d.previews.marks.filter(x => x !== n) : [...d.previews.marks, n].sort((a, b) => a - b) } });

/** What step 4 still needs, or null. */
export function previewsMissing(d: VideoDraft, input: PromptInput | null): string | null {
  if (d.previews.job) return "Making your previews";
  const none = notMade(d);
  if (none.length === MADE) return "Make the previews to continue";
  if (none.length) return `${none.length === 1 ? "One picture is" : `${none.length} pictures are`} missing`;
  const old = input ? outOfDate(d, input) : [];
  return old.length ? `${old.length === 1 ? "One picture no longer matches" : `${old.length} pictures no longer match`}` : null;
}

const text = (v: unknown): v is string => typeof v === "string";
const answer = (v: unknown) => (typeof v === "boolean" ? v : null);
const numbers = (v: unknown, most: number): number[] => (Array.isArray(v) ? v : []).filter(n => Number.isInteger(n) && n >= 1 && n <= most);
export function parsePreviews(raw: unknown): Previews {
  const p = raw as Partial<Previews> | null;
  if (!p || typeof p !== "object" || !Array.isArray(p.shots)) return NO_PREVIEWS;
  const job = p.job && text(p.job.id) && p.job.keys && typeof p.job.keys === "object" ? { id: p.job.id, keys: Object.fromEntries(Object.entries(p.job.keys).filter(([, v]) => text(v))), over: numbers(p.job.over, MADE) } : null;
  return {
    shots: NUMBERS.map(n => { const s = p.shots![n - 1]; return s && text(s.url) && text(s.made) ? { url: s.url, made: s.made, score: typeof s.score === "number" ? s.score : null, ok: answer(s.ok), note: text(s.note) ? s.note : "" } : null; }),
    together: { ok: answer(p.together?.ok), note: text(p.together?.note) ? p.together.note : "" },
    marks: numbers(p.marks, MADE + 1), job, fresh: numbers(p.fresh, MADE),
  };
}
