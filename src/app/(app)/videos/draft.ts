/**
 * What has been chosen for a video so far, and what each step needs before the
 * next one opens. No network and no React, so the rules can be tested.
 */
import type { AppliedResearch } from "../studio/batches";
import { NO_PREVIEWS, allMade, parsePreviews, type Previews } from "./previews.ts";
import { parseVersions, promptMissing, type Version } from "./prompt.ts";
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

/** A picture made from the person's own scenario, with what it was made from. */
export interface OwnPicture {
  url: string; idea: string; color: string; /** See whoKey. */ who: string; whoName: string;
  /** The automatic product check. Null when it did not run. */ score: number | null; passed: boolean | null; issue: string | null;
}
/** The picture being made at the server, and what it is made from. */
export interface Replaced { id: string; url: string; /** Its name was only its first words, so it follows the new ones. */ named: boolean }
export type OwnJob = Pick<OwnPicture, "idea" | "color" | "who" | "whoName"> & { id: string; /** The saved scenario it is a change of. */ replaces?: Replaced };
/** The server's answer about it. */
export interface OwnJobAnswer { id: string; status: "running" | "done" | "stopped"; shots: { url: string | null; score: number | null; ok: boolean | null; note: string }[] }
/** Paid for, so a few are kept and "Make another" loses nothing. */
const OWN_KEPT = 6;

export interface VideoDraft {
  /** Which way of starting is in use. The others keep what was put in them, so changing back loses nothing. */
  start: Start | null;
  scene: string | null;
  own: string;
  /** Newest first. `ownUrl` is the one in use. */
  ownPictures: OwnPicture[]; ownUrl: string | null; ownJob: OwnJob | null;
  research: AppliedResearch | null;
  picture: StartPicture | null;
  choices: Choices;
  /** Step 3: every version of the prompt and script, oldest first, and the one in use. */
  versions: Version[]; versionAt: number;
  /** Step 3's text while it is being changed, or while a change in it still has to be worked in (detail.ts). Null when the parts say it all. */ typed: string | null;
  /** Step 4. */ previews: Previews;
}
export const EMPTY: VideoDraft = { start: null, scene: null, own: "", ownPictures: [], ownUrl: null, ownJob: null, research: null, picture: null, choices: DEFAULTS, versions: [], versionAt: -1, typed: null, previews: NO_PREVIEWS };

export const ownPicture = (d: VideoDraft): OwnPicture | undefined => d.ownPictures.find(p => p.url === d.ownUrl);
/** Whether the picture in use was made from the words as they stand now. */
export const ownMatches = (d: VideoDraft): boolean => !!d.own.trim() && ownPicture(d)?.idea === d.own.trim();
/** A new picture arrives. It is used at once, unless the person has moved on to another way of starting. `use` false only keeps it. */
export function addOwnPicture(d: VideoDraft, p: OwnPicture, use = true): VideoDraft {
  const ownUrl = use ? p.url : d.ownUrl, all = [p, ...d.ownPictures.filter(x => x.url !== p.url)];
  // The one in use is never the one that is let go.
  const used = all.slice(OWN_KEPT).find(x => x.url === ownUrl);
  return { ...d, ownPictures: used ? [...all.slice(0, OWN_KEPT - 1), used] : all.slice(0, OWN_KEPT), ownUrl };
}
/** The work is over: its picture, if there is one, is used, unless another of their own was chosen in the meantime. */
export function takeOwnJob(d: VideoDraft, job: OwnJobAnswer): VideoDraft {
  if (d.ownJob?.id !== job.id) return d;
  const { idea, color, who, whoName, replaces } = d.ownJob, shot = job.shots[0];
  // What a changed scenario looked like before is not offered again beside it.
  const over = { ...d, ownJob: null, ...(shot?.url && replaces ? { ownPictures: d.ownPictures.filter(p => p.url !== replaces.url) } : {}) };
  return shot?.url ? addOwnPicture(over, { url: shot.url, idea, color, who, whoName, score: shot.score, passed: shot.ok, issue: shot.note || null }, d.own.trim() === idea) : over;
}
/** Back to an earlier picture, together with the words it was made from. */
export const backToOwn = (d: VideoDraft, p: OwnPicture): VideoDraft => ({ ...d, start: "own", own: p.idea, ownUrl: p.url });

/** What step 1 still needs, in a sentence, or null when a scenario is ready. */
export function scenarioMissing(d: VideoDraft): string | null {
  if (scenarioName(d)) return null;
  return d.start === "own" && d.ownJob ? "Your picture is being made" : "Choose a scenario to continue";
}

/** What the chosen scenario is called, or null while nothing usable is chosen. */
export function scenarioName(d: VideoDraft): string | null {
  switch (d.start) {
    case "scene": return SCENES.find(s => s.id === d.scene)?.title ?? null;
    case "own": return ownMatches(d) ? "Your own idea" : null;
    case "research": return d.research?.text.trim() ? "An idea from competitor analysis" : null;
    case "picture": return d.picture?.note.trim() ? "Your picture" : null;
    default: return null;
  }
}

/** The furthest step that can be opened. Each step needs the one before it: a scenario, finished choices, then a prompt with its script, then all its pictures. */
export const reach = (d: VideoDraft, steps: number) => (!scenarioName(d) ? 0 : missing(d.choices) ? 1 : promptMissing(d) ? 2 : !allMade(d) ? 3 : steps - 1);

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
    const pictures = (Array.isArray(d.ownPictures) ? d.ownPictures : []).filter(p => p && [p.url, p.idea, p.color, p.who, p.whoName].every(text)).slice(0, OWN_KEPT)
      .map(p => ({ url: p.url, idea: p.idea, color: p.color, who: p.who, whoName: p.whoName, score: typeof p.score === "number" ? p.score : null, passed: typeof p.passed === "boolean" ? p.passed : null, issue: text(p.issue) ? p.issue : null }));
    const { versions, versionAt } = parseVersions(d.versions, d.versionAt), v = versions[versionAt];
    return {
      start: ["scene", "own", "research", "picture"].includes(d.start as string) ? d.start! : null,
      scene: SCENES.some(s => s.id === d.scene) ? d.scene! : null,
      own: text(d.own) ? d.own.slice(0, OWN_MAX) : "",
      ownPictures: pictures, ownUrl: pictures.some(p => p.url === d.ownUrl) ? d.ownUrl! : null,
      ownJob: d.ownJob && [d.ownJob.id, d.ownJob.idea, d.ownJob.color, d.ownJob.who, d.ownJob.whoName].every(text) ? { id: d.ownJob.id, idea: d.ownJob.idea, color: d.ownJob.color, who: d.ownJob.who, whoName: d.ownJob.whoName, ...(text(d.ownJob.replaces?.id) && text(d.ownJob.replaces?.url) ? { replaces: { id: d.ownJob.replaces.id, url: d.ownJob.replaces.url, named: !!d.ownJob.replaces.named } } : {}) } : null,
      research: d.research && text(d.research.text) && text(d.research.run_id) && Array.isArray(d.research.parts) && Array.isArray(d.research.picked) ? d.research : null,
      picture: d.picture && text(d.picture.thumb) && text(d.picture.note) ? { thumb: d.picture.thumb, note: d.picture.note } : null,
      choices: parseChoices(d.choices), versions, versionAt,
      // From before the text and the parts were one: a prompt that was edited, and that the parts did not follow yet.
      typed: text(d.typed) ? d.typed.slice(0, 6000) : d.typed === undefined && v?.scriptFor && v.scriptFor.trim() !== v.prompt.trim() ? v.prompt : null, previews: parsePreviews(d.previews),
    };
  } catch { return EMPTY; }
}
