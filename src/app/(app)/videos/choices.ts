/**
 * Step 2: every choice about the video, with the lists behind them. Each has a
 * default, so the step can be passed without touching it. No network and no React.
 */
import { FRONT, isFront, viewOf, type View } from "../../../components/rebounder/angle.ts";

export interface Item { id: string; label: string }

export const LENGTHS = [6, 10, 15, 20, 30, 45] as const;
export const SHAPES: readonly Item[] = [{ id: "9:16", label: "Reels and TikTok, 9:16" }, { id: "1:1", label: "Feed post, 1:1" }, { id: "16:9", label: "YouTube and web, 16:9" }];
export const VOICES: readonly Item[] = [
  { id: "warm_female", label: "Warm, female" }, { id: "calm_female", label: "Calm, female" }, { id: "friendly_male", label: "Friendly, male" },
  { id: "own", label: "My own recording" }, { id: "none", label: "No voice" },
];
export const SIZES: readonly Item[] = [{ id: "40", label: "40 inch" }, { id: "48", label: "48 inch" }];
/** The ids are the ones Image Studio uses for the same things. */
export const ACTIONS: readonly Item[] = [{ id: "bouncing", label: "Bounce" }, { id: "stretching", label: "Stretch" }, { id: "standing", label: "Stand beside it" }];
export const CAMERAS: readonly Item[] = [{ id: "still", label: "Still" }, { id: "push_in", label: "Slow push in" }, { id: "follow", label: "Follow the movement" }];
/** What the server can make now, and a free sample of each voice. */
export interface VoiceList { voice: boolean; music: boolean; /** The video speaks the script itself. Missing from an API from before it could. */ in_video?: boolean; voices: { choice: string; name: string; sample: string | null }[] }
export const VOICE_LIST = "/admin/studio/videos/voices";
export const MUSIC: readonly Item[] = [{ id: "soft", label: "Soft and light" }, { id: "calm", label: "Calm" }, { id: "upbeat", label: "Upbeat" }, { id: "none", label: "No music" }];
export const CAPTIONS: readonly Item[] = [{ id: "clean", label: "Clean" }, { id: "bold", label: "Bold" }, { id: "word", label: "Word by word" }];

export const ANIMAL_MAX = 80, OFFER_MAX = 80, CTA_MAX = 30, SCRIPT_MAX = 1500;

/** Who is in the video. `saved` with no id is the team's first saved person, or anyone while there is none. */
export type Who = { kind: "saved"; id: string; name: string } | { kind: "anyone" | "dog" | "cat" | "none" } | { kind: "animal"; text: string };

export interface Choices {
  /** Null follows the scenario. A colour the person pressed stays when the scenario changes. */
  color: string | null;
  who: Who; length: number; shape: string; voice: string;
  /** "person": who is in the video says the script to the camera. Left out for a voice-over, as on videos from before it could be chosen. */ speaker?: "person";
  // More options. An empty light, mood or theme is the scenario's own.
  size: string; action: string; light: string; mood: string; theme: string; camera: string; music: string; captions: string;
  goal: string; offer: string; cta: string;
  /** The person's own script from step 1. Left out while there is none: an approval holds only for exactly the choices it was given for, and older videos have no such field. */ script?: string;
  /** How the rebounder was turned in 3D, and whether that angle is kept. */ view: View;
}
/** What the API is told. Seen from the front and kept is what it does by itself, and older videos say nothing. */
export const sentView = (v: View): View | undefined => (isFront(v) && v.lock ? undefined : v);
export const DEFAULTS: Choices = {
  color: null, who: { kind: "saved", id: "", name: "" }, length: 15, shape: "9:16", voice: "warm_female",
  size: "40", action: "bouncing", light: "", mood: "", theme: "", camera: "push_in", music: "soft", captions: "clean",
  goal: "lifestyle", offer: "", cta: "", view: FRONT,
};

/** The saved person to use: the chosen one, or the team's first when nobody was chosen or the chosen one is gone. The list is newest first. */
export function savedPerson<P extends { id: string }>(who: Who, people: readonly P[]): P | null {
  return who.kind === "saved" ? people.find(p => p.id === who.id) ?? people.at(-1) ?? null : null;
}
/** The same for the same person or animal, whichever way it came to be chosen. */
export function whoKey(who: Who, people: readonly { id: string }[]): string {
  const person = savedPerson(who, people);
  return person ? `saved:${person.id}` : who.kind === "animal" ? `animal:${who.text.trim().toLowerCase()}` : who.kind === "saved" ? "anyone" : who.kind;
}
/** A voice that is made for the video, and not a recording or silence. */
export const isMadeVoice = (voice: string) => voice !== "own" && voice !== "none";
export const SPEAKERS = [{ id: "narrator", label: "Voice-over" }, { id: "person", label: "The person in the video" }] as const;
export function chooseSpeaker(c: Choices, to: (typeof SPEAKERS)[number]["id"]): Choices { const next = { ...c }; if (to === "person") next.speaker = "person"; else delete next.speaker; return next; }
export const isPerson = (who: Who) => who.kind === "saved" || who.kind === "anyone";
/** What still has to be filled in before the prompt can be written, or null. */
export const missing = (c: Choices): string | null => (c.who.kind === "animal" && !c.who.text.trim() ? "Say which animal to continue" : null);

export function whoName(who: Who, people: readonly { id: string; name: string }[]): string {
  switch (who.kind) {
    case "saved": return savedPerson(who, people)?.name ?? (who.name || "Anyone");
    case "anyone": return "Anyone";
    case "dog": return "A dog";
    case "cat": return "A cat";
    case "none": return "No one";
    case "animal": return who.text.trim() || "Another animal";
  }
}

/** The script as the choices keep it. */
const scriptOf = (s: string): Pick<Choices, "script"> => (s.trim() ? { script: s.slice(0, SCRIPT_MAX) } : {});
export function typeScript(c: Choices, s: string): Choices { const next = { ...c, ...scriptOf(s) }; if (!s.trim()) delete next.script; return next; }

/** Saved choices, opened. Anything missing or no longer offered goes back to its default. */
export function parseChoices(raw: unknown): Choices {
  if (!raw || typeof raw !== "object") return DEFAULTS;
  const c = raw as Record<string, unknown>;
  const from = (list: readonly Item[], k: "shape" | "voice" | "size" | "action" | "camera" | "music" | "captions") => (list.some(x => x.id === c[k]) ? c[k] as string : DEFAULTS[k]);
  const text = (k: "light" | "mood" | "theme" | "goal" | "offer" | "cta", max = 40) => (typeof c[k] === "string" ? (c[k] as string).slice(0, max) : DEFAULTS[k]);
  return {
    color: COLORS.has(c.color as string) ? c.color as string : null, who: parseWho(c.who), length: LENGTHS.includes(c.length as 6) ? c.length as number : DEFAULTS.length,
    shape: from(SHAPES, "shape"), voice: from(VOICES, "voice"), size: from(SIZES, "size"), action: from(ACTIONS, "action"), camera: from(CAMERAS, "camera"), music: from(MUSIC, "music"), captions: from(CAPTIONS, "captions"),
    light: text("light"), mood: text("mood"), theme: text("theme"), goal: text("goal"), offer: text("offer", OFFER_MAX), cta: text("cta", CTA_MAX), view: viewOf(c.view as Partial<View> | undefined), ...(c.speaker === "person" ? { speaker: "person" as const } : {}), ...(typeof c.script === "string" ? scriptOf(c.script) : {}),
  };
}
/** The seven colours the rebounder is sold in. Their shades are Image Studio's (FRAME_COLORS). */
const COLORS = new Set(["green", "red", "orange", "grey", "blue", "pink", "purple"]);
export const rebounderPicture = (color: string) => `/brand/rebounders/${color}.webp`;

function parseWho(raw: unknown): Who {
  const w = (raw ?? {}) as Record<string, unknown>;
  if (w.kind === "saved" && typeof w.id === "string" && typeof w.name === "string") return { kind: "saved", id: w.id, name: w.name };
  if (w.kind === "animal" && typeof w.text === "string") return { kind: "animal", text: w.text.slice(0, ANIMAL_MAX) };
  return ["anyone", "dog", "cat", "none"].includes(w.kind as string) ? { kind: w.kind as "anyone" } : DEFAULTS.who;
}
