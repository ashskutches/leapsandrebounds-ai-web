/**
 * Step 3: the prompt and the script, and every version of them. No network and no
 * React. What the API is asked for is built here too, from ids wherever there are ids.
 */
import { savedPerson, type Choices } from "./choices.ts";
import { parseAnswers, type Answers } from "./decision.ts";
import type { VideoDraft } from "./draft.ts";
import { newId } from "../../lib/new-id.ts";

export const PROMPT_MAX = 2000, LOOK_MAX = 240, PARTS = 6;
const KEPT = 12;

export interface Beat { name: string; shows: string; caption: string; says: string; camera: "still" | "push_in" | "follow"; seconds: number }
export type CheckId = "length" | "voice" | "claims";
/** `ok` is null when nobody has looked at the words as they stand. */
export interface Check { id: CheckId; ok: boolean | null; note: string }
export interface Written { prompt: string; /** Clothes and things that stay the same in every picture. Missing on a script from before it existed. */ look?: string; beats: Beat[]; checks: Check[]; reviewed: boolean }

type Scenario = { kind: "scene"; id: string } | { kind: "own"; text: string; image_url: string | null } | { kind: "research"; text: string; idea: string } | { kind: "picture"; text: string };
export interface PromptInput { scenario: Scenario; choices: Omit<Choices, "who" | "color" | "script"> & { color: string; /** Missing on words from before there was one. */ script?: string; who: { kind: string; id?: string; text?: string } } }

export interface Version extends Written {
  /** Its own row on the server. Empty on one saved in this browser before it had any. */ id: string;
  /** Who touched it last. A person's words are never replaced without asking. */
  by: "claude" | "person";
  /** What was chosen when it was written. */ input: PromptInput;
  /** The rejection it answers, or null. */ answers?: Answers | null;
  /** The prompt the script belongs to. Different from `prompt` once that is edited. */ scriptFor: string;
}

// ── What was chosen ──────────────────────────────────────────────────────────

/** What the API needs, or null while no scenario is ready. `color` is the one shown, which may be the scenario's own. */
export function promptInput(d: VideoDraft, color: string, people: readonly { id: string }[]): PromptInput | null {
  const picture = d.ownPictures.find(p => p.url === d.ownUrl);
  const scenario: Scenario | null = d.start === "scene" && d.scene ? { kind: "scene", id: d.scene }
    : d.start === "own" && d.own.trim() ? { kind: "own", text: d.own.trim(), image_url: picture?.url ?? null }
    : d.start === "research" && d.research ? { kind: "research", text: d.research.text.trim(), idea: d.research.idea.slice(0, 300) }
    : d.start === "picture" && d.picture ? { kind: "picture", text: d.picture.note.trim() } : null;
  if (!scenario) return null;
  const { who } = d.choices, person = savedPerson(who, people);
  return { scenario, choices: { ...d.choices, script: d.choices.script?.trim() ?? "", color, who: person ? { kind: "saved", id: person.id } : who.kind === "saved" ? { kind: "anyone" } : who.kind === "animal" ? { kind: "animal", text: who.text.trim() } : { kind: who.kind } } };
}

const NAMES: Record<keyof PromptInput["choices"], string> = {
  color: "colour", who: "who is in it", length: "length", shape: "where it will run", voice: "voice", size: "rebounder size", action: "what the person does", light: "light", mood: "mood",
  theme: "colour theme", camera: "camera movement", music: "music", captions: "caption style", goal: "goal", offer: "offer", cta: "call to action", script: "script in step 1",
};
/** What was changed in steps 1 and 2 since the words were written, by name. */
export function changedSince(then: PromptInput, now: PromptInput): string[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  return [...(same(then.scenario, now.scenario) ? [] : ["scenario"]), ...(Object.keys(NAMES) as (keyof typeof NAMES)[]).filter(k => !same(then.choices[k] ?? (k === "script" ? "" : undefined), now.choices[k])).map(k => NAMES[k])];
}

// ── Versions ─────────────────────────────────────────────────────────────────

export const versionOf = (d: VideoDraft): Version | undefined => d.versions[d.versionAt];
/** After an Undo, a new version takes the place of the ones that were undone. */
export function addVersion(d: VideoDraft, v: Version): VideoDraft {
  const versions = [...d.versions.slice(0, d.versionAt + 1), v].slice(-KEPT);
  return { ...d, versions, versionAt: versions.length - 1 };
}
export const undoVersion = (d: VideoDraft): VideoDraft => ({ ...d, versionAt: Math.max(0, d.versionAt - 1) });

/** A change made by hand. The first one after Claude's words starts a version of its own, so Undo brings those back whole. */
function edit(d: VideoDraft, change: Partial<Version>): VideoDraft {
  const v = versionOf(d);
  if (!v) return d;
  const next: Version = { ...v, ...change, by: "person" };
  // The rejection belongs to the version that answered it, not to the edits after it.
  return v.by === "claude" ? addVersion(d, { ...next, id: newId(), answers: null }) : { ...d, versions: [...d.versions.slice(0, d.versionAt), next] };
}
export const editPrompt = (d: VideoDraft, prompt: string) => edit(d, { prompt: prompt.slice(0, PROMPT_MAX) });
export function editBeat(d: VideoDraft, index: number, change: Partial<Pick<Beat, "shows" | "caption" | "says">>): VideoDraft {
  const v = versionOf(d);
  if (!v) return d;
  // Nobody has looked at the new words, so no check on them still stands.
  return edit(d, { beats: v.beats.map((b, i) => (i === index ? { ...b, ...change } : b)), reviewed: false, checks: v.checks.map(c => ({ id: c.id, ok: null, note: "Changed since it was checked." })) });
}
export const editLook = (d: VideoDraft, look: string) => edit(d, { look: look.slice(0, LOOK_MAX) });
/** The person says the script still fits the prompt they edited. */
export const keepScript = (d: VideoDraft): VideoDraft => edit(d, { scriptFor: versionOf(d)?.prompt ?? "" });

export const scriptBehind = (v: Version) => v.prompt.trim() !== v.scriptFor.trim();
/** What step 3 still needs, or null. A script for another length cannot be used: its parts have the wrong seconds. */
export function promptMissing(d: VideoDraft): string | null {
  const v = versionOf(d);
  if (!v) return "Write the prompt to continue";
  if (v.input.choices.length !== d.choices.length) return "The length changed. Write it again to continue";
  if (!v.prompt.trim()) return "The prompt is empty";
  if (scriptBehind(v)) return "Update the script to match your prompt";
  return null;
}
/** Whether pressing "Write my prompt" should ask for one: there is none, or Claude's own words are out of date. */
export const needsWriting = (d: VideoDraft, now: PromptInput | null): boolean => {
  const v = versionOf(d);
  return !v || (!!now && v.by === "claude" && changedSince(v.input, now).length > 0);
};

// ── Length, as the person types ──────────────────────────────────────────────
// The same sums as the API (utils/video-studio/rules.ts), which has the last word.

export const spokenMax = (seconds: number) => Math.max(2, Math.floor(seconds * 2.5));
export const captionMax = (seconds: number) => Math.min(8, Math.floor(seconds * 3) + 1);
export const countWords = (s: string) => s.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
/** How long words take to say, at the same unhurried pace. */
export const speakingSeconds = (s: string) => Math.ceil(countWords(s) / 2.5);
/** When each part starts and ends. */
export function times(beats: readonly Beat[]): { from: number; to: number }[] {
  let at = 0;
  return beats.map(b => { const from = at; at += b.seconds; return { from, to: at }; });
}

// ── Saved copies ─────────────────────────────────────────────────────────────

const text = (v: unknown): v is string => typeof v === "string";
const isBeat = (b: Beat | null) => !!b && [b.name, b.shows, b.caption, b.says].every(text) && ["still", "push_in", "follow"].includes(b.camera) && typeof b.seconds === "number";
/** An answer, or a saved version, that can be shown. */
export const isWritten = (w: Partial<Written> | null | undefined): w is Written =>
  !!w && text(w.prompt) && Array.isArray(w.beats) && w.beats.length === PARTS && w.beats.every(isBeat) && Array.isArray(w.checks) && w.checks.every(c => !!c && text(c.id) && text(c.note));
export function parseVersions(raw: unknown, at: unknown): Pick<VideoDraft, "versions" | "versionAt"> {
  const versions = (Array.isArray(raw) ? raw as Version[] : []).filter(v => isWritten(v) && text(v.scriptFor) && !!v.input?.scenario && typeof v.input.choices?.length === "number" && ["claude", "person"].includes(v.by)).slice(-KEPT).map(v => ({ ...v, id: text(v.id) ? v.id : "", answers: parseAnswers(v.answers) }));
  return { versions, versionAt: Number.isInteger(at) && versions[at as number] ? at as number : versions.length - 1 };
}
