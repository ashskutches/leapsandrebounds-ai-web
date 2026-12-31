/** Step 6: an approved video being made. No network and no React. The server does the work, and this only says how far it is. */
export type ShotState = "waiting" | "making" | "checking" | "passed" | "finishing" | "comparing" | "asking" | "ready";
export interface MakingShot {
  id: string; /** The picture it starts from. */ n: number; /** Every part of the script it carries. */ covers: number[]; kind: "moving" | "still"; seconds: number; image_url: string;
  state: ShotState; tries: number; note: string; score: number | null; /** The product check. Null when there was none. */ passed: boolean | null;
  /** The clip so far, and whether it is the finished one. */ url: string | null; final: boolean; /** Until when its draft can be finished. */ by: string | null;
}
export interface Making {
  id: string; status: "waiting" | "running" | "paused" | "stopped" | "done"; note: string; stopping: boolean; by: string | null; /** For the approval there is now. */ current: boolean; shots: MakingShot[];
  /** Made in one or a few takes, and not as a clip for each part. Missing from an API from before it could. */ takes?: boolean;
  /** The last look at the finished file. Null when nobody could look, missing from an API from before it did. */ review?: WholeReview | null;
  /** Everything joined into one file. Missing from an API from before it could. */ cut?: { url: string | null; download: string | null; seconds: number } | null;
  /** Null on a video from before there was sound. */ sound?: Record<SoundKind, SoundState> | null;
}
export interface MakingCard { /** Making videos is turned on for this server. */ on: boolean; /** Videos are made whole. Missing from an API from before it could. */ one_take?: boolean; make: Making | null; }
export interface WholeReview { ok: boolean; score: number; checks: { name: string; ok: boolean; at_s: number | null; note: string }[] }
export type SoundKind = "voice" | "music";
/** none: not wanted. off: switched off on this server. upload: waits for a person's file. long: the words do not fit. */
export interface SoundState { state: "ready" | "none" | "off" | "upload" | "failed" | "long"; note: string; name?: string }
export type Answer = "keep" | "again" | "still";

export const going = (m: Making | null | undefined) => m?.status === "waiting" || m?.status === "running";
/** Made whole, and not as separate clips. */
export const isWhole = (m: Pick<Making, "shots">) => m.shots.length === 1;
/** Made as videos are made now, so there is no reason to offer it again. */
export const inTakes = (m: Pick<Making, "shots" | "takes">) => m.takes ?? isWhole(m);
const LOOKS: Record<string, string> = { hook: "Opening", story: "Story", same: "Same person and place", pace: "Pace", captions: "Captions", ending: "Ending", script: "Follows your script" };
/** What the last look found, for a person to decide on. */
export const findings = (r: WholeReview) => r.checks.filter(c => !c.ok).map(c => ({ name: LOOKS[c.name] ?? c.name, note: c.note, at: c.at_s }));

/** Every shot has what it needs, so the whole video can be watched. */
export const allReady = (m: Pick<Making, "shots">) => m.shots.length > 0 && m.shots.every(s => s.state === "ready" && (s.kind === "still" || !!s.url));
/** How far a shot is, in steps and not in time: nobody knows how long the video service takes. */
const FAR: Record<ShotState, number> = { waiting: 0, making: 1, checking: 2, passed: 3, asking: 3, finishing: 4, comparing: 5, ready: 6 };
export const STEPS_OF_A_SHOT = 6;
export const far = (s: MakingShot) => FAR[s.state];

export function said(s: MakingShot, m: Pick<Making, "status">): string {
  if (s.kind === "still") return s.covers.length > 1 ? "Your images, with a slow zoom" : "Your image, with a slow zoom";
  switch (s.state) {
    case "waiting": return m.status === "stopped" || m.status === "paused" ? "Not started" : s.tries ? "Making it once more, calmer" : "Waiting";
    case "making": return s.tries ? "Making it once more, calmer" : "Being made";
    case "checking": return "Checking it against your product";
    case "passed": return "Draft passed. Full quality is next";
    case "finishing": return "Being made in full quality";
    case "comparing": return "Checking the finished version";
    case "asking": return "Needs your answer";
    case "ready": return s.passed === false || s.passed === null ? "Ready, as you chose" : "Ready";
  }
}
/** Why the finished video is without a voice or music that was asked for. Sound that is there says nothing. */
export function soundTrouble(m: Pick<Making, "status" | "current" | "sound"> | null | undefined): { line: string; /** Trying once more can help. */ again: boolean }[] {
  if (!m || m.status !== "done") return [];
  if (!m.sound) return m.current ? [{ line: "This video has no sound yet.", again: true }] : [];
  return (["voice", "music"] as const).flatMap(kind => {
    const s = m.sound![kind], name = kind === "voice" ? "The voice" : "The music";
    if (s.state === "upload") return [{ line: "You chose your own voice. Add your recording in the Edit step.", again: false }];
    return s.state === "failed" || s.state === "long" || s.state === "off" ? [{ line: s.note || `${name} could not be made.`, again: s.state === "failed" }] : [];
  });
}
/** The line at the bottom of the step. */
export function makingNote(m: Making | null | undefined): string {
  if (!m) return "";
  const ready = m.shots.filter(s => s.state === "ready").length;
  if (m.status === "done") return m.cut ? "Your video is ready" : "All shots are ready";
  if (going(m)) return m.stopping ? "Stopping" : allReady(m) ? "Putting it together" : isWhole(m) ? said(m.shots[0]!, m) : `${ready} of ${m.shots.length} shots ready`;
  const asking = m.shots.filter(s => s.state === "asking").length;
  return asking && isWhole(m) ? "Your video needs your answer" : asking ? `${asking === 1 ? "One shot needs" : `${asking} shots need`} your answer` : m.status === "stopped" ? "Stopped" : "Waiting for you";
}
