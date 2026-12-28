/**
 * Competitor research: the shapes the API answers with, and what Apply, Undo and
 * Remove do to the form. No network and no React, so the rules can be tested.
 */
import type { CreatorState } from "./lib";
import type { AppliedResearch, Cover, ResearchWords } from "./batches";

export type Brand = "bellicon" | "jumpsport" | "bcan";
export const BRANDS: { id: Brand; name: string }[] = [{ id: "bellicon", name: "bellicon" }, { id: "jumpsport", name: "JumpSport" }, { id: "bcan", name: "BCAN" }];
export const brandName = (id: string) => BRANDS.find(b => b.id === id)?.name ?? (id === "ours" ? "Leaps & Rebounds" : "Other");
export const MAX_PICKS = 5;
export const TEXT_MAX = 500;
export const BORROW = ["setting", "mood", "message", "layout"] as const;

export interface Run {
  id: string; status: "queued" | "running" | "completed" | "failed" | "cancelled"; stage: string; stages: string[]; studying: string | null;
  found: number; read: number; to_read: number; progress: number; limitations: string[]; error: string | null; report_version: number;
  requested_by: string | null; created_at: string; started_at: string | null; finished_at: string | null; fresh: boolean;
}
export interface Latest { active: Run | null; run: Run | null; failed: Run | null; usual: { seconds: number; measured: boolean }; ready: boolean; missing: string[]; brands: { id: Brand; name: string; instagram: string | null; ad_library_url: string | null }[] }
export interface Reading {
  relevant: boolean; picture: { kind: string; setting: string; people: string; mood: string; light: string; props: string[] | string; product_size: string };
  words: { headline: string; subline: string; cta: string }; layout: { text_position: string; subject_position: string };
  message: { hook: string; audience: string; promise: string; topic: string; format: string; tone: string }; stopping: { catches: string; weakens: string };
}
export interface Creative {
  id: string; competitor: string; origin: "website" | "instagram" | "google_ads" | "youtube" | "tiktok" | "added_by_user"; media_type: string; /** What a carousel holds, when its page said. */ slides?: { photos: number; videos: number } | null; permalink: string | null;
  image_url: string | null; caption: string | null; picture_note: string | null; published_at: string | null; published_by: string; author: string | null; is_pinned: boolean;
  likes: number | null; views: number | null; popularity: string | null; reason: string | null; quote: string | null; page_url: string | null; reading: Reading | null; status: string; note: string | null; fetched_at: string | null;
}
export interface Tally { value: string; count: number }
export interface SocialBrand {
  seen: number; own: number; followers: number | null; platforms: { platform: string; seen: number }[]; formats: Tally[]; topics: Tally[]; tones: Tally[];
  voice: { captions: number; median_words: number; with_question: number; with_emoji: number; openings: string[]; hashtags: number } | null;
  creators: { name: string; count: number; topics: string[]; link: string | null }[];
}
export interface CompareBrand { items: number; settings: Tally[]; people: Tally[]; moods: Tally[]; hooks: Tally[]; topics: Tally[]; text_positions: Tally[]; median_words: number | null }
export interface Report {
  patterns: { key: string; title: string; what: string; why: string; count: number; of: number; brands: string[]; creative_ids: string[] }[];
  all_do: { key: string; text: string; count: number; of: number }[]; nobody: { key: string; text: string }[]; ours: string;
  social: Record<string, SocialBrand>; compare: Record<string, CompareBrand>; ads_listed: Record<string, number>;
}
export interface Source { id: string; competitor: string; kind: string; url: string; title: string | null; fetched_at: string | null; published_at: string | null; status: string; error: string | null }
export interface FullReport { run: Run; report: Report | null; creatives: Creative[]; sources: Source[]; counts: { items: number; studied: number; pages: number; posts: number } }
export interface Posts { max_picks: number; brands: { id: Brand; name: string; account: string | null; total: number; has_counts: boolean; posts: Creative[] }[] }
export interface Direction {
  id: string; kind: "proven" | "fresh" | "bold"; idea: string; why: string; text: string; parts: { covers: Cover; text: string }[];
  words: ResearchWords | null; format_note: string | null; based_on: string[];
}
export interface Pick { creative_id: string; borrow: string[] }

/** "living_room" as a person would say it. */
export const plain = (id: string) => id.replace(/_/g, " ");
export const running = (r: Run | null | undefined) => r?.status === "queued" || r?.status === "running";

// ── Apply ────────────────────────────────────────────────────────────────────

const FIELDS = ["headline", "subline", "cta"] as const;
const NO_WORDS: ResearchWords = { headline: "", subline: "", cta: "", layout: "", message: "", caption_style: "" };
export interface Form { s: CreatorState; research: AppliedResearch | null }

/** What research wrote, before anybody edited it. */
export const asWritten = (r: { parts: { text: string }[] }) => r.parts.map(p => p.text.trim()).join(" ");
const same = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();
/** Whether applying again would throw away something a person typed into the field. */
export const isEdited = (r: AppliedResearch | null) => !!r && !!r.text.trim() && r.parts.length > 0 && !same(r.text, asWritten(r));

/** Whether research may fill a word field or the text position: only while the person has left it alone. */
export function mayFill(s: CreatorState, field: typeof FIELDS[number] | "layout"): boolean {
  if (s.fromResearch?.includes(field)) return true;
  return field === "layout" ? !s.touched?.includes("layout") : !s[field].trim();
}

/** Take out what research put into the words. `layout` goes back to the one the format starts with. */
function clearWords(s: CreatorState, startLayout: string): CreatorState {
  const from = s.fromResearch ?? [];
  const out = { ...s, fromResearch: [] as string[] };
  for (const f of FIELDS) if (from.includes(f)) out[f] = "";
  if (from.includes("layout")) out.layout = startLayout;
  return out;
}

export function applyDirection(form: Form, input: { runId: string; direction: Direction; text: string; words: ResearchWords | null; picked: Pick[]; startLayout: string }): Form {
  let s = clearWords(form.s, input.startLayout);
  const words = s.mode === "post" ? input.words : null;
  if (words) {
    const filled: string[] = [];
    for (const f of FIELDS) if (words[f].trim() && mayFill(s, f)) { s = { ...s, [f]: words[f].trim() }; filled.push(f); }
    if (words.layout && mayFill(s, "layout")) { s = { ...s, layout: words.layout }; filled.push("layout"); }
    s.fromResearch = filled;
  }
  return {
    s,
    research: {
      run_id: input.runId, direction_id: input.direction.id, idea: input.direction.idea.slice(0, 300), text: input.text.trim().slice(0, TEXT_MAX),
      parts: input.direction.parts, enabled: true, overrides: [], words: words ?? NO_WORDS, picked: input.picked,
    },
  };
}

/** The picture prompt and the words go together, so nothing of the research is left behind. */
export const removeResearch = (form: Form, startLayout: string): Form => ({ s: clearWords(form.s, startLayout), research: null });

/**
 * Take back an Apply or a Remove, and nothing else: whatever was typed since
 * stays. A word goes back only if it still says what that step left there.
 */
export function undoResearch(now: Form, before: Form, after: Form): Form {
  const s = { ...now.s }, from = new Set(now.s.fromResearch ?? []);
  for (const f of [...FIELDS, "layout"] as const) {
    if (now.s[f] !== after.s[f]) continue;
    s[f] = before.s[f];
    if (before.s.fromResearch?.includes(f)) from.add(f); else from.delete(f);
  }
  s.fromResearch = [...FIELDS, "layout"].filter(f => from.has(f));
  return { s, research: before.research };
}

/** Words research suggested that the person's own words kept out. */
export function suggestions(s: CreatorState, r: AppliedResearch | null): { field: typeof FIELDS[number] | "layout"; value: string }[] {
  if (!r?.enabled || s.mode !== "post") return [];
  return ([...FIELDS, "layout"] as const).flatMap(field => {
    const value = r.words[field];
    return value && value !== s[field] && !s.fromResearch?.includes(field) ? [{ field, value }] : [];
  });
}

export function togglePick(picks: Pick[], id: string): Pick[] {
  if (picks.some(p => p.creative_id === id)) return picks.filter(p => p.creative_id !== id);
  return picks.length >= MAX_PICKS ? picks : [...picks, { creative_id: id, borrow: [...BORROW] }];
}
/** At least one thing is always borrowed: a pick with nothing to learn from it is no pick. */
export function toggleBorrow(picks: Pick[], id: string, what: string): Pick[] {
  return picks.map(p => {
    if (p.creative_id !== id) return p;
    const borrow = p.borrow.includes(what) ? p.borrow.filter(b => b !== what) : BORROW.filter(b => b === what || p.borrow.includes(b));
    return borrow.length ? { ...p, borrow } : p;
  });
}
export const picksKey = (p: Pick[]) => JSON.stringify(p.map(x => [x.creative_id, x.borrow]));

type Media = { media_type: string; slides?: { photos: number; videos: number } | null };
export type PostKind = "image" | "video";
/** What a post shows. A carousel counts as what its slides are, and as both when it has both. One whose slides could not be read counts as neither: it is only under all posts, and the page says so. */
export function postKinds(c: Media): PostKind[] {
  if (c.media_type === "video") return ["video"];
  if (c.media_type !== "carousel") return ["image"];
  if (!c.slides) return [];
  return [...(c.slides.photos ? ["image" as const] : []), ...(c.slides.videos ? ["video" as const] : [])];
}
const many = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
export function kindLabel(c: Media): string {
  if (c.media_type === "video") return "Video";
  if (c.media_type !== "carousel") return "Photo";
  if (!c.slides) return "Carousel, slides not known";
  return `Carousel of ${[c.slides.photos ? many(c.slides.photos, "photo") : "", c.slides.videos ? many(c.slides.videos, "video") : ""].filter(Boolean).join(" and ")}`;
}

export interface NoPosts { title: string; text: string; action: { label: string; to: "all" | PostKind | "everyone" | "newest" } | null }
/** Why a brand has nothing to show under the filters chosen, and the one step that shows something. `posts` is before the image or video filter. */
export function whyEmpty(b: { id: string; name: string; total: number; posts: Media[] }, o: { kind: PostKind | ""; by: string; sort: string }): NoPosts {
  if (!b.total) return { title: `No ${b.name} posts could be read`, text: b.id === "bcan" ? "Instagram may have refused, or none of its newest posts shows a rebounder. New research may find some." : "Instagram did not give its posts this time. New research may find them.", action: null };
  if (!b.posts.length && o.by) return { title: `No creator posts about ${b.name}`, text: `Only posts by ${b.name} itself fit the filters.`, action: { label: "Include brand posts", to: "everyone" } };
  if (!b.posts.length) return { title: `No pinned ${b.name} posts`, text: "None of its newest posts looks pinned.", action: { label: "Show newest", to: "newest" } };
  const n = b.posts.length, unsorted = b.posts.filter(c => !postKinds(c).length).length, rest = n - unsorted;
  const [what, other] = o.kind === "image" ? ["image", "video"] as const : ["video", "image"] as const;
  const held = b.posts.some(c => c.media_type === "carousel" && c.slides) ? `, or carousels of ${other === "video" ? "videos" : "photos"}` : "";
  const text = !unsorted ? (n === 1 ? `The one post found is ${other === "video" ? "a video" : "an image"}.` : `All ${n} posts found are ${other}s${held}.`)
    : `${rest ? `${many(rest, `${other} post`)} and ` : ""}${many(unsorted, "carousel")} found. What the ${unsorted === 1 ? "carousel holds" : "carousels hold"} could not be read.`;
  return { title: `No ${what} posts from ${b.name}`, text, action: unsorted ? { label: "Show all posts", to: "all" } : { label: `Show ${other}s`, to: other } };
}

/** Instagram's own embed for a post, or null when the link is not one. */
export function embedUrl(permalink: string | null): string | null {
  const m = /^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(p|reel|tv)\/([\w-]+)/.exec(permalink ?? "");
  return m ? `https://www.instagram.com/${m[1]}/${m[2]}/embed/` : null;
}

/** The report names items by the start of their id. People see whose post or ad it is instead. */
export function withoutCodes(text: string, items: { id: string; competitor: string; origin: string }[]): string {
  return text.replace(/(?:\b(?:the )?picks? )?\b([0-9a-f]{8})\b/gi, (all: string, code: string, at: number) => {
    const c = items.find(x => x.id.startsWith(code.toLowerCase()));
    if (!c) return all;
    const starts = /(^|[.!?]\s+)$/.test(text.slice(0, at));
    return `${starts ? "The" : "the"} ${brandName(c.competitor)} ${c.origin === "google_ads" ? "ad" : "post"}`;
  });
}
