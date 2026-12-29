/** Step 6: an approved video being made. No network and no React. The server does the work, and this only says how far it is. */
export type ShotState = "waiting" | "making" | "checking" | "passed" | "finishing" | "comparing" | "asking" | "ready";
export interface MakingShot {
  id: string; /** The picture it starts from. */ n: number; /** Every part of the script it carries. */ covers: number[]; kind: "moving" | "still"; seconds: number; image_url: string;
  state: ShotState; tries: number; note: string; score: number | null; /** The product check. Null when there was none. */ passed: boolean | null;
  /** The clip so far, and whether it is the finished one. */ url: string | null; final: boolean; /** Until when its draft can be finished. */ by: string | null;
}
export interface Making {
  id: string; status: "waiting" | "running" | "paused" | "stopped" | "done"; note: string; stopping: boolean; by: string | null; /** For the approval there is now. */ current: boolean; shots: MakingShot[];
  /** Everything joined into one file. Missing from an API from before it could. */ cut?: { url: string | null; download: string | null; seconds: number } | null;
}
export interface MakingCard { /** Making videos is turned on for this server. */ on: boolean; make: Making | null }
export type Answer = "keep" | "again" | "still";

export const going = (m: Making | null | undefined) => m?.status === "waiting" || m?.status === "running";
/** Every shot has what it needs, so the whole video can be watched. */
export const allReady = (m: Pick<Making, "shots">) => m.shots.length > 0 && m.shots.every(s => s.state === "ready" && (s.kind === "still" || !!s.url));
/** How far a shot is, in steps and not in time: nobody knows how long the video service takes. */
const FAR: Record<ShotState, number> = { waiting: 0, making: 1, checking: 2, passed: 3, asking: 3, finishing: 4, comparing: 5, ready: 6 };
export const STEPS_OF_A_SHOT = 6;
export const far = (s: MakingShot) => FAR[s.state];

export function said(s: MakingShot, m: Pick<Making, "status">): string {
  if (s.kind === "still") return "Your image, with a slow zoom";
  switch (s.state) {
    case "waiting": return m.status === "stopped" || m.status === "paused" ? "Not started" : s.tries ? "Making it once more, calmer" : "Waiting";
    case "making": return s.tries ? "Making it once more, calmer" : "Being made";
    case "checking": return "Checking it against your product";
    case "passed": return "Draft passed. Full quality is next";
    case "finishing": return "Being made in full quality";
    case "comparing": return "Checking the finished shot";
    case "asking": return "Needs your answer";
    case "ready": return s.passed === false || s.passed === null ? "Ready, as you chose" : "Ready, product check passed";
  }
}
/** The line at the bottom of the step. */
export function makingNote(m: Making | null | undefined): string {
  if (!m) return "";
  const ready = m.shots.filter(s => s.state === "ready").length;
  if (m.status === "done") return m.cut ? "Your video is ready" : "All shots are ready";
  if (going(m)) return m.stopping ? "Stopping" : allReady(m) ? "Joining the shots" : `${ready} of ${m.shots.length} shots ready`;
  const asking = m.shots.filter(s => s.state === "asking").length;
  return asking ? `${asking === 1 ? "One shot needs" : `${asking} shots need`} your answer` : m.status === "stopped" ? "Stopped" : "Waiting for you";
}
