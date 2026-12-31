/**
 * Image & Post Creator: shared types, the API calls, drafts and export.
 *
 * The page makes nothing itself. It collects a brief, then uses the same
 * endpoints Image Studio uses (/admin/studio/* and /admin/generate/image), so
 * the rebounder lock, the reference sets and the avatars behave identically.
 * What is new here is everything after the picture exists: text laid over it on
 * a canvas, post copy, drafts and export.
 */

import type { RebounderSize, View } from "@/components/rebounder/angle";

export { ApiError, TTL, api, cached, del, errorText, invalidate, patch, post, postCached } from "@/app/lib/api";
import { shadeCss } from "./contrast";
import type { Score } from "./ScorePanel";

// ── API shapes ───────────────────────────────────────────────────────────────

export interface Option { id: string; label: string; hint: string }
export interface Placement extends Option { size: "1024x1024" | "1792x1024" | "1024x1792" | "1024x1280" }
export interface Layout extends Option { textBox: { x: number; y: number; w: number; align: "left" | "center" | "right" } | null }
export interface StudioModel { id: string; label: string; hint: string }
export interface StudioQuestion { id: string; label: string; help: string; allowCustom: boolean; options: { id: string; label: string }[] }
export interface StudioTheme { id: string; name: string; description: string; swatches: string[] }
export interface StudioOptions {
  models: StudioModel[]; default_model: string; questions: StudioQuestion[]; themes: StudioTheme[];
  goals: Option[]; audiences: Option[]; placements: Placement[]; layouts: Layout[];
  /** What the API has switched on. Missing on an older API: everything off. */
  features?: { batches: boolean; research: boolean; /** Videos are kept on the server. */ video_saving?: boolean; /** The optional last step of Video Studio. */ video_thumbnails?: boolean; /** The library of both studios. */ library?: boolean };
}
export interface StudioProduct { product_id: string; title: string; thumbnail: string | null; units: number | null; ref_count: number; colors: string[] }
export interface ReferenceSet { id: string; name: string; thumbnail: string | null; colors: string[]; image_count: number; images: { id: string; url: string; view: string; color: string }[] }
export interface Avatar { id: string; name: string; description: string; image_url: string; favorite?: boolean }
export interface PostCopy { headline: string; subline: string; cta: string; title: string; description: string; keywords: string[]; hashtags: string[] }
export interface GeneratedImage { url: string; score: number | null; verdict: string | null; issues?: string[] | null }

// ── Canvas layers ────────────────────────────────────────────────────────────

/**
 * One thing on the canvas. Positions and sizes are fractions of the picture
 * (0 to 1), never pixels, so a layer placed on a small on-screen canvas lands in
 * the same place on the full-size export.
 */
export interface Layer {
  id: string;
  kind: "text" | "image";
  /** Left and top edge, as fractions of the picture's width and height. */
  x: number;
  y: number;
  /** Width as a fraction of the picture's width. */
  w: number;
  // text
  text?: string;
  font?: string;
  /** Font size as a fraction of the picture's HEIGHT. */
  size?: number;
  color?: string;
  weight?: number;
  align?: "left" | "center" | "right";
  /** A filled pill behind the text (a button). Empty = none. */
  fill?: string;
  /** A soft shadow, for text over a busy photograph. */
  shadow?: boolean;
  // image
  src?: string;
  round?: boolean;
  label?: string;
  /** A soft shade behind the words, 0 to 1, for a photo they could not be read on. */
  shade?: number;
}

export const FONTS: { id: string; label: string; family: string; google: string | null }[] = [
  { id: "montserrat", label: "Montserrat (brand)", family: "'Montserrat', sans-serif", google: null },
  { id: "poppins", label: "Poppins", family: "'Poppins', sans-serif", google: "Poppins:wght@400;600;800" },
  { id: "playfair", label: "Playfair Display", family: "'Playfair Display', serif", google: "Playfair+Display:wght@400;600;800" },
  { id: "dmserif", label: "DM Serif Display", family: "'DM Serif Display', serif", google: "DM+Serif+Display" },
  { id: "bebas", label: "Bebas Neue", family: "'Bebas Neue', sans-serif", google: "Bebas+Neue" },
  { id: "caveat", label: "Caveat (handwritten)", family: "'Caveat', cursive", google: "Caveat:wght@500;700" },
];
export const fontFamily = (id: string | undefined) => (FONTS.find(f => f.id === id) ?? FONTS[0]!).family;

/** The L&R palette, for text and buttons on the canvas. */
export const BRAND_COLORS: { id: string; name: string; hex: string }[] = [
  { id: "white", name: "White", hex: "#ffffff" },
  { id: "charcoal", name: "Charcoal", hex: "#2e2e2f" },
  { id: "orange", name: "Brand orange", hex: "#e88d1f" },
  { id: "amber", name: "Amber", hex: "#f5a840" },
  { id: "cream", name: "Cream", hex: "#f3ece0" },
  { id: "black", name: "Black", hex: "#111111" },
];

export const uid = () => Math.random().toString(36).slice(2, 10);

// ── State ────────────────────────────────────────────────────────────────────

export type Pick = { kind: "set"; id: string } | { kind: "product"; id: string };

export interface CreatorState {
  /** "post" is a picture with words on it and a caption. "image" is the picture alone: no words of any kind. */
  mode: "image" | "post";
  /** True when somebody pressed "Image only" themselves, so picking another aspect ratio keeps it. */
  imageChosen?: boolean;
  /** The content-type preset last chosen, for the highlight only. */
  contentType: string;
  step: number;
  /** The furthest step reached, so the stepper only lets you jump to what exists. */
  reached: number;
  // 1
  goal: string; audience: string; placement: string; idea: string; inspiration: string;
  // 2
  pick: Pick | null; color: string; /** How the rebounder was turned in 3D, and its size. Missing on work from before. */ view?: View | null; rebounder?: RebounderSize; avatarId: string; themeId: string; accent: string;
  // scene answers (asked in step 2, with the references they go with)
  answers: Record<string, string>;
  // 3
  layout: string; headline: string; subline: string; cta: string; font: string;
  // 4
  scene: string; sceneEdited: boolean;
  /** The choices a reworded prompt was written for. While they are unchanged the rewording is used; after that it is out of date. */
  rewordedFor?: string;
  // 5
  model: string; drafts: number; images: GeneratedImage[]; selected: number; copy: PostCopy | null;
  // 6
  layers: Layer[];
  name: string;
  /** The confidence score for what is on screen, and the one before it. */
  confidence: Score | null;
  confidenceBefore: number | null;
  /** Batches: the choices a person made, so research may replace only defaults. */
  touched?: string[];
  /** Batches: words that came from research. */
  fromResearch?: string[];
  /** Batches: the post copy was changed by hand or rewritten, so it is kept for the next images. */
  copyEdited?: boolean;
}

export const INITIAL_STATE: CreatorState = {
  mode: "post", contentType: "social_post", step: 1, reached: 1,
  goal: "lifestyle", audience: "busy_parents", placement: "instagram_feed", idea: "", inspiration: "",
  pick: null, color: "grey", avatarId: "", themeId: "", accent: "#ffffff",
  answers: { setting: "living_room", person: "bouncing", light: "morning", shot: "wide" },
  layout: "text_top", headline: "", subline: "", cta: "", font: "montserrat",
  scene: "", sceneEdited: false, rewordedFor: "",
  model: "", drafts: 1, images: [], selected: 0, copy: null,
  layers: [], name: "", confidence: null, confidenceBefore: null, imageChosen: false,
};

/**
 * What somebody is making. One click sets the shape, the layout and whether
 * post copy is written, so the creator serves a social post, a story, an ad or
 * a blog header without a different tool for each, and without asking a new
 * user to understand placements and layouts first.
 */
export const CONTENT_TYPES: { id: string; label: string; hint: string; mode: "image" | "post"; placement: string; layout: string; goal: string }[] = [
  { id: "social_post",   label: "Social post",     hint: "Square image with a caption",    mode: "post",  placement: "instagram_feed", layout: "text_top",    goal: "lifestyle" },
  { id: "story",         label: "Story or Reel",   hint: "Tall image with a headline",     mode: "post",  placement: "story_reel",     layout: "text_top",    goal: "lifestyle" },
  { id: "ad",            label: "Ad",              hint: "Square, headline and a button",  mode: "post",  placement: "facebook_ad",    layout: "text_top",    goal: "promo" },
  { id: "product_photo", label: "Product photo",   hint: "Just the picture, no text",      mode: "image", placement: "instagram_feed", layout: "text_top",    goal: "launch" },
  { id: "blog_header",   label: "Blog header",     hint: "Wide image with a title",        mode: "post",  placement: "blog_header",    layout: "text_left",   goal: "education" },
  { id: "web_banner",    label: "Website banner",  hint: "Wide image, text on one side",   mode: "post",  placement: "website_banner", layout: "text_left",   goal: "awareness" },
  { id: "email_header",  label: "Email header",    hint: "Wide image with a headline",     mode: "post",  placement: "email_header",   layout: "text_center", goal: "promo" },
];

/** Steps a person can skip: each has a default that produces a good image on its own. */
export const OPTIONAL_STEPS = [2, 3, 4, 6];

export const STEPS = [
  { n: 1, label: "Start", help: "What you are making", title: "What are you making?", intro: "Pick a content type and you can generate straight away. Everything after this step has a sensible default." },
  { n: 2, label: "Look", help: "Product, person, scene", title: "Choose the look", intro: "Which rebounder, who is in the picture, where they are and the light. The rebounder is copied from its reference photos." },
  { n: 3, label: "Layout", help: "Where the words go", title: "Lay it out", intro: "Choose where text sits and what it says. The words are placed on top of the picture afterwards, so they stay sharp and editable." },
  { n: 4, label: "Prompt", help: "Review what is sent", title: "Check the prompt", intro: "This is the description of the scene, written from your choices. Change anything you like; it cannot alter the rebounder." },
  { n: 5, label: "Generate", help: "Make the image", title: "Generate", intro: "Make the image. For a post, the title, description, keywords and hashtags are written at the same time." },
  { n: 6, label: "Edit", help: "Move text and people", title: "Edit on the canvas", intro: "Drag the words where you want them, change the font or colour, or add a person's picture. Undo is always there." },
  { n: 7, label: "Finish", help: "Review and export", title: "Review and export", intro: "Check the result, see how strong it is, then save a draft or download the files." },
] as const;

/** A short product name: the storefront titles are long SEO strings. */
export function shortTitle(title: string): string {
  const t = title.split(/\s[|\-\u2013\u2014]\s|\s?\|\s?|,\s/)[0]!.trim();
  return t.length > 34 ? `${t.slice(0, 32)}…` : t;
}
export const isRebounder = (p: { title: string }) => /rebounder|trampoline/i.test(shortTitle(p.title));

/** The colours the rebounder is sold in: on the bungees and the ring round the mat. The API holds the same list (reference-sets.ts). */
export const FRAME_COLORS = [
  { id: "green", hex: "#86bd3e" }, { id: "red", hex: "#ed462f" }, { id: "orange", hex: "#e98744" }, { id: "grey", hex: "#b0afab" },
  { id: "blue", hex: "#2e98ec" }, { id: "pink", hex: "#d86090" }, { id: "purple", hex: "#5e3f9c" },
] as const;

/** Products not offered under Product & scene. 5812177345: its lead photo is a person on the rebounder, not the product. */
const HIDDEN_PRODUCTS = new Set(["5812177345"]);
export const isOffered = (p: { product_id: string }) => !HIDDEN_PRODUCTS.has(p.product_id);

export function sizeFor(placements: Placement[], id: string): Placement["size"] {
  return placements.find(p => p.id === id)?.size ?? "1024x1024";
}
export function aspectOf(size: string): number {
  const [w, h] = size.split("x").map(Number);
  return w && h ? w / h : 1;
}

// ── Layers from a layout ─────────────────────────────────────────────────────

/** The starting text layers for a layout: headline, subline and (for posts) a button. */
export function layersForLayout(layout: Layout | undefined, text: { headline: string; subline: string; cta: string }, opts: { font: string; color: string; aspect: number; withCta: boolean }): Layer[] {
  const box = layout?.textBox;
  if (!box) return [];
  // Type is sized off the picture's height; a wide picture needs larger type to read the same.
  const scale = opts.aspect > 1.3 ? 1.35 : opts.aspect < 0.8 ? 0.72 : 1;
  const narrow = box.w < 0.5;
  const headSize = (narrow ? 0.062 : 0.078) * scale;
  const subSize = (narrow ? 0.03 : 0.034) * scale;
  const out: Layer[] = [];
  let y = box.y;
  if (text.headline.trim()) {
    out.push({ id: uid(), kind: "text", x: box.x, y, w: box.w, text: text.headline.trim(), font: opts.font, size: headSize, color: opts.color, weight: 800, align: box.align, shadow: true });
    const lines = Math.max(1, Math.ceil((text.headline.length * headSize * 0.55) / (box.w * opts.aspect)));
    y += headSize * 1.2 * lines + 0.018;
  }
  if (text.subline.trim()) {
    out.push({ id: uid(), kind: "text", x: box.x, y, w: box.w, text: text.subline.trim(), font: opts.font, size: subSize, color: opts.color, weight: 500, align: box.align, shadow: true });
    const lines = Math.max(1, Math.ceil((text.subline.length * subSize * 0.52) / (box.w * opts.aspect)));
    y += subSize * 1.35 * lines + 0.03;
  }
  if (opts.withCta && text.cta.trim()) {
    const w = Math.min(box.w, 0.36);
    const x = box.align === "center" ? box.x + (box.w - w) / 2 : box.align === "right" ? box.x + box.w - w : box.x;
    out.push({ id: uid(), kind: "text", x, y, w, text: text.cta.trim(), font: opts.font, size: subSize * 0.95, color: "#2e2e2f", weight: 800, align: "center", fill: "#e88d1f" });
  }
  return out;
}

// ── Drafts (kept in this browser) ────────────────────────────────────────────

const CURRENT_KEY = "lr-creator-current-v1";
const DRAFTS_KEY = "lr-creator-drafts-v1";

export interface Draft { id: string; name: string; savedAt: string; thumb: string | null; state: CreatorState }

/**
 * Saved work, brought up to date. "Image only" used to mean "no caption" and
 * could still carry words, which is how banners and email headers were made.
 * Those open as posts, so their words are still there.
 */
export function openState(saved: Partial<CreatorState>, isDraft = false): CreatorState {
  const state = { ...INITIAL_STATE, ...saved };
  if (state.mode !== "image" || saved.imageChosen !== undefined) return state;
  const wordy = ["web_banner", "email_header"].includes(state.contentType) || (isDraft && state.layers.some(l => l.kind === "text" && l.text));
  return { ...state, mode: wordy ? "post" : "image", imageChosen: false };
}

export function loadCurrent(): CreatorState | null {
  try {
    const raw = localStorage.getItem(CURRENT_KEY);
    if (!raw) return null;
    return openState(JSON.parse(raw) as Partial<CreatorState>);
  } catch { return null; }
}
export function saveCurrent(state: CreatorState): void {
  try { localStorage.setItem(CURRENT_KEY, JSON.stringify(state)); } catch { /* storage full or blocked: the page still works */ }
}
export function listDrafts(): Draft[] {
  try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) ?? "[]") as Draft[]; } catch { return []; }
}
/** The name a piece of work gets when nobody has typed one: its title or headline, else its idea, else its format and the date. */
export function defaultName(state: CreatorState, now = new Date()): string {
  // An image on its own is not named after post words that are not on show.
  const words = state.mode === "image" ? state.idea.trim() : state.copy?.title?.trim() || state.headline.trim() || state.copy?.headline?.trim() || state.idea.trim();
  if (words) { const w = words.charAt(0).toUpperCase() + words.slice(1); return w.length > 48 ? `${w.slice(0, 47).trimEnd()}…` : w; }
  const format = CONTENT_TYPES.find(c => c.id === state.contentType)?.label ?? "Image";
  return `${format}, ${now.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
}

export function saveDraft(state: CreatorState, id?: string): Draft {
  const drafts = listDrafts();
  const draft: Draft = {
    id: id ?? uid(),
    name: state.name.trim() || defaultName(state),
    savedAt: new Date().toISOString(),
    thumb: state.images[state.selected]?.url ?? null,
    state,
  };
  const next = [draft, ...drafts.filter(d => d.id !== draft.id)].slice(0, 30);
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  return draft;
}
export function deleteDraft(id: string): Draft[] {
  const next = listDrafts().filter(d => d.id !== id);
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  return next;
}

// ── Export ───────────────────────────────────────────────────────────────────

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("An image could not be loaded for export."));
    img.src = src;
  });
}

/** Break text into lines that fit a width, honouring typed line breaks. */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; }
      else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Draw the picture and every layer at the picture's own resolution and return a
 * PNG. The same fractions the on-screen canvas uses, so what was arranged is
 * what is exported.
 */
export async function renderComposite(background: string, layers: Layer[]): Promise<Blob> {
  const canvas = await drawComposite(background, layers);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("The image could not be exported."))), "image/png"));
}

/** A small copy of the picture, to measure it. */
export async function samplePicture(url: string, width = 160): Promise<ImageData> {
  const img = await loadImage(url);
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = Math.max(1, Math.round(width * (img.naturalHeight / img.naturalWidth)));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** The finished post as a small JPEG data address, for the score: enough to judge, quick to send. */
export async function compositeForScore(background: string, layers: Layer[], width = 900): Promise<string> {
  const full = await drawComposite(background, layers);
  const small = document.createElement("canvas");
  small.width = Math.min(width, full.width); small.height = Math.round(full.height * (small.width / full.width));
  small.getContext("2d")!.drawImage(full, 0, 0, small.width, small.height);
  return small.toDataURL("image/jpeg", 0.85);
}

async function drawComposite(background: string, layers: Layer[]): Promise<HTMLCanvasElement> {
  const bg = await loadImage(background);
  const W = bg.naturalWidth, H = bg.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot export images.");
  ctx.drawImage(bg, 0, 0, W, H);

  for (const l of layers) {
    const x = l.x * W, y = l.y * H, w = l.w * W;
    if (l.kind === "image" && l.src) {
      const img = await loadImage(l.src);
      const side = w;
      ctx.save();
      if (l.round) {
        ctx.beginPath(); ctx.arc(x + side / 2, y + side / 2, side / 2, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
        // Cover the circle, favouring the top of the picture, where a face is.
        const s = Math.max(side / img.naturalWidth, side / img.naturalHeight);
        ctx.drawImage(img, x + (side - img.naturalWidth * s) / 2, y, img.naturalWidth * s, img.naturalHeight * s);
      } else {
        ctx.drawImage(img, x, y, side, side * (img.naturalHeight / img.naturalWidth));
      }
      ctx.restore();
      continue;
    }
    if (l.kind !== "text" || !l.text) continue;
    const px = (l.size ?? 0.05) * H;
    const family = fontFamily(l.font);
    const weight = l.weight ?? 700;
    try { await document.fonts.load(`${weight} ${px}px ${family}`); } catch { /* falls back to a system font */ }
    ctx.font = `${weight} ${px}px ${family}`;
    ctx.textBaseline = "top";
    const padX = l.fill ? px * 0.9 : 0, padY = l.fill ? px * 0.55 : 0;
    const lines = wrapLines(ctx, l.text, w - padX * 2);
    const lineH = px * 1.2;
    if (l.fill) {
      const h = lines.length * lineH + padY * 2;
      const r = Math.min(h / 2, px * 1.4);
      ctx.fillStyle = l.fill;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
    }
    if (l.shade && !l.fill) {
      const soft = shadeCss(l.color ?? "#ffffff", l.shade);
      ctx.save();
      ctx.fillStyle = soft; ctx.shadowColor = soft; ctx.shadowBlur = px * 0.8;
      ctx.beginPath(); ctx.roundRect(x - px * 0.3, y - px * 0.1, w + px * 0.6, lines.length * lineH + px * 0.2, px * 0.3); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = l.color ?? "#ffffff";
    if (l.shadow && !l.fill) { ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = px * 0.35; ctx.shadowOffsetY = px * 0.04; }
    const align = l.align ?? "left";
    ctx.textAlign = align;
    const tx = align === "center" ? x + w / 2 : align === "right" ? x + w - padX : x + padX;
    lines.forEach((line, i) => ctx.fillText(line, tx, y + padY + i * lineH + px * 0.1));
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  }

  return canvas;
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "leaps-and-rebounds";
}

/** The post copy as plain text, for pasting or saving beside the image. */
export function copyAsText(copy: PostCopy): string {
  return [
    `Title: ${copy.title}`,
    "",
    copy.description,
    "",
    copy.hashtags.join(" "),
    "",
    `SEO keywords: ${copy.keywords.join(", ")}`,
    "",
    `On image: ${[copy.headline, copy.subline, copy.cta].filter(Boolean).join(" / ")}`,
  ].join("\n");
}
