/**
 * Step 4, under the previews: yes at a price, or no with three quick answers. No network and no React.
 * The API holds the prices and the approval; the page only shows them.
 */
import type { VideoDraft } from "./draft.ts";
import { allMade } from "./previews.ts";

/** The same ids as the API (utils/video-studio/schema.ts). */
export const WRONG = [{ id: "person", label: "The person" }, { id: "place", label: "The place" }, { id: "light", label: "The light or mood" }, { id: "angle", label: "The camera angle" }, { id: "product", label: "The rebounder" }, { id: "story", label: "The story" }] as const;
export const INSTEAD = [{ id: "brighter", label: "Brighter" }, { id: "warmer", label: "Warmer" }, { id: "energy", label: "More energy" }, { id: "calmer", label: "Calmer" }, { id: "closer", label: "Closer to the rebounder" }, { id: "room", label: "More of the room" }, { id: "other", label: "A different person" }] as const;
export const NOTE_MAX = 300;

export interface Answers { wrong: string[]; instead: string[]; note: string; /** Pictures 1 to 5. None is all of them. */ images: number[] }
export interface Direction { title: string; what: string }

export interface Quote {
  model: string; label: string; hint: string; length: number; shots: number; seconds: number; stills: number;
  lines: { label: string; usd: number }[]; estimate_usd: number; max_usd: number; refused: string | null;
}
export interface Approval {
  id: string; model: string; shots: number; seconds: number; estimate_usd: number; max_usd: number; approved_by: string | null; created_at: string;
  /** False once anything it covers was changed. The database decides. */ holds: boolean;
  /** Making it was begun. Missing from an API from before step 6. */ started?: boolean;
  /** The video is finished, so it can be edited. */ made?: boolean;
}
/** The one that is shown first: the usual one, or where that is over the limit, one that can be approved. */
export const firstQuote = (models: Quote[], usual: string): Quote | undefined => { const own = models.find(m => m.model === usual); return own && !own.refused ? own : models.find(m => !m.refused) ?? own ?? models[0]; };
export const money = (usd: number) => `$${usd.toFixed(2)}`;

/** The rejections in a row that led to the version in use, oldest first. A version written some other way starts again from none. */
export function rejections(d: VideoDraft): Answers[] {
  const out: Answers[] = [];
  for (let i = d.versionAt; i >= 0; i--) {
    const v = d.versions[i]!;
    if (v.answers) out.unshift(v.answers);
    else if (v.by === "claude") break;
  }
  return out;
}

const names = (list: readonly { id: string; label: string }[], ids: string[]) => list.filter(x => ids.includes(x.id)).map(x => x.label.toLowerCase()).join(", ");
/** The answers in one line, for the picture maker. A new person is in their own photo, so that is not said again. */
export const inWords = (a: Answers): string => [
  a.wrong.length ? `Not right: ${names(WRONG, a.wrong)}.` : "", a.instead.some(x => x !== "other") ? `Wanted instead: ${names(INSTEAD, a.instead.filter(x => x !== "other"))}.` : "", a.note.trim(),
].filter(Boolean).join(" ").slice(0, 500);

/** The furthest step, where `decision` is the step with the approval: making the video opens with an approval that still holds, and stays open once it was begun. The editor needs the finished video. */
export const reachDecided = (d: VideoDraft, open: number, decision: number, approval: Approval | null) => (open < decision ? open : !allMade(d) ? decision : approval?.made ? decision + 2 : approval?.holds || approval?.started ? decision + 1 : decision);

const words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export function parseAnswers(raw: unknown): Answers | null {
  const a = raw as Partial<Answers> | null;
  return a && typeof a === "object" ? { wrong: words(a.wrong), instead: words(a.instead), note: typeof a.note === "string" ? a.note : "", images: (Array.isArray(a.images) ? a.images : []).filter(n => Number.isInteger(n) && n >= 1 && n <= 5) } : null;
}
