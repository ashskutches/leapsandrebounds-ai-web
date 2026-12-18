"use client";
/**
 * Facebook Ads: the API client, types and small pieces shared by the Dashboard,
 * Ad Studio and the batch page.
 *
 * ⚠️ Every call goes through the `/api/bot` proxy, never NEXT_PUBLIC_BOT_URL.
 * These pages are open to the Facebook ad agency (lib/access.ts AGENCY_PATHS),
 * and the proxy is what limits an agency session to admin/fb-ads/* and stamps
 * who made a batch or gave a thumbs up. A direct call would reach neither rule.
 *
 * User-facing copy here is read by people outside the company: no em or en
 * dashes (they read as machine-written), and null figures show "n/a" rather
 * than the em dash MarketingShared's formatters use.
 */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const API = "/api/bot/admin/fb-ads";

export const FB_BLUE = "#1877f2";

// ── Types (the leapsandrebounds-ai-api /admin/fb-ads contract) ──────────────────────────

export type FbPeriod = "7d" | "30d" | "90d";
export type Aspect = "1:1" | "4:5" | "9:16";

export interface PerfTotals {
  spend: number | null; impressions: number | null; clicks: number | null;
  conversions: number | null; revenue: number | null;
  ctr: number | null; cpc: number | null; cpm: number | null;
  roas: number | null; cpa: number | null;
}
export interface DailyRow { day: string; spend: number; revenue: number; impressions: number; clicks: number; conversions: number }
export interface AdRow {
  entityId: string; entityName: string; campaignName: string | null;
  spend: number; impressions: number; clicks: number;
  ctr: number | null; cpc: number | null; conversions: number; revenue: number; roas: number | null;
  thumbnailUrl?: string | null;
}
export interface StudioSummary { batches: number; images: number; approved: number; rejected: number; agentPassRate: number | null }
export interface Performance {
  period: { label: string; start: string; end: string };
  configured: boolean;
  lastDay: string | null;
  totals: PerfTotals | null;
  daily: DailyRow[];
  topAds: AdRow[];
  campaigns: AdRow[];
  studio: StudioSummary | null;
}

// ── Products (leapsandrebounds-ai-api utils/fb-ads/products.ts) ─────────────────────────

/** rebounder: our labelled photos + the reviewer. photos: the product's own store photos. */
export type ProductMode = "rebounder" | "photos";
export interface CatalogProduct {
  id: string;
  title: string;
  name: string;
  thumbnail: string | null;
  category: string;
  mode: ProductMode;
  has_refs: boolean;
  colors: { value: string; image: string | null }[];
  about: string;
  default?: boolean;
}
export interface BatchProduct {
  id: string;
  title: string;
  name: string;
  thumbnail: string | null;
  category: string;
  mode: ProductMode;
  color: string | null;
}

export type BatchStatus = "analyzing" | "generating" | "done" | "failed";

export interface Baseline {
  status: "generating" | "ready" | "failed";
  url: string | null;
  prompt: string;
  model: string | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
  attempts?: number;
}
export interface Concept { title: string; scene: string; why: string }
export interface Batch {
  id: string;
  created_at: string;
  updated_at?: string;
  /** Set by a person. Null: titled from the guidance, see batchTitle. */
  name: string | null;
  archived_at: string | null;
  /** Null on batches made before the picker: the standard rebounder. */
  product?: BatchProduct | null;
  /** ChatGPT's own attempt at the brief, for comparison. Never a deliverable. */
  baseline?: Baseline | null;
  created_by: string | null;
  guidance: string;
  headline: string | null;
  aspect: Aspect;
  count: number;
  examples: string[];
  status: BatchStatus;
  analysis: { summary: string; concepts: Concept[] } | null;
  error: string | null;
  ready_count?: number;
  failed_count?: number;
  approved_count?: number;
  flagged_count?: number;
  rejected_count?: number;
  passed_count?: number;
  cover_url?: string | null;
  /** Up to four ready images for the library row: picks first, rejects never. */
  thumbs?: string[];
}

/** What to call a batch: its name, else the start of its guidance. */
export function batchTitle(b: Pick<Batch, "name" | "guidance" | "examples">): string {
  if (b.name?.trim()) return b.name.trim();
  const g = b.guidance?.trim();
  if (g) return g.length > 90 ? `${g.slice(0, 88).trimEnd()}...` : g;
  return b.examples.length ? `${b.examples.length} example${b.examples.length === 1 ? "" : "s"}, no guidance` : "Untitled batch";
}

/** "Grip Socks, Pink": what a batch put in its images. Older batches made the standard rebounder. */
export function productLabel(b: Pick<Batch, "product">): string {
  const p = b.product;
  if (!p) return "Rebounder";
  return p.color ? `${p.name}, ${p.color}` : p.name;
}

export const isRunning = (b: Pick<Batch, "status">) => b.status === "analyzing" || b.status === "generating";

export type ImageStatus = "pending" | "generating" | "reviewing" | "ready" | "failed";
export interface AgentCheck { name: string; ok: boolean; note?: string | null }
export interface AgentReview { verdict: "pass" | "fail"; score: number | null; checks: AgentCheck[]; summary: string }
export interface AdImage {
  id: string;
  batch_id: string;
  concept_index: number;
  concept_title: string | null;
  scene: string | null;
  status: ImageStatus;
  url: string | null;
  asset_id: string | null;
  attempts: number;
  started_at?: string | null;
  rendered_at?: string | null;
  created_at?: string;
  updated_at?: string;
  agent_review: AgentReview | null;
  verdict: "approved" | "rejected" | null;
  verdict_by: string | null;
  verdict_note: string | null;
  error: string | null;
}

// ── Time estimate (leapsandrebounds-ai-api utils/fb-ads/estimate.ts) ────────────────────

export interface Timing {
  analysis_s: number;
  image_s: Record<ProductMode, number>;
  concurrency: number;
  samples: Record<ProductMode, number>;
}

/** Used until /estimate answers, and if it never does. Same as the server's defaults. */
const DEFAULT_TIMING: Timing = { analysis_s: 15, image_s: { rebounder: 300, photos: 70 }, concurrency: 3, samples: { rebounder: 0, photos: 0 } };

let timingPromise: Promise<Timing> | null = null;

/** Measured timings, fetched once per page load and shared by every component. */
export function useTiming(): Timing {
  const [t, setT] = useState<Timing>(DEFAULT_TIMING);
  useEffect(() => {
    timingPromise ??= api<Timing>("/estimate").catch(() => DEFAULT_TIMING);
    let live = true;
    timingPromise.then((x) => { if (live) setT(x); });
    return () => { live = false; };
  }, []);
  return t;
}

const modeOf = (b: Pick<Batch, "product">): ProductMode => b.product?.mode ?? "rebounder";

/** A whole batch: read the examples, then images `concurrency` at a time. Mirrors the server. */
export function estimateSeconds(t: Timing, count: number, mode: ProductMode = "rebounder"): number {
  return t.analysis_s + Math.ceil(Math.max(1, count) / Math.max(1, t.concurrency)) * t.image_s[mode];
}

/**
 * Seconds left on a running batch. With its image rows, the ones in progress
 * finish their own remaining time and the queued ones are fed into the free
 * slots; without them (the library list), counts stand in.
 */
export function remainingSeconds(b: Batch, t: Timing, images?: AdImage[], now = Date.now()): number {
  const per = t.image_s[modeOf(b)];
  const c = Math.max(1, t.concurrency);
  const since = (iso?: string | null) => (iso ? (now - new Date(iso).getTime()) / 1000 : 0);
  if (b.status === "analyzing") {
    return Math.max(t.analysis_s - since(b.created_at), 5) + Math.ceil(b.count / c) * per;
  }
  if (!images?.length) {
    const left = Math.max(0, b.count - (b.ready_count ?? 0) - (b.failed_count ?? 0));
    return Math.ceil(left / c) * per;
  }
  const slots = new Array<number>(c).fill(0);
  const working = images.filter((i) => i.status === "generating" || i.status === "reviewing");
  working.slice(0, c).forEach((i, k) => { slots[k] = Math.max(per - since(i.started_at ?? i.updated_at ?? i.created_at), 20); });
  for (const _ of images.filter((i) => i.status === "pending")) {
    const k = slots.indexOf(Math.min(...slots));
    slots[k] += per;
  }
  return Math.max(...slots);
}

export function fmtDuration(s: number): string {
  if (s < 60) return "under a minute";
  const m = Math.round(s / 60);
  return m <= 1 ? "about 1 min" : `about ${m} min`;
}

// ── Fetch ────────────────────────────────────────────────────────────────────

/** JSON or a thrown Error carrying the server's own message. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json", ...(init?.headers ?? {}) } : init?.headers,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || data?.error || `Request failed (${res.status})`);
  return data as T;
}

export const postJson = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: "POST", body: JSON.stringify(body) });

export const patchJson = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: "PATCH", body: JSON.stringify(body) });

// ── Downloads ────────────────────────────────────────────────────────────────

/** Same rule as leapsandrebounds-ai-api's deliverableName, so a single file and the zip match. */
export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "") || "facebook-ad";
}

export function deliverableBase(img: Pick<AdImage, "concept_index" | "concept_title">, aspect: Aspect): string {
  return `${String(img.concept_index + 1).padStart(2, "0")}-${slug(img.concept_title || "facebook-ad")}-${aspect.replace(":", "x")}`;
}

function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** One image, saved under its deliverable name. Falls back to opening it. */
export async function downloadImage(img: AdImage, aspect: Aspect): Promise<void> {
  if (!img.url) return;
  try {
    const res = await fetch(img.url);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
    saveBlob(blob, `${deliverableBase(img, aspect)}.${ext}`);
  } catch {
    // Cross-origin without CORS: open it and let the person save it.
    window.open(img.url, "_blank", "noopener");
  }
}

/**
 * A zip of these images, built by leapsandrebounds-ai-api (it can fetch the storage URLs
 * without CORS getting in the way). No ids: every approved image in the batch.
 */
export async function downloadZip(batchId: string, ids?: string[]): Promise<void> {
  const q = ids?.length ? `?ids=${ids.map(encodeURIComponent).join(",")}` : "";
  const res = await fetch(`${API}/batches/${encodeURIComponent(batchId)}/download${q}`, { cache: "no-store" });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.detail || data?.error || `Download failed (${res.status})`);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "facebook-ads.zip";
  saveBlob(await res.blob(), name);
}

// ── Formatting ───────────────────────────────────────────────────────────────

const NA = "n/a";
const ok = (n: number | null | undefined): n is number => n != null && isFinite(n);

export const fmtMoney = (n: number | null | undefined, dp = 0) =>
  ok(n) ? `$${n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}` : NA;
export const fmtNum = (n: number | null | undefined) => (ok(n) ? Math.round(n).toLocaleString("en-US") : NA);
export const fmtPct = (n: number | null | undefined, dp = 2) => (ok(n) ? `${n.toFixed(dp)}%` : NA);
export const fmtMult = (n: number | null | undefined, dp = 2) => (ok(n) ? `${n.toFixed(dp)}x` : NA);

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  return d < 14 ? `${d}d ago` : new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** CSS aspect-ratio for a format. */
export const ASPECT_CSS: Record<Aspect, string> = { "1:1": "1 / 1", "4:5": "4 / 5", "9:16": "9 / 16" };

export const ASPECT_LABEL: Record<Aspect, string> = {
  "1:1": "Feed square 1:1",
  "4:5": "Feed portrait 4:5",
  "9:16": "Story 9:16",
};

// ── Small UI ─────────────────────────────────────────────────────────────────

/**
 * A resized copy of a stored image for showing on a page. The generated ads are
 * 2 to 3 MB PNGs, and a batch page shows twelve; Supabase's image renderer serves
 * the same file at `width` (and as WebP to browsers that take it), around a fifth
 * of the bytes. Anything not in our Supabase storage is returned as it is.
 * Downloads and "open full size" links keep the original.
 */
export function previewUrl(url: string | null | undefined, width = 480): string {
  if (!url) return "";
  if (!/\.supabase\.co\/storage\/v1\/object\/public\//.test(url)) return url;
  const base = url.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/");
  return `${base}${base.includes("?") ? "&" : "?"}width=${width}&quality=75`;
}

/** An <img> showing the preview, falling back to the original if the renderer refuses it. */
export function PreviewImg({ src, width = 480, ...rest }: Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & { src: string | null | undefined; width?: number }) {
  const [failed, setFailed] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img
      {...rest}
      src={failed ? (src ?? "") : previewUrl(src, width)}
      loading="lazy"
      decoding="async"
      onError={() => { if (!failed) setFailed(true); }}
    />
  );
}

export function BackLink() {
  return (
    <Link href="/marketing/facebook/studio" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#94a3b8", marginBottom: "1rem", textDecoration: "none" }}>
      <ArrowLeft size={13} /> All batches
    </Link>
  );
}

const STATUS_STYLE: Record<BatchStatus, { label: string; color: string }> = {
  analyzing:  { label: "Reading examples", color: "#a78bfa" },
  generating: { label: "Making images",    color: "#38bdf8" },
  done:       { label: "Done",             color: "#22c55e" },
  failed:     { label: "Failed",           color: "#f43f5e" },
};

export function BatchStatusPill({ status }: { status: BatchStatus }) {
  const s = STATUS_STYLE[status] ?? { label: status, color: "#64748b" };
  const live = status === "analyzing" || status === "generating";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em",
      color: s.color, background: `${s.color}14`, border: `1px solid ${s.color}33`,
      borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap",
    }}>
      {live && <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.color, animation: "pulse-orange 1.6s ease-in-out infinite" }} />}
      {s.label}
    </span>
  );
}

/** Segmented choice, in the PeriodPicker's visual language. */
export function Segmented<T extends string>({ options, value, onChange }: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
      {options.map(({ key, label }) => {
        const active = key === value;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            style={{
              background: active ? "rgba(233,141,32,0.14)" : "rgba(255,255,255,0.04)",
              color: active ? "#e98d20" : "#64748b",
              border: active ? "1px solid rgba(233,141,32,0.3)" : "1px solid rgba(255,255,255,0.06)",
              borderRadius: 8, padding: "0.3rem 0.8rem", cursor: "pointer",
              fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em",
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export const BTN: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", gap: 6,
  background: "rgba(255,255,255,0.04)", color: "#cbd5e1",
  border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8,
  padding: "0.35rem 0.7rem", cursor: "pointer",
  fontSize: 11, fontWeight: 700,
};

export const PRIMARY_BTN: React.CSSProperties = {
  ...BTN,
  background: "var(--brand-orange, #e98d20)", color: "white", border: "none",
  padding: "0.6rem 1.1rem", fontSize: 12, letterSpacing: "0.05em", textTransform: "uppercase",
  boxShadow: "0 4px 16px rgba(233,141,32,0.3)",
};

export const INPUT: React.CSSProperties = {
  width: "100%",
  background: "rgba(0,0,0,0.25)",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 8,
  color: "#e2e8f0",
  padding: "0.6rem 0.75rem",
  fontSize: 13,
  outline: "none",
  fontFamily: "inherit",
};
