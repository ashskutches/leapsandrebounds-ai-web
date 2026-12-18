"use client";

/**
 * Social Studio: the only place this page talks to the server.
 *
 * Every call, reads included, goes through the session proxy at `/api/bot`
 * (src/app/api/bot/[...path]/route.ts). That proxy is what adds the admin key,
 * refuses guests on writes, and stamps WHO approved or rejected a post from the
 * signed session. Approving a post is the real publish step, so it must never
 * go straight at NEXT_PUBLIC_BOT_URL, where nobody would be recorded.
 *
 * Shapes are the rows leapsandrebounds-ai-api's `/admin/social` returns (snake_case, as
 * stored), per the Social Studio spec sections 1 and 2. No translation layer,
 * so there is nothing to drift.
 */

import type { Aspect, CropAspect, CropFocus } from "./aspect";

const PROXY_URL = "/api/bot";

// ── Row shapes ──────────────────────────────────────────────────────────────

export interface LintSummary { blocking?: string[]; warnings?: string[] }

export interface Source {
    url: string;
    title?: string | null;
    published_at?: string | null;
    platform?: string | null;
}

export type RunStatus = "running" | "done" | "no_new" | "failed";

export interface Run {
    id: string;
    started_at: string;
    finished_at: string | null;
    trigger: "cron" | "manual" | string;
    requested_by: string | null;
    focus: string | null;
    status: RunStatus;
    ideas_added: number | null;
    sources_checked: number | null;
    summary: string | null;
    limitations: string | null;
    error: string | null;
}

export type IdeaStatus = "new" | "saved" | "used" | "dismissed" | "archived";
export type Priority = "CRITICAL" | "HIGH" | "MEDIUM";
export type Classification = "current_trend" | "seasonal" | "evergreen" | "inspiration";

export interface Idea {
    id: string;
    created_at: string;
    updated_at: string;
    run_id: string | null;
    title: string;
    classification: Classification | string;
    observed: string;
    fit: string;
    sources: Source[];
    research_date: string;
    limitations: string | null;
    window_ends: string | null;
    platforms: string[];
    format: string;
    visual_brief: string;
    aspect: string;
    overlay_text: string | null;
    copy_angle: string;
    audience: string;
    priority: Priority | string;
    score: number;
    rank_reason: string | null;
    status: IdeaStatus;
    dismissed_reason: string | null;
    feedback: string | null;
    lint: LintSummary | null;
    /** Ready-to-post copy, written when research lands the idea (leapsandrebounds-ai-api social/prepare.ts). */
    caption?: string | null;
    hashtags?: string[];
    alt_text?: string | null;
    copy_error?: string | null;
    /** The audience question or frustration the idea answers (ideas from 2026-12-14 on). */
    pain_point?: string | null;
    // Computed by GET /ideas
    /** The picture the gallery shows: favourite, else newest ready image. */
    image_url?: string | null;
    image_status?: "ready" | "pending" | "failed" | "none";
    post_count?: number;
    creative_count?: number;
    days_left?: number | null;
}

export type PostStatus = "draft" | "in_review" | "changes_requested" | "scheduled" | "published" | "failed";

export interface Variant { caption: string; angle?: string | null }

export interface Post {
    id: string;
    created_at: string;
    updated_at: string;
    idea_id: string | null;
    status: PostStatus;
    platforms: string[];
    caption: string;
    hashtags: string[];
    alt_text: string | null;
    first_comment: string | null;
    variants: Variant[];
    creative_id: string | null;
    image_url: string | null;
    media_type: string;
    schedule_at: string | null;
    approval_task_id: string | null;
    upload_post_id: string | null;
    publish_result: Record<string, unknown> | null;
    review_note: string | null;
    created_by: string | null;
    submitted_by: string | null;
    approved_by: string | null;
    reviewed_at: string | null;
    lint: LintSummary | null;
    // Joined by GET /posts
    idea_title?: string | null;
    /** Spec says "joined creative url"; accepted as an object or a bare url. */
    creative?: { id?: string; url?: string | null; aspect?: string | null } | string | null;
}

export type CreativeStatus = "pending" | "ready" | "favorite" | "rejected" | "failed";

export interface Creative {
    id: string;
    created_at: string;
    idea_id: string | null;
    post_id: string | null;
    status: CreativeStatus;
    url: string | null;
    asset_id: string | null;
    engine: string | null;
    aspect: string | null;
    prompt: string | null;
    note: string | null;
    error: string | null;
    accuracy: Record<string, unknown> | null;
    created_by: string | null;
}

export interface Readiness { ready: boolean; detail: string }

export interface Status {
    publishing: Readiness;
    research: Readiness;
    images: Readiness;
    approver_agent: { id: string | null; detail: string };
    schedule: string;
    last_run: Run | null;
    running: boolean;
}

// ── Transport ───────────────────────────────────────────────────────────────

/** What an error response carries: `{ error }` from the bot, `{ error, detail }` from the proxy, plus extras like `run` or `lint`. */
export type ErrorBody = { error?: string; detail?: string; [k: string]: unknown };

export class ApiError extends Error {
    constructor(message: string, public status: number, public body: ErrorBody | null = null) { super(message); }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
        res = await fetch(`${PROXY_URL}${path}`, {
            ...init,
            cache: "no-store",
            headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
        });
    } catch {
        throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
    }

    const text = await res.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch {
        throw new ApiError(
            res.ok ? "The server sent back something unexpected. It may be mid update; try again in a minute."
                   : `The server had a problem (${res.status}).`,
            res.status,
        );
    }
    if (!res.ok) {
        const err = (body && typeof body === "object" ? body : {}) as ErrorBody;
        // The proxy answers { error, detail }; the bot answers { error }. Show
        // the more useful of the two.
        const msg = err.detail && err.error ? `${err.error}. ${err.detail}` : (err.error ?? `The server had a problem (${res.status}).`);
        throw new ApiError(msg, res.status, err);
    }
    return body as T;
}

const qs = (o: Record<string, unknown>) => {
    const p = new URLSearchParams();
    Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, String(v)); });
    const s = p.toString();
    return s ? `?${s}` : "";
};

const S = "/admin/social";
const post = <T,>(path: string, body?: unknown) => req<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
const patch = <T,>(path: string, body?: unknown) => req<T>(path, { method: "PATCH", body: JSON.stringify(body ?? {}) });
const del = <T,>(path: string) => req<T>(path, { method: "DELETE" });

// ── Status & research ───────────────────────────────────────────────────────

export const getStatus = () => req<Status>(`${S}/status`);
export const getRuns = (limit = 10) => req<{ runs: Run[] }>(`${S}/research/runs${qs({ limit })}`);
export const runResearch = (b: { focus?: string; requested_by?: string }) =>
    post<{ run: Run }>(`${S}/research/run`, b);

// ── Ideas ───────────────────────────────────────────────────────────────────

export const ALL_IDEA_STATUSES: IdeaStatus[] = ["new", "saved", "used", "dismissed", "archived"];

export const getIdeas = (o: { status?: IdeaStatus[]; limit?: number } = {}) =>
    req<{ ideas: Idea[] }>(`${S}/ideas${qs({ status: o.status?.join(","), limit: o.limit })}`);

export const updateIdea = (id: string, b: Partial<Pick<Idea, "status" | "priority" | "feedback" | "dismissed_reason">>) =>
    patch<{ idea: Idea }>(`${S}/ideas/${id}`, b);

// ── Posts ───────────────────────────────────────────────────────────────────

/** Make whatever the idea lacks (one image, a caption); `copy: true` rewrites the caption. */
export const prepareIdea = (id: string, b: { copy?: boolean; image?: boolean; requested_by?: string } = {}) =>
    post<{ idea: Idea; image_started: boolean }>(`${S}/ideas/${id}/prepare`, b);
/** Prepare every new or saved idea that has no picture or caption yet. */
export const prepareMissing = (requested_by?: string) => post<{ started: number }>(`${S}/ideas/prepare-missing`, { requested_by });

// ── Performance (GA4, leapsandrebounds-ai-api social/performance.ts) ───────────────────

export interface PerfWindow { start: string; end: string }
export interface PerfMetrics { sessions: number; engaged_sessions: number; new_users: number; purchases: number; revenue: number }
export interface PerfTrio<T> { current: T; prior: T; last_year: T }
export interface Performance {
    windows: { days: number; current: PerfWindow; prior: PerfWindow; last_year: PerfWindow };
    site: PerfTrio<{ sessions: number; purchases: number; revenue: number }>;
    organic: PerfTrio<PerfMetrics>;
    paid: PerfTrio<PerfMetrics>;
    platforms: Array<{ platform: string; organic: PerfTrio<PerfMetrics>; paid: PerfTrio<PerfMetrics> }>;
    daily: Array<{ date: string; sessions: number; revenue: number; ly_date: string; ly_sessions: number; ly_revenue: number }>;
    landing_pages: Array<{ page: string; sessions: number; purchases: number; revenue: number }>;
    generated_at: string;
}
export const getPerformance = (days: number, fresh = false) =>
    req<Performance>(`${S}/performance${qs({ days, fresh: fresh ? 1 : undefined })}`);

// ── YouTube (leapsandrebounds-ai-api social/youtube-performance.ts and /admin/youtube) ─

export interface YtVideo {
    id: string; title: string; published_at: string; duration_s: number; short: boolean;
    views: number; likes: number; comments: number; thumbnail: string | null;
}
export interface YtUploadStats {
    published: number; shorts: number; long: number; views: number; median_views: number;
    likes: number; comments: number; engagement_pct: number | null;
}
export interface YouTubePerformance {
    windows: Performance["windows"];
    channel: { title: string; subscribers: number; total_views: number; videos: number; thumbnail: string | null };
    snapshots: Array<{ day: string; subscribers: number; total_views: number; videos: number }>;
    uploads: PerfTrio<YtUploadStats>;
    top: YtVideo[];
    recent: YtVideo[];
    traffic: PerfTrio<PerfMetrics>;
    daily: Array<{ date: string; sessions: number; ly_date: string; ly_sessions: number }>;
    generated_at: string;
}
export const getYouTubePerformance = (days: number, fresh = false) =>
    req<YouTubePerformance>(`${S}/youtube/performance${qs({ days, fresh: fresh ? 1 : undefined })}`);

export interface YouTubeChannel {
    id: string; title: string; custom_url?: string; subscribers: number; total_views: number; videos: number;
    quota_status?: { used: number; budget: number; remaining: number };
}
export const getYouTubeChannel = () =>
    req<{ success: boolean; data: YouTubeChannel }>(`/admin/youtube/stats`).then((r) => r.data);

export const getGuidance = () => req<{ guidance: string }>(`${S}/guidance`);
export const setGuidance = (guidance: string) => req<{ guidance: string }>(`${S}/guidance`, { method: "PUT", body: JSON.stringify({ guidance }) });

export const getPosts = (o: { status?: PostStatus[]; limit?: number } = {}) =>
    req<{ posts: Post[] }>(`${S}/posts${qs({ status: o.status?.join(","), limit: o.limit })}`);

export const draftFromIdea = (ideaId: string, b: { platforms?: string[]; note?: string; created_by?: string }) =>
    post<{ post: Post; creatives?: Creative[] }>(`${S}/ideas/${ideaId}/draft`, b);

export type PostEdit = Partial<Pick<Post,
    "caption" | "hashtags" | "platforms" | "alt_text" | "first_comment" | "schedule_at" | "creative_id" | "image_url">>;

export const updatePost = (id: string, b: PostEdit) => patch<{ post: Post }>(`${S}/posts/${id}`, b);
export const rewritePost = (id: string, note: string) => post<{ post: Post }>(`${S}/posts/${id}/rewrite`, { note });
export const submitPost = (id: string, submitted_by?: string) =>
    post<{ post: Post }>(`${S}/posts/${id}/submit`, { submitted_by });
export const syncPost = (id: string) => post<{ post: Post }>(`${S}/posts/${id}/sync`);
export const withdrawPost = (id: string) => post<{ post: Post }>(`${S}/posts/${id}/withdraw`);
export const deletePost = (id: string) => del<unknown>(`${S}/posts/${id}`);

/**
 * Approve through the existing, identity-stamped tasks endpoint. The proxy
 * overwrites approved_by from the signed session, and refuses a password-only
 * session, so no name is sent from here.
 *
 * `edited_input` may only change keys the queued payload already has
 * (caption, hashtags, platforms, schedule_at...), and is sent only when the
 * reviewer actually changed something.
 */
export const approveTask = (taskId: string, b: { note?: string; edited_input?: Record<string, unknown> }) =>
    post<Record<string, unknown>>(`/admin/tasks/${taskId}/approve`, b);

/**
 * Send back. The spec names the field `reason`; leapsandrebounds-ai-api's tasks route
 * reads `note`. Both are sent, so the reason lands whichever is read.
 */
export const rejectTask = (taskId: string, reason: string) =>
    post<Record<string, unknown>>(`/admin/tasks/${taskId}/reject`, { reason, note: reason });

// ── Creative ────────────────────────────────────────────────────────────────

export type { Aspect, CropAspect, CropFocus } from "./aspect";
export { ASPECTS, CROP_ASPECTS } from "./aspect";

export const getCreatives = (o: { idea_id?: string; post_id?: string; status?: CreativeStatus[]; limit?: number } = {}) =>
    req<{ creatives: Creative[] }>(`${S}/creatives${qs({
        idea_id: o.idea_id, post_id: o.post_id, status: o.status?.join(","), limit: o.limit,
    })}`);

export const makeCreatives = (ideaId: string, b: {
    count?: number; aspect?: Aspect; note?: string; post_id?: string; created_by?: string;
}) => post<{ creatives: Creative[] }>(`${S}/ideas/${ideaId}/creatives`, b);

export const updateCreative = (id: string, status: "favorite" | "ready" | "rejected") =>
    patch<{ creative: Creative }>(`${S}/creatives/${id}`, { status });

/** Crop a finished image to another shape. Makes a NEW image; the original stays. */
export const cropCreative = (id: string, b: { aspect: CropAspect; focus?: CropFocus; created_by?: string }) =>
    post<{ creative: Creative }>(`${S}/creatives/${id}/crop`, b);

// ── Small helpers shared by the tabs ────────────────────────────────────────

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The image to show for a post: its own url, else the joined creative's. */
export function postImage(p: Post): string | null {
    if (p.image_url) return p.image_url;
    if (typeof p.creative === "string") return p.creative;
    return p.creative?.url ?? null;
}

// ── Video (Social Studio Video, leapsandrebounds-ai-api /admin/social/video) ───────────

const V = "/admin/social/video";

export interface VideoRun {
    id: string; started_at: string; finished_at: string | null; mode: "sample" | "backfill";
    budget_cents: number; spent_cents: number; files_done: number; files_failed: number;
    seconds_done: number; status: string; stop_reason: string | null; error: string | null;
}
export interface VideoStatus {
    library: Record<string, number> & { total: number; hours_indexed: number; cost_cents: number };
    segments: number; embedded: number; cost_per_hour_cents: number | null;
    price: { inPerM: number; outPerM: number }; max_run_cents: number;
    runs: VideoRun[]; active_run: string | null;
    render: { ffmpeg: boolean; active: string | null }; publishing: string;
}
export interface VideoSegmentHit {
    id: string; start_s: number; end_s: number; description: string; transcript: string | null;
    exercise: string | null; audience: string | null; quality: number | null; hook: boolean; score: number;
    source: { file_id: string; file_name: string; orientation: string | null } | null;
}
export interface VideoIdea {
    id: string; created_at: string; title: string; format: "short" | "long"; angle: string; why: string;
    series: string | null; target_s: number | null;
    signals: { kind: string; label: string; url?: string | null }[];
    segment_ids: string[]; status: "new" | "planned" | "dismissed"; feedback: string | null;
    /** "film": shoot it from `outline`. "library": cut it from `segment_ids` (the only kind with an edit plan). */
    production?: "film" | "library";
    outline?: { hook: string; title_options: string[]; thumbnail: string; beats: string[]; length_min: number | null } | null;
}
/** What is breaking out on YouTube in our niche and next door (leapsandrebounds-ai-api video/market.ts). */
export interface MarketVideo {
    id: string; title: string; channel: string; channel_id: string; published: string; url: string;
    views: number; duration_s: number; subscribers: number | null; channel_median: number | null;
    outlier: number | null; breakout: boolean; views_per_day: number; age_days: number;
    query: string; niche: "rebounder" | "adjacent";
}
export interface VideoMarket {
    fetched_at: string; lookback_days: number; videos: MarketVideo[];
    competitors: { channel: string; channel_id: string; subscribers: number | null; outliers: { title: string; url: string; views: number; ratio: number }[] }[];
    problems: string[];
}
export const videoMarket = (refresh = false) => req<VideoMarket>(`${V}/market${qs({ refresh: refresh ? 1 : undefined })}`);
export interface VideoClip {
    segment_id: string; in_s: number; out_s: number; caption: string; note?: string;
    file_id: string | null; file_name: string | null;
    segment: { start_s: number; end_s: number; description: string; transcript: string | null; quality: number | null } | null;
}
export interface VideoEdl {
    format: "short" | "long"; aspect: "9:16" | "16:9"; title: string; description: string; hook_text: string;
    clips: Omit<VideoClip, "file_id" | "file_name" | "segment">[];
    music: { mood: string; track: null }; voiceover: { script: string; enabled: false };
    chapters: { at_s: number; label: string }[]; tags: string[]; related_video: string | null;
}
export interface VideoPlan {
    id: string; created_at: string; idea_id: string | null; version: number; edl: VideoEdl;
    status: "draft" | "approved" | "rejected" | "superseded"; feedback: string | null;
    approved_by: string | null; approved_at: string | null;
    render_status: string | null; render_error: string | null; render_file_id: string | null; render_url: string | null;
    clips: VideoClip[]; duration_s: number; errors: string[]; warnings: string[];
}

export const videoStatus = () => req<VideoStatus>(`${V}/status`);
export const videoIndex = (b: { mode: "sample" | "backfill"; budget_cents?: number; max_files?: number }) =>
    post<VideoRun>(`${V}/index/run`, b);
export const videoSearch = (q: string) => req<{ mode: string; hits: VideoSegmentHit[] }>(`${V}/search${qs({ q })}`);
export const videoIdeas = () => req<VideoIdea[]>(`${V}/ideas`);
export const videoGenerateIdeas = (b: { count?: number; focus?: string }) =>
    post<{ ideas: VideoIdea[]; problems: string[] }>(`${V}/ideas/generate`, b);
export const videoUpdateIdea = (id: string, b: { status?: string; feedback?: string }) => patch<VideoIdea>(`${V}/ideas/${id}`, b);
export const videoPlanIdea = (id: string, note?: string) => post<{ plan: VideoPlan; warnings: string[] }>(`${V}/ideas/${id}/plan`, { note });
export const videoPlans = (ideaId?: string) => req<VideoPlan[]>(`${V}/plans${qs({ idea_id: ideaId })}`);
export const videoSavePlan = (id: string, edl: VideoEdl) => patch<VideoPlan>(`${V}/plans/${id}`, { edl });
export const videoApprovePlan = (id: string) => post<VideoPlan>(`${V}/plans/${id}/approve`);
export const videoRejectPlan = (id: string, feedback: string) => post<VideoPlan>(`${V}/plans/${id}/reject`, { feedback });
export const videoRender = (id: string) => post<VideoPlan>(`${V}/plans/${id}/render`);
export const videoWatchlist = () => req<{ handle: string; note: string | null }[]>(`${V}/watchlist`);
export const videoAddWatch = (handle: string) => post<{ handle: string }[]>(`${V}/watchlist`, { handle });
export const videoRemoveWatch = (handle: string) => del<unknown>(`${V}/watchlist/${encodeURIComponent(handle)}`);

/** Streams a Drive video through the proxy (Range requests pass through), clipped with a media fragment. */
export const driveVideoUrl = (fileId: string, from?: number, to?: number) =>
    `${PROXY_URL}/admin/drive/video/${fileId}${from != null ? `#t=${from}${to != null ? `,${to}` : ""}` : ""}`;
