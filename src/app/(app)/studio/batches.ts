/**
 * Batches: the shapes the API answers with, and the rules the screens share.
 * No network and no React here, so the rules can be tested on their own.
 */
import type { CreatorState, GeneratedImage, Layer, PostCopy } from "./lib";
import type { Score } from "./ScorePanel";

export type BatchStatus = "draft" | "queued" | "generating" | "completed" | "partial" | "failed";
export type ImageStatus = "pending" | "generating" | "checking" | "ready" | "failed" | "cancelled";
export type Cover = "setting" | "light" | "person" | "mood" | "other";

export interface Brief {
  schema_version: 1; mode: "image" | "post"; imageChosen: boolean; contentType: string; goal: string; audience: string; placement: string;
  idea: string; inspiration: string; pick: { kind: "set" | "product"; id: string; name?: string } | null; color: string; avatarId: string; themeId: string; accent: string;
  answers: Record<string, string>; layout: string; headline: string; subline: string; cta: string; font: string;
  scene: string; sceneSource: "composed" | "reworded" | "edited"; model: string; drafts: number;
  copy: PostCopy | null; copyEdited: boolean; touched: string[]; fromResearch: string[];
}
export interface ResearchWords { headline: string; subline: string; cta: string; layout: string; message: string; caption_style: string }
export interface AppliedResearch {
  run_id: string; direction_id: string; idea: string; text: string; parts: { covers: Cover; text: string }[]; enabled: boolean; overrides: Cover[];
  words: ResearchWords; picked: { creative_id: string; borrow: string[] }[];
}
export interface Batch {
  id: string; created_at: string; updated_at: string; archived_at: string | null; name: string; description: string; scenario: string[];
  status: BatchStatus; version: number; brief: Brief; research: AppliedResearch | null; content_type: string | null; placement: string | null;
  latest_round_id: string | null; cover_image_id: string | null; created_by_id: string | null; created_by: string | null;
}
export interface BatchImage {
  id: string; batch_id: string; round_id: string; position: number; kind: "generated" | "redo" | "edited"; parent_image_id: string | null; instruction: string | null;
  status: ImageStatus; url: string | null; thumb_url: string | null; error: string | null; score: Score | null; layers: Layer[] | null; verdict: "approved" | "rejected" | null; verdict_by: string | null;
  product_check: { score: number | null; verdict: string | null; issues: string[] } | null; finished_at: string | null; created_at: string;
}
export interface Round {
  id: string; number: number; status: string; requested_count: number; created_at: string; requested_by: string | null; copy: PostCopy | null;
  copy_status: "none" | "pending" | "writing" | "ready" | "failed"; scene: string; research_direction: string | null; form: Brief | null; size: string | null; images: BatchImage[];
}
export interface BatchDetail { batch: Batch; rounds: Round[]; seconds_left: number | null }
export interface BatchRow extends Omit<Batch, "brief" | "research"> {
  research_used: boolean; color: string; mode: "image" | "post"; thumbnails: { id: string; status: ImageStatus; url: string | null }[];
  total: number; ready: number; failed: number; seconds_left: number | null; mine?: boolean;
}
export interface BatchList {
  batches: BatchRow[]; next_cursor: string | null; people?: { id: string; name: string }[];
  counts: { all: number; draft: number; in_progress: number; completed: number; attention: number };
}

/** An id the browser can make, so a repeated request never makes a second batch. Works on a plain http address too. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40; b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** JSON with its keys in order. The database keeps an object's keys in an order of its own, so plain text would call equal things different. */
export function stable(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
}

// ── The form, to and from the server ─────────────────────────────────────────

/** The form as it is saved. Text written from the choices is left out: the server writes it again, so it is never out of date. */
export function toBrief(s: CreatorState, reworded: boolean, pickName?: string): Brief {
  const sceneSource = s.sceneEdited && s.scene.trim() ? "edited" : reworded ? "reworded" : "composed";
  return {
    schema_version: 1, mode: s.mode, imageChosen: !!s.imageChosen, contentType: s.contentType, goal: s.goal, audience: s.audience, placement: s.placement,
    idea: s.idea, inspiration: s.inspiration, pick: s.pick ? { kind: s.pick.kind, id: s.pick.id, ...(pickName ? { name: pickName } : {}) } : null,
    color: s.color, avatarId: s.avatarId, themeId: s.themeId, accent: s.accent, answers: s.answers,
    layout: s.layout, headline: s.headline, subline: s.subline, cta: s.cta, font: s.font,
    scene: sceneSource === "composed" ? "" : s.scene, sceneSource, model: s.model, drafts: s.drafts,
    copy: s.copy && { ...s.copy, keywords: s.copy.keywords.slice(0, 30), hashtags: s.copy.hashtags.slice(0, 30) }, copyEdited: !!s.copyEdited, touched: s.touched ?? [], fromResearch: s.fromResearch ?? [],
  };
}

/** A saved form, opened. `key` works out which choices a reworded prompt belongs to. */
export function fromBrief(initial: CreatorState, b: Partial<Brief>, name: string, key: (s: CreatorState) => string): CreatorState {
  const { sceneSource, ...rest } = b;
  delete rest.schema_version;
  const s: CreatorState = { ...initial, ...rest, name, sceneEdited: sceneSource === "edited", rewordedFor: "" };
  return sceneSource === "reworded" ? { ...s, rewordedFor: key(s) } : s;
}

const CHOICES = ["audience", "goal", "layout", "headline", "subline", "cta", "placement", "themeId", "color", "accent"] as const;
/** Add what a change touched. A format preset sets several things at once, and none of those is a choice about them. */
export function touch(s: CreatorState, patch: Partial<CreatorState>): string[] {
  const out = new Set(s.touched ?? []);
  if (!patch.contentType) for (const k of CHOICES) if (k in patch && patch[k] !== s[k]) out.add(k);
  if (patch.answers) for (const [q, v] of Object.entries(patch.answers)) if (v !== s.answers[q]) out.add(q);
  if (patch.avatarId !== undefined && patch.avatarId !== s.avatarId) out.add("person");
  return [...out];
}

// ── Status ───────────────────────────────────────────────────────────────────

export const isWorking = (status: string) => status === "queued" || status === "generating";
export const imageWorking = (status: ImageStatus) => status === "pending" || status === "generating" || status === "checking";
export const roundWorking = (r: Round) => r.images.some(i => imageWorking(i.status)) || (["pending", "writing"].includes(r.copy_status) && r.images.some(i => i.status === "ready"));

export type StatusTone = "" | "ok" | "warn" | "bad" | "run";
export function statusMeta(status: BatchStatus): { label: string; tone: StatusTone; action: string } {
  if (status === "draft") return { label: "Draft", tone: "", action: "Continue" };
  if (isWorking(status)) return { label: "In progress", tone: "run", action: "Open" };
  if (status === "completed") return { label: "Completed", tone: "ok", action: "Open" };
  return { label: "Needs attention", tone: status === "failed" ? "bad" : "warn", action: "Retry failed" };
}

/** "about 2 min left". Never a zero while something is unfinished. */
export function timeLeft(seconds: number | null): string {
  if (seconds === null) return "";
  if (seconds < 50) return "less than a minute left";
  return `about ${Math.max(1, Math.round(seconds / 60))} min left`;
}

export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) { const h = Math.floor(s / 3600); return `${h} hour${h === 1 ? "" : "s"} ago`; }
  if (s < 7 * 86400) { const d = Math.floor(s / 86400); return `${d} day${d === 1 ? "" : "s"} ago`; }
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: new Date(iso).getFullYear() === new Date(now).getFullYear() ? undefined : "numeric" });
}

// ── Pictures ─────────────────────────────────────────────────────────────────

/**
 * The picture to show when nobody has picked one: the first to finish in the
 * newest round, so it does not change under somebody as the others arrive. Null
 * while that round has nothing yet, or when it failed and nothing came before.
 */
export function autoImage(rounds: Round[]): BatchImage | null {
  const [newest, ...older] = rounds;
  if (!newest) return null;
  const first = (r: Round) => r.images.filter(i => i.status === "ready").sort((a, b) => Date.parse(a.finished_at ?? a.created_at) - Date.parse(b.finished_at ?? b.created_at))[0] ?? null;
  const here = first(newest);
  if (here || newest.images.some(i => imageWorking(i.status))) return here;
  for (const r of older) { const i = first(r); if (i) return i; }
  return null;
}

export const asGenerated = (i: BatchImage): GeneratedImage => ({ url: i.url ?? "", score: i.product_check?.score ?? null, verdict: i.product_check?.verdict ?? null, issues: i.product_check?.issues ?? null });

/** The words on a picture nobody has arranged by hand: what is typed in the form, then what was written for its round. */
export const wordsFor = (s: Pick<CreatorState, "headline" | "subline" | "cta">, copy: PostCopy | null) => ({
  headline: s.headline || copy?.headline || "", subline: s.subline || copy?.subline || "", cta: s.cta || copy?.cta || "",
});

// ── The copy kept in this browser until the server has it ────────────────────

const LOCAL = "lr-batch-unsaved-v1:";
export interface LocalCopy { version: number; name: string; brief: Brief; research: AppliedResearch | null; at: number; /** Never reached the server at all. */ fresh?: boolean }
export const keepLocal = (id: string, copy: LocalCopy) => { try { localStorage.setItem(LOCAL + id, JSON.stringify(copy)); } catch { /* storage full or blocked */ } };
export const dropLocal = (id: string) => { try { localStorage.removeItem(LOCAL + id); } catch { /* storage blocked */ } };
export function readLocal(id: string): LocalCopy | null {
  try { return JSON.parse(localStorage.getItem(LOCAL + id) ?? "null") as LocalCopy | null; } catch { return null; }
}
/** New batches this browser never got to send, such as when the server was away. Those from the last few seconds may still be open in another tab. */
export function unsentLocal(now = Date.now()): { id: string; copy: LocalCopy }[] {
  try {
    return Object.keys(localStorage).filter(k => k.startsWith(LOCAL)).map(k => ({ id: k.slice(LOCAL.length), copy: readLocal(k.slice(LOCAL.length)) }))
      .filter((x): x is { id: string; copy: LocalCopy } => !!x.copy?.fresh && now - x.copy.at > 10_000);
  } catch { return []; }
}
