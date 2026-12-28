/**
 * What has been chosen for a video so far, and what each step needs before the
 * next one opens. No network and no React, so the rules can be tested.
 */
import type { AppliedResearch } from "../studio/batches";
import { DEFAULTS, SHAPES, VOICES, missing, parseChoices, whoName, type Choices, type Item } from "./choices.ts";

/** A ready-made scenario. `place` is what the prompt will say, and `color` the rebounder step 2 starts with. */
export interface Scene { id: string; title: string; hint: string; place: string; color: string }

export const SCENES: readonly Scene[] = [
  { id: "living", title: "Living room", hint: "A bright room, morning light", place: "a bright living room with morning light", color: "green" },
  { id: "office", title: "Work break", hint: "Home office, between meetings", place: "a tidy home office between meetings", color: "purple" },
  { id: "bedroom", title: "Calm morning", hint: "Quiet bedroom corner", place: "a quiet bedroom corner in pale morning light", color: "pink" },
  { id: "deck", title: "Outdoors", hint: "Backyard deck, evening light", place: "a backyard deck in golden evening light", color: "red" },
  { id: "cosy", title: "Cosy evening", hint: "Warm living room, soft colours", place: "a warm, cosy living room in the evening", color: "orange" },
  { id: "fresh", title: "Simple and clean", hint: "Light room, nothing extra", place: "a light, simple room with nothing extra", color: "blue" },
];
export const scenePicture = (id: string) => `/brand/scenarios/${id}.webp`;

export const OWN_MAX = 500;
export type Start = "scene" | "own" | "research" | "picture";
/** A picture to start from. Only its place, light and mood are used, as words: the rebounder always comes from its own photos. */
export interface StartPicture { thumb: string; note: string }

export interface VideoDraft {
  /** Which way of starting is in use. The others keep what was put in them, so changing back loses nothing. */
  start: Start | null;
  scene: string | null;
  own: string;
  research: AppliedResearch | null;
  picture: StartPicture | null;
  choices: Choices;
}
export const EMPTY: VideoDraft = { start: null, scene: null, own: "", research: null, picture: null, choices: DEFAULTS };

/** What the chosen scenario is called, or null while nothing usable is chosen. */
export function scenarioName(d: VideoDraft): string | null {
  switch (d.start) {
    case "scene": return SCENES.find(s => s.id === d.scene)?.title ?? null;
    case "own": return d.own.trim() ? "Your own idea" : null;
    case "research": return d.research?.text.trim() ? "An idea from competitor analysis" : null;
    case "picture": return d.picture?.note.trim() ? "Your picture" : null;
    default: return null;
  }
}

/** The furthest step that can be opened. Everything after the first needs a scenario, and everything after the second finished choices. */
export const reach = (d: VideoDraft, steps: number) => (!scenarioName(d) ? 0 : missing(d.choices) ? 1 : steps - 1);

/** The bungee colour: the one pressed, or the scenario's own. */
export const colorOf = (d: VideoDraft): string => d.choices.color ?? (d.start === "scene" ? SCENES.find(s => s.id === d.scene)?.color : undefined) ?? "green";

const label = (list: readonly Item[], id: string) => list.find(x => x.id === id)?.label ?? id;
/** The choices in one line, for the bar at the bottom. */
export function summary(d: VideoDraft, people: readonly { id: string; name: string }[]): string {
  const c = d.choices;
  const line = [colorOf(d), whoName(c.who, people), `${c.length} seconds`, label(SHAPES, c.shape).split(",")[0], label(VOICES, c.voice).replace(",", "").toLowerCase()].join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** Typing an idea chooses it. Emptying the box lets go of it. */
export const typeOwn = (d: VideoDraft, text: string): VideoDraft => ({
  ...d, own: text.slice(0, OWN_MAX), start: text.trim() ? "own" : d.start === "own" ? null : d.start,
});

/** A saved draft, opened. Anything missing or of the wrong kind is left empty, so an old copy never breaks the page. */
export function parseDraft(raw: string | null): VideoDraft {
  try {
    const d = JSON.parse(raw ?? "null") as Partial<VideoDraft> | null;
    if (!d || typeof d !== "object") return EMPTY;
    const text = (v: unknown): v is string => typeof v === "string";
    return {
      start: ["scene", "own", "research", "picture"].includes(d.start as string) ? d.start! : null,
      scene: SCENES.some(s => s.id === d.scene) ? d.scene! : null,
      own: text(d.own) ? d.own.slice(0, OWN_MAX) : "",
      research: d.research && text(d.research.text) && text(d.research.run_id) && Array.isArray(d.research.parts) && Array.isArray(d.research.picked) ? d.research : null,
      picture: d.picture && text(d.picture.thumb) && text(d.picture.note) ? { thumb: d.picture.thumb, note: d.picture.note } : null,
      choices: parseChoices(d.choices),
    };
  } catch { return EMPTY; }
}
