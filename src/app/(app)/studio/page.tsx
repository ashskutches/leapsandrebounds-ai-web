"use client";
/**
 * /creator: Image & Post Creator.
 *
 * Seven steps, from a brief to a finished image or post:
 *
 *   1 Goal      what it is for, who it is for, where it runs, inspiration
 *   2 Look      the rebounder, the person, the scene, the colours
 *   3 Layout    where text sits, the words, the font
 *   4 Prompt    the scene, written for you; review, edit or regenerate
 *   5 Generate  the image and, for a post, the title, description and keywords
 *   6 Edit      text and avatars on a canvas: select, drag, undo, redo
 *   7 Finish    preview, save a draft, export; a modal for the final review
 *
 * Image Studio (Content → Create) is untouched and is what this is built on: the
 * same /admin/studio and /admin/generate endpoints, so the rebounder lock, the
 * reference sets and the avatars are shared. Nothing typed here can change the
 * product in the picture.
 *
 * Every input lives in one state object that is saved to this browser as it
 * changes, so Back, Next and a page reload all keep what was entered.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, ArrowLeft, ArrowRight, Check, Copy, Download, Eye, FileText, FolderOpen, ImageIcon, Loader2, Lock,
  PenLine, Plus, RefreshCw, Save, Sparkles, Trash2, Upload, UserRound, Wand2, X, Zap,
} from "lucide-react";
import CanvasEditor, { Composite } from "./CanvasEditor";
import { ProductCheck, ScorePanel, Tip, type Factor, type Score, type Suggestion } from "./ScorePanel";
import {
  BRAND_COLORS, CONTENT_TYPES, FONTS, INITIAL_STATE, OPTIONAL_STEPS, STEPS, TTL, api, cached, invalidate, postCached, aspectOf, copyAsText, deleteDraft, download, fontFamily, isRebounder,
  layersForLayout, listDrafts, loadCurrent, post, renderComposite, saveCurrent, saveDraft, shortTitle, sizeFor, slug,
  type Avatar, type CreatorState, type Draft, type GeneratedImage, type PostCopy, type ReferenceSet, type StudioOptions, type StudioProduct,
} from "./lib";

const COLOR_DOT: Record<string, string> = {
  white: "#f3f3f0", silver: "#c9ccd1", grey: "#8d9299", black: "#1d1d1f", gold: "#d8a93f", mint: "#bfe5c8",
  teal: "#6fd3cc", blue: "#3b82f6", green: "#22a35a", orange: "#f08a24", red: "#dc3b3b", pink: "#ee7fb1",
};
const SCENE_QUESTIONS = ["setting", "person", "light"];

function Field({ label, hint, tip, children }: { label: string; hint?: string; tip?: string; children: React.ReactNode }) {
  return (
    <div className="ic-field">
      <div className="ic-field-head"><span>{label}{tip && <Tip text={tip} />}</span>{hint && <small>{hint}</small>}</div>
      {children}
    </div>
  );
}

function Tile({ on, onClick, title, hint, children }: { on: boolean; onClick: () => void; title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <button type="button" className="tile" aria-pressed={on} onClick={onClick}>
      {children}
      <strong>{title}</strong>
      {hint && <small>{hint}</small>}
    </button>
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="link" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* clipboard blocked */ } }}>
      {done ? <Check size={16} /> : <Copy size={16} />} {done ? "Copied" : label}
    </button>
  );
}

/** A small diagram of where a layout puts text. */
function LayoutSketch({ box }: { box: { x: number; y: number; w: number } | null }) {
  return (
    <span className="ic-sketch">
      <i className="ic-sketch-subject" style={box && box.w < 0.5 ? (box.x < 0.3 ? { left: "56%" } : { left: "12%" }) : box && box.y > 0.6 ? { top: "14%" } : box && box.y < 0.2 ? { top: "44%" } : {}} />
      {box && <i className="ic-sketch-text" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%` }} />}
    </span>
  );
}

/** The page's outline while its lists load for the first time. Later visits come from the cache and skip it. */
function StudioSkeleton() {
  return (
    <div className="ic-wrap" aria-busy="true" aria-label="Loading Image Studio">
      <header className="page-head"><div><h1>Image Studio</h1><p>Getting your products, people and options ready.</p></div></header>
      <div className="skeleton" style={{ height: 112, marginBottom: 32, borderRadius: 20 }} />
      <div className="skeleton" style={{ height: 26, width: 260, marginBottom: 20 }} />
      <div className="ic-tiles is-small">{Array.from({ length: 7 }, (_, i) => <div key={i} className="skeleton" style={{ height: 128 }} />)}</div>
      <div className="skeleton" style={{ height: 46, marginTop: 32 }} />
    </div>
  );
}

/** Seconds since something started, for a wait long enough that people wonder whether it is stuck. */
function Elapsed({ running }: { running: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const t = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => { clearInterval(t); setSeconds(0); };
  }, [running]);
  return <>{seconds}s</>;
}

export default function CreatorPage() {
  const [s, setS] = useState<CreatorState>(INITIAL_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [options, setOptions] = useState<StudioOptions | null>(null);
  const [products, setProducts] = useState<StudioProduct[]>([]);
  const [sets, setSets] = useState<ReferenceSet[]>([]);
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [busy, setBusy] = useState<"" | "compose" | "generate" | "copy" | "inspiration" | "avatar" | "export">("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lock, setLock] = useState<{ references: number; prompt: string } | null>(null);
  const [showFull, setShowFull] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [draftId, setDraftId] = useState<string | undefined>();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [factors, setFactors] = useState<Factor[]>([]);
  const [scoring, setScoring] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [newAvatar, setNewAvatar] = useState("");
  const inspirationFile = useRef<HTMLInputElement>(null);
  const avatarFile = useRef<HTMLInputElement>(null);

  const set = useCallback((patch: Partial<CreatorState>) => setS(prev => ({ ...prev, ...patch })), []);
  const flash = (text: string) => { setToast(text); setTimeout(() => setToast(null), 2600); };

  // ── Load: saved work first, then the studio's options ──────────────────────
  useEffect(() => {
    const all = listDrafts();
    const wanted = new URLSearchParams(window.location.search).get("draft");
    const fromDashboard = wanted ? all.find(d => d.id === wanted) : undefined;
    const saved = fromDashboard?.state ?? loadCurrent();
    if (saved) setS({ ...INITIAL_STATE, ...saved });
    if (fromDashboard) setDraftId(fromDashboard.id);
    setDrafts(all);
    setHydrated(true);
    // The extra canvas fonts. Montserrat is already loaded by the app.
    const families = FONTS.map(f => f.google).filter(Boolean).map(g => `family=${g}`).join("&");
    if (!document.getElementById("ic-fonts")) {
      const link = document.createElement("link");
      link.id = "ic-fonts"; link.rel = "stylesheet";
      link.href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        // Read through the cache: the second visit to this page asks the API for nothing.
        const [opts, prods, rsets, avs] = await Promise.all([
          cached<StudioOptions>("/admin/studio/options", TTL.static),
          cached<{ products: StudioProduct[] }>("/admin/studio/products", TTL.list),
          cached<{ sets: ReferenceSet[] }>("/admin/studio/reference-sets", TTL.list),
          cached<{ avatars: Avatar[] }>("/admin/studio/avatars", TTL.list),
        ]);
        if (dead) return;
        setOptions(opts); setProducts(prods.products); setSets(rsets.sets); setAvatars(avs.avatars);
        setS(prev => {
          const firstSet = rsets.sets.find(x => x.image_count > 0);
          const firstProduct = prods.products.find(isRebounder) ?? prods.products[0];
          const pickStillThere = prev.pick && (prev.pick.kind === "set" ? rsets.sets.some(x => x.id === prev.pick!.id) : prods.products.some(x => x.product_id === prev.pick!.id));
          return {
            ...prev,
            model: prev.model || opts.default_model,
            pick: pickStillThere ? prev.pick : firstSet ? { kind: "set", id: firstSet.id } : firstProduct ? { kind: "product", id: firstProduct.product_id } : null,
          };
        });
      } catch (err) {
        if (!dead) setLoadError(err instanceof Error ? err.message : "Could not load the creator");
      }
    })();
    return () => { dead = true; };
  }, []);

  // Save as you go.
  useEffect(() => { if (hydrated) saveCurrent(s); }, [s, hydrated]);

  // ── Derived ────────────────────────────────────────────────────────────────
  const refSet = s.pick?.kind === "set" ? sets.find(x => x.id === s.pick!.id) ?? null : null;
  const product = s.pick?.kind === "product" ? products.find(x => x.product_id === s.pick!.id) ?? null : null;
  const avatar = avatars.find(a => a.id === s.avatarId) ?? null;
  const theme = options?.themes.find(t => t.id === s.themeId) ?? null;
  const layout = options?.layouts.find(l => l.id === s.layout);
  const size = options ? sizeFor(options.placements, s.placement) : "1024x1024";
  const aspect = aspectOf(size);
  const noPerson = s.answers.person === "none";
  const colors = refSet ? refSet.colors : product ? product.colors : [];
  const image = s.images[s.selected] ?? null;
  const isPost = s.mode === "post";
  const hasText = !!layout?.textBox;

  // A reference set is one frame colour per image, so one is always chosen.
  useEffect(() => { if (refSet && !refSet.colors.includes(s.color) && refSet.colors[0]) set({ color: refSet.colors[0] }); }, [refSet, s.color, set]);

  const brief = useMemo(() => ({ goal: s.goal, audience: s.audience, layout: s.layout, inspiration: s.inspiration }), [s.goal, s.audience, s.layout, s.inspiration]);
  const shotType = noPerson ? "packshot" : "lifestyle";
  const productFields = useMemo(() => ({
    ...(refSet ? { reference_set_id: refSet.id } : {}),
    ...(product ? { product_id: product.product_id } : {}),
    ...(s.color ? { color: s.color } : {}),
    ...(avatar && !noPerson ? { person_reference_url: avatar.image_url } : {}),
    ...(theme ? { color_theme: theme.description } : {}),
    shot_type: shotType, realism: true, full_product: true,
  }), [refSet, product, s.color, avatar, noPerson, theme, shotType]);

  // ── The scene: written from the choices until somebody edits it ────────────
  const compose = useCallback(async (polish: boolean) => {
    setBusy("compose"); setError(null);
    try {
      const body = { idea: s.idea, answers: s.answers, polish, brief, ...(s.avatarId ? { avatar_id: s.avatarId } : {}) };
      // The plain composition is the same for the same choices, so it is cached. A rewording is asked for fresh each time.
      const out = polish ? await post<{ scene: string }>("/admin/studio/compose", body) : await postCached<{ scene: string }>("/admin/studio/compose", body);
      set({ scene: out.scene, sceneEdited: false });
    } catch (err) { setError(err instanceof Error ? err.message : "Could not write the prompt"); }
    setBusy("");
  }, [s.idea, s.answers, s.avatarId, brief, set]);

  useEffect(() => {
    if (!options || s.sceneEdited || s.step !== 4) return;
    void compose(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.step, options]);

  // The rebounder lock, shown read-only on the prompt step.
  useEffect(() => {
    if (s.step !== 4 || !s.scene.trim() || !s.pick) { return; }
    const t = setTimeout(async () => {
      try {
        const out = await postCached<{ matched: boolean; prompt: string; references: unknown[] }>("/admin/generate/preview", { prompt: s.scene.trim(), ...productFields });
        setLock(out.matched ? { references: out.references.length, prompt: out.prompt } : null);
      } catch { setLock(null); }
    }, 600);
    return () => clearTimeout(t);
  }, [s.step, s.scene, s.pick, productFields]);

  // ── Step 5: the image, and the words for a post ────────────────────────────
  const writeCopy = useCallback(async (avoid?: string): Promise<PostCopy | null> => {
    try {
      const out = await post<{ copy: PostCopy }>("/admin/studio/post-copy", {
        brief, idea: s.idea, scene: s.scene, placement: s.placement,
        product: refSet?.name ?? (product ? shortTitle(product.title) : ""), ...(avoid ? { avoid } : {}),
      });
      return out.copy;
    } catch { return null; }
  }, [brief, s.idea, s.scene, s.placement, refSet, product]);

  const generate = async (sceneOverride?: string, opts: { keepBefore?: boolean } = {}) => {
    const scene = (sceneOverride ?? s.scene).trim();
    if (!scene || !s.pick || busy === "generate") return;
    setBusy("generate"); setError(null);
    try {
      const [img, copy] = await Promise.all([
        post<{ url: string; variants?: { url: string; accuracy?: { score?: number; verdict?: string; issues?: string[] } | null }[] }>("/admin/generate/image", {
          prompt: scene, engine: "gpt-image-2", size, resolution: "1K", count: s.drafts, ...productFields,
        }),
        isPost && !s.copy ? writeCopy() : Promise.resolve(s.copy),
      ]);
      const made: GeneratedImage[] = (img.variants?.length ? img.variants : [{ url: img.url, accuracy: null }])
        .map(v => ({ url: v.url, score: v.accuracy?.score ?? null, verdict: v.accuracy?.verdict ?? null, issues: v.accuracy?.issues ?? null }));
      invalidate("/admin/studio/summary"); // the dashboard's figures and recent images now include this one
      const images = [...made, ...s.images].slice(0, 12);
      // The words on the image: what was typed in step 3 wins; otherwise the written copy fills in.
      const words = {
        headline: s.headline || copy?.headline || "",
        subline: s.subline || copy?.subline || "",
        cta: s.cta || (isPost ? copy?.cta ?? "" : ""),
      };
      const layers = s.layers.length ? s.layers : layersForLayout(layout, words, { font: s.font, color: s.accent, aspect, withCta: isPost });
      const finalCopy = copy ?? s.copy;
      set({ images, selected: 0, copy: finalCopy, layers, headline: words.headline, subline: words.subline, cta: words.cta, reached: 7, confidenceBefore: opts.keepBefore ? s.confidence?.score ?? null : null, confidence: null, ...(sceneOverride ? { scene } : {}) });
      setBusy("");
      // Score what was just made, so the number is there without asking for it.
      if (made[0]) void runScore({ image: made[0], copy: finalCopy, layers, scene });
      return;
    } catch (err) { setError(err instanceof Error ? err.message : "The image could not be generated"); }
    setBusy("");
  };

  // ── Confidence score ───────────────────────────────────────────────────────
  const runScore = async (over: { image?: GeneratedImage; copy?: PostCopy | null; layers?: CreatorState["layers"]; scene?: string } = {}) => {
    const img = over.image ?? image;
    if (!img) return;
    const copy = over.copy !== undefined ? over.copy : s.copy;
    const layers = over.layers ?? s.layers;
    setScoring(true);
    try {
      const out = await post<{ score: Score; factors: Factor[] }>("/admin/studio/score", {
        image_url: img.url, product_check: img.score, image_only: !isPost, copy: isPost ? copy : null,
        brief, placement: s.placement, idea: s.idea, scene: over.scene ?? s.scene,
        on_image: layers.filter(l => l.kind === "text" && l.text).map(l => l.text),
      });
      setFactors(out.factors);
      set({ confidence: out.score });
    } catch (err) { setError(err instanceof Error ? err.message : "The score could not be worked out"); }
    setScoring(false);
  };

  /**
   * Carry out one suggestion, then score again. A text change is rewritten on
   * the server and dropped into the copy; if it is one of the words on the
   * image, the matching text layer is updated too. An image change adds one
   * sentence to the scene and makes a new image.
   */
  const applySuggestion = async (sg: Suggestion) => {
    if (applying) return;
    setApplying(sg.id); setError(null);
    try {
      const out = await post<{ field: string; copy?: PostCopy; scene_addition?: string }>("/admin/studio/improve", {
        field: sg.field, change: sg.change, problem: sg.problem, copy: s.copy, brief, placement: s.placement, idea: s.idea, scene: s.scene,
      });
      if (out.scene_addition) {
        const scene = `${s.scene.trim()} ${out.scene_addition}`;
        set({ scene, sceneEdited: true });
        setApplying(null);
        await generate(scene, { keepBefore: true });
        flash("New image made from the suggestion");
        return;
      }
      if (out.copy) {
        const before = s.copy;
        const onImage = (["headline", "subline", "cta"] as const).find(f => f === sg.field);
        const layers = onImage && before
          ? s.layers.map(l => (l.kind === "text" && l.text === before[onImage] ? { ...l, text: out.copy![onImage] } : l))
          : s.layers;
        set({ copy: out.copy, layers, confidenceBefore: s.confidence?.score ?? null, ...(onImage ? { [onImage]: out.copy[onImage] } : {}) });
        flash(`${sg.field === "cta" ? "Button" : sg.field.charAt(0).toUpperCase() + sg.field.slice(1)} updated`);
        await runScore({ copy: out.copy, layers });
      }
    } catch (err) { setError(err instanceof Error ? err.message : "That change could not be made"); }
    setApplying(null);
  };

  /**
   * The short way through: write the prompt from whatever is chosen (the
   * defaults, if nothing was touched) and generate straight away. Every step in
   * between has a default, so skipping them is a real path, not a shortcut that
   * produces something worse. The steps are still there to refine afterwards.
   */
  const quickCreate = async () => {
    if (!s.pick || busy) return;
    setBusy("compose"); setError(null);
    let scene = s.sceneEdited ? s.scene : "";
    if (!scene.trim()) {
      try {
        const out = await postCached<{ scene: string }>("/admin/studio/compose", {
          idea: s.idea, answers: s.answers, polish: false, brief, ...(s.avatarId ? { avatar_id: s.avatarId } : {}),
        });
        scene = out.scene;
      } catch (err) { setError(err instanceof Error ? err.message : "Could not write the prompt"); setBusy(""); return; }
    }
    set({ scene, step: 5, reached: Math.max(s.reached, 5) });
    setBusy("");
    await generate(scene);
  };

  const rewriteCopy = async () => {
    setBusy("copy");
    const copy = await writeCopy(s.copy?.headline);
    if (copy) set({ copy }); else setError("The copy could not be rewritten. Try again.");
    setBusy("");
  };

  /** Rebuild the text layers from the layout and the current words. Replaces what is on the canvas. */
  const resetLayers = () => {
    set({ layers: layersForLayout(layout, { headline: s.headline, subline: s.subline, cta: s.cta }, { font: s.font, color: s.accent, aspect, withCta: isPost }) });
    flash("Text reset from your layout");
  };

  // ── Inspiration and avatars ────────────────────────────────────────────────
  const readInspiration = async (file: File) => {
    setBusy("inspiration"); setError(null);
    try {
      const form = new FormData(); form.append("file", file);
      const out = await api<{ note: string }>("/admin/studio/inspiration", { method: "POST", body: form });
      set({ inspiration: [s.inspiration.trim(), out.note].filter(Boolean).join(" ").slice(0, 400) });
    } catch (err) { setError(err instanceof Error ? err.message : "That image could not be read"); }
    setBusy("");
  };

  const makeAvatar = async () => {
    if (!newAvatar.trim() || busy) return;
    setBusy("avatar"); setError(null);
    try {
      const out = await post<{ avatar: Avatar }>("/admin/studio/avatars/generate", { description: newAvatar });
      setAvatars(prev => [out.avatar, ...prev]); invalidate("/admin/studio/avatars"); set({ avatarId: out.avatar.id }); setNewAvatar("");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not make the avatar"); }
    setBusy("");
  };
  const uploadAvatar = async (file: File) => {
    setBusy("avatar"); setError(null);
    try {
      const form = new FormData();
      form.append("file", file); form.append("name", file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 40));
      form.append("description", newAvatar.trim() || "the person in the reference image");
      const out = await api<{ avatar: Avatar }>("/admin/studio/avatars/upload", { method: "POST", body: form });
      setAvatars(prev => [out.avatar, ...prev]); invalidate("/admin/studio/avatars"); set({ avatarId: out.avatar.id });
    } catch (err) { setError(err instanceof Error ? err.message : "Upload failed"); }
    setBusy("");
  };

  // ── Drafts and export ──────────────────────────────────────────────────────
  const doSaveDraft = () => {
    const d = saveDraft(s, draftId);
    setDraftId(d.id); setDrafts(listDrafts()); flash(`Draft saved: ${d.name}`);
  };
  const openDraft = (d: Draft) => { setS({ ...INITIAL_STATE, ...d.state }); setDraftId(d.id); setDraftsOpen(false); flash(`Opened: ${d.name}`); };
  const startNew = () => {
    setS({ ...INITIAL_STATE, model: options?.default_model ?? "", pick: s.pick, color: s.color });
    setDraftId(undefined); setLock(null); setError(null); flash("Started a new one");
  };

  const exportName = slug(s.name || s.headline || s.copy?.title || s.idea || "leaps-and-rebounds");
  const exportImage = async () => {
    if (!image) return;
    setBusy("export"); setError(null);
    try { download(await renderComposite(image.url, s.layers), `${exportName}.png`); flash("Image downloaded"); }
    catch (err) { setError(err instanceof Error ? err.message : "The image could not be exported"); }
    setBusy("");
  };
  const exportCopy = () => {
    if (!s.copy) return;
    download(new Blob([copyAsText(s.copy)], { type: "text/plain" }), `${exportName}.txt`); flash("Copy downloaded");
  };

  // ── Navigation ─────────────────────────────────────────────────────────────
  /** Why a step cannot be opened yet, or null when it can. */
  const blocked = (n: number): string | null => {
    if (n >= 3 && !s.pick) return "Choose a rebounder first.";
    if (n >= 5 && !s.scene.trim()) return "The prompt is empty. Write or regenerate it first.";
    if (n >= 6 && !image) return "Generate an image first.";
    return null;
  };
  const go = (n: number) => {
    const why = blocked(n);
    if (why) { setError(why); return; }
    setError(null);
    set({ step: n, reached: Math.max(s.reached, n) });
    document.querySelector(".ic-steps")?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  if (loadError) return <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>Image Studio could not load: {loadError}</span></div>;
  if (!options) return <StudioSkeleton />;

  const step = STEPS[s.step - 1]!;
  const questions = options.questions.filter(q => SCENE_QUESTIONS.includes(q.id));
  const rebounders = products.filter(isRebounder);

  return (
    <div className="ic-wrap">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <header className="page-head">
        <div>
          <h1>Image Studio</h1>
          <p>Make a product photo or a finished post. The rebounder is copied from real reference photos, so it always looks right.</p>
        </div>
        <div className="ic-head-actions">
          <div className="ic-pop">
            <button type="button" className="btn btn-sm" onClick={() => setDraftsOpen(v => !v)} aria-expanded={draftsOpen}><FolderOpen size={16} /> Drafts{drafts.length ? ` (${drafts.length})` : ""}</button>
            {draftsOpen && (
              <div className="ic-drafts">
                {drafts.length === 0 && <p>No drafts yet. Save one from any step.</p>}
                {drafts.map(d => (
                  <div key={d.id} className="ic-draft">
                    <button type="button" onClick={() => openDraft(d)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {d.thumb ? <img src={d.thumb} alt="" /> : <span />}
                      <span><strong>{d.name}</strong><small>{new Date(d.savedAt).toLocaleString()} · step {d.state.step}</small></span>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Delete draft ${d.name}`} onClick={() => setDrafts(deleteDraft(d.id))}><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="btn btn-sm" onClick={doSaveDraft} data-tip="Keeps everything on this page in this browser, so you can come back to it." data-tip-side="bottom"><Save size={16} /> Save draft</button>
          <button type="button" className="btn btn-sm" onClick={startNew} data-tip="Clears the page and starts again. Saved drafts are kept." data-tip-side="bottom"><Plus size={16} /> New</button>
        </div>
      </header>

      {/* ── Stepper ───────────────────────────────────────────────────────── */}
      <div className="ic-layout">
      <ol className="ic-steps" aria-label="Steps">
        {STEPS.map(st => {
          const state = st.n === s.step ? "is-current" : st.n < s.step ? "is-done" : "";
          const why = blocked(st.n);
          return (
            <li key={st.n}>
              <button type="button" className={`ic-step ${state}`} onClick={() => go(st.n)} aria-current={st.n === s.step ? "step" : undefined}
                data-locked={why ? "true" : undefined} data-tip={why ?? undefined} data-tip-side="right">
                <span className="ic-step-n">{st.n < s.step ? <Check size={14} /> : st.n}</span>
                <span className="ic-step-text">
                  <span className="ic-step-label">{st.label}{OPTIONAL_STEPS.includes(st.n) && <span className="tag">Optional</span>}</span>
                  <span className="ic-step-help">{st.help}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <main className="ic">
        <div className="ic-panel-head">
          <span>Step {s.step} of {STEPS.length}</span>
          <h2>{step.title}</h2>
          <p>{step.intro}</p>
        </div>

        {error && (
          <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{error}</span><button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X size={16} /></button></div>
        )}

        {/* 1 ── Goal ───────────────────────────────────────────────────────── */}
        {s.step === 1 && (
          <div className="ic-body">
            <Field label="Content type" hint="Sets the shape and layout for you." tip="Each type picks the right shape for where it will run and a layout that suits it. You can change both in the optional steps.">
              <div className="ic-tiles is-small">
                {CONTENT_TYPES.map(c => {
                  const p = options.placements.find(x => x.id === c.placement);
                  return (
                    <Tile key={c.id} on={s.contentType === c.id} title={c.label} hint={c.hint}
                      onClick={() => set({ contentType: c.id, mode: c.mode, placement: c.placement, layout: c.layout, goal: c.goal, layers: [], sceneEdited: false })}>
                      <span className="ic-shape"><i style={{ aspectRatio: String(aspectOf(p?.size ?? "1024x1024")), ...(aspectOf(p?.size ?? "1024x1024") >= 1 ? { width: 26 } : { height: 26 }) }} /></span>
                    </Tile>
                  );
                })}
              </div>
            </Field>
            <Field label="What you need" tip="A post also gets a title, description, SEO keywords and hashtags, written to match the image.">
              <div className="seg" role="group" aria-label="What you need">
                <button type="button" aria-pressed={s.mode === "post"} onClick={() => set({ mode: "post" })}><FileText size={16} /> Image and post copy</button>
                <button type="button" aria-pressed={s.mode === "image"} onClick={() => set({ mode: "image" })}><ImageIcon size={16} /> Image only</button>
              </div>
            </Field>
            <Field label="Your idea" hint="Optional. One line is enough.">
              <input className="input" value={s.idea} maxLength={600} onChange={e => set({ idea: e.target.value, sceneEdited: false })} placeholder="e.g. a quick bounce before the school run" />
            </Field>
            <div className="ic-quick">
              <div>
                <strong>That is all you need.</strong>
                <p>Quick create uses sensible defaults for everything else and makes the image{isPost ? " and the post copy" : ""} now. Or go through the steps to choose the person, colours, layout and prompt yourself.</p>
              </div>
              <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => void quickCreate()} disabled={!!busy || !s.pick}>
                {busy === "compose" || busy === "generate" ? <><Loader2 size={15} className="spin" /> Working…</> : <><Zap size={15} /> Quick create</>}
              </button>
            </div>
            <details className="ic-more" open={s.reached > 1 ? undefined : false}>
              <summary>More detail (optional): goal, audience, placement, inspiration</summary>
              <div className="ic-body is-inner">
            <Field label="Goal" hint="What should this image do?">
              <div className="ic-tiles">{options.goals.map(g => <Tile key={g.id} on={s.goal === g.id} onClick={() => set({ goal: g.id })} title={g.label} hint={g.hint} />)}</div>
            </Field>
            <Field label="Audience" hint="Who is it for?">
              <div className="ic-tiles">{options.audiences.map(a => <Tile key={a.id} on={s.audience === a.id} onClick={() => set({ audience: a.id })} title={a.label} hint={a.hint} />)}</div>
            </Field>
            <Field label="Placement" hint="Where will it run? This sets the shape.">
              <div className="ic-tiles is-small">
                {options.placements.map(p => (
                  <Tile key={p.id} on={s.placement === p.id} onClick={() => set({ placement: p.id })} title={p.label} hint={p.hint}>
                    <span className="ic-shape"><i style={{ aspectRatio: String(aspectOf(p.size)), ...(aspectOf(p.size) >= 1 ? { width: 26 } : { height: 26 }) }} /></span>
                  </Tile>
                ))}
              </div>
            </Field>
            <Field label="Inspiration" hint="Optional. Describe a look you like, or upload a picture and it is turned into a short style note.">
              <textarea className="input" rows={2} value={s.inspiration} maxLength={400} onChange={e => set({ inspiration: e.target.value })}
                placeholder="e.g. airy Scandinavian living room, soft morning light, muted colours" />
              <div className="ic-inline">
                <button type="button" className="btn" onClick={() => inspirationFile.current?.click()} disabled={busy === "inspiration"}>
                  {busy === "inspiration" ? <><Loader2 size={16} className="spin" /> Reading the picture…</> : <><Upload size={16} /> Add an inspiration picture</>}
                </button>
                <small>Only its mood and composition are used. The picture itself is never sent to the image model.</small>
                <input ref={inspirationFile} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void readInspiration(f); e.target.value = ""; }} />
              </div>
            </Field>
              </div>
            </details>
          </div>
        )}

        {/* 2 ── Look ───────────────────────────────────────────────────────── */}
        {s.step === 2 && (
          <div className="ic-body">
            <Field label="Rebounder" hint="Copied from these reference photos." tip="The image model is shown these photos and told to keep the rebounder exactly as it is: legs, frame, mat and wordmark. Pick the set whose photos match the product you want.">
              <div className="ic-cards">
                {sets.filter(x => x.image_count > 0).map(x => {
                  const on = s.pick?.kind === "set" && s.pick.id === x.id;
                  return (
                    <button key={x.id} type="button" className="ic-card" aria-pressed={on} onClick={() => set({ pick: { kind: "set", id: x.id }, color: "" })}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <span>{x.thumbnail && <img src={x.thumbnail} alt="" loading="lazy" />}</span>
                      <strong>{x.name}</strong><small>{x.image_count} photos · exact legs</small>
                    </button>
                  );
                })}
                {(rebounders.length ? rebounders : products).map(p => {
                  const on = s.pick?.kind === "product" && s.pick.id === p.product_id;
                  return (
                    <button key={p.product_id} type="button" className="ic-card" aria-pressed={on} onClick={() => set({ pick: { kind: "product", id: p.product_id }, color: "" })}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <span>{p.thumbnail && <img src={p.thumbnail} alt="" loading="lazy" />}</span>
                      <strong>{shortTitle(p.title)}</strong><small>{p.units !== null ? `${p.units.toLocaleString()} sold in 90 days` : `${p.ref_count} photos`}</small>
                    </button>
                  );
                })}
              </div>
              {colors.length > 0 && (
                <div className="ic-chips">
                  {!refSet && <button type="button" className="chip" onClick={() => set({ color: "" })}>Any colour</button>}
                  {colors.map(c => (
                    <button key={c} type="button" className="chip is-dot" aria-pressed={s.color === c} onClick={() => set({ color: c })}>
                      <i style={{ background: COLOR_DOT[c] ?? "#888" }} />{c}
                    </button>
                  ))}
                </div>
              )}
              {refSet && (
                <div className="ic-thumbs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {refSet.images.filter(i => !s.color || i.color === s.color).slice(0, 6).map(i => <img key={i.id} src={i.url} alt={i.view.replace(/_/g, " ")} loading="lazy" />)}
                </div>
              )}
            </Field>

            <Field label="Person" hint="Pick someone, or leave it open." tip="A saved person keeps the same face across images. With Anyone, a new person is made each time.">
              <div className="ic-avatars">
                <button type="button" className="ic-avatar" aria-pressed={!s.avatarId} onClick={() => set({ avatarId: "" })}><span><UserRound size={20} /></span><small>Anyone</small></button>
                {avatars.map(a => (
                  <button key={a.id} type="button" className="ic-avatar" aria-pressed={a.id === s.avatarId} title={a.description} onClick={() => set({ avatarId: a.id })}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.image_url} alt={a.description} loading="lazy" /><small>{a.name}</small>
                  </button>
                ))}
              </div>
              <div className="ic-inline">
                <input className="input" value={newAvatar} maxLength={220} onChange={e => setNewAvatar(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void makeAvatar(); }}
                  placeholder="New person, e.g. a woman in her 50s with short grey hair" aria-label="Describe a new avatar" />
                <button type="button" className="btn" onClick={() => void makeAvatar()} disabled={!newAvatar.trim() || busy === "avatar"}>{busy === "avatar" ? <><Loader2 size={16} className="spin" /> Making…</> : "Generate"}</button>
                <button type="button" className="btn" onClick={() => avatarFile.current?.click()} disabled={busy === "avatar"}><Upload size={16} /> Upload</button>
                <input ref={avatarFile} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); e.target.value = ""; }} />
              </div>
            </Field>

            <Field label="Scene" hint="Where, what is happening, and the light.">
              <div className="ic-qs">
                {questions.map(q => (
                  <div key={q.id} className="ic-q">
                    <span>{q.label}</span>
                    <div className="ic-chips">
                      {q.options.map(o => (
                        <button key={o.id} type="button" className="chip" aria-pressed={s.answers[q.id] === o.id}
                          onClick={() => set({ answers: { ...s.answers, [q.id]: o.id }, sceneEdited: false })}>{o.label}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Field>

            <Field label="Colour theme" hint="For the room, clothes and light." tip="The theme never changes the rebounder, which keeps the colours in its reference photos.">
              <div className="ic-chips">
                <button type="button" className="chip is-theme" onClick={() => set({ themeId: "" })}><b className="is-none" />Natural</button>
                {options.themes.map(t => (
                  <button key={t.id} type="button" className="chip is-theme" aria-pressed={s.themeId === t.id} title={t.description} onClick={() => set({ themeId: t.id })}>
                    <b>{t.swatches.map(c => <i key={c} style={{ background: c }} />)}</b>{t.name}
                  </button>
                ))}
              </div>
            </Field>
          </div>
        )}

        {/* 3 ── Layout ─────────────────────────────────────────────────────── */}
        {s.step === 3 && (
          <div className="ic-body">
            <Field label="Layout" hint="Where the words sit." tip="The picture is composed to leave this area clear. The model does not always manage it, and you can move the words on the canvas afterwards.">
              <div className="ic-tiles is-small">
                {options.layouts.map(l => (
                  <Tile key={l.id} on={s.layout === l.id} onClick={() => set({ layout: l.id, layers: [], sceneEdited: false })} title={l.label} hint={l.hint}><LayoutSketch box={l.textBox} /></Tile>
                ))}
              </div>
            </Field>
            {hasText ? (
              <>
                <Field label="Text" hint={isPost ? "Leave any of these empty and it is written for you when you generate." : "Leave empty for no text of that kind."}>
                  <div className="ic-grid2">
                    <label className="ic-label">Headline<input className="input" value={s.headline} maxLength={60} onChange={e => set({ headline: e.target.value, layers: [] })} placeholder="e.g. Ten minutes, your way" /></label>
                    <label className="ic-label">Supporting line<input className="input" value={s.subline} maxLength={110} onChange={e => set({ subline: e.target.value, layers: [] })} placeholder="e.g. Low impact movement at home" /></label>
                    {isPost && <label className="ic-label">Button<input className="input" value={s.cta} maxLength={30} onChange={e => set({ cta: e.target.value, layers: [] })} placeholder="e.g. Shop rebounders" /></label>}
                  </div>
                </Field>
                <Field label="Font family">
                  <div className="ic-tiles is-small">
                    {FONTS.map(f => (
                      <button key={f.id} type="button" className="tile is-font" aria-pressed={s.font === f.id} onClick={() => set({ font: f.id, layers: s.layers.map(l => (l.kind === "text" ? { ...l, font: f.id } : l)) })}>
                        <span style={{ fontFamily: fontFamily(f.id) }}>Bounce</span><small>{f.label}</small>
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="Text colour">
                  <div className="ic-swatches">
                    {BRAND_COLORS.map(c => <button key={c.id} type="button" title={c.name} aria-label={c.name} aria-pressed={s.accent === c.hex} className={s.accent === c.hex ? "is-on" : ""} style={{ background: c.hex }} onClick={() => set({ accent: c.hex, layers: [] })} />)}
                  </div>
                </Field>
              </>
            ) : (
              <p className="ic-note">Image only: no text is placed on the picture. You can still add text on the canvas in step 6.</p>
            )}
          </div>
        )}

        {/* 4 ── Prompt ─────────────────────────────────────────────────────── */}
        {s.step === 4 && (
          <div className="ic-body">
            <Field label="Prompt" hint="Written from steps 1 to 3. Edit it freely: it describes the scene only.">
              <textarea className="input ic-prompt" rows={8} value={s.scene} onChange={e => set({ scene: e.target.value, sceneEdited: true })} placeholder="Writing your prompt…" />
              <div className="ic-inline">
                <button type="button" className="btn" onClick={() => void compose(true)} disabled={busy === "compose"}>{busy === "compose" ? <Loader2 size={16} className="spin" /> : <Wand2 size={16} />} Regenerate in natural language</button>
                <button type="button" className="btn" onClick={() => void compose(false)} disabled={busy === "compose"}><RefreshCw size={16} /> Reset from my choices</button>
                {s.sceneEdited && <small>Edited by you. It stays as written until you regenerate or reset it.</small>}
              </div>
            </Field>
            <div className={`ic-lock${lock ? " is-set" : ""}`}>
              <Lock size={16} />
              <div>
                <strong>{lock ? `Rebounder locked to ${lock.references} reference photo${lock.references === 1 ? "" : "s"}` : "The rebounder is locked to its reference photos"}</strong>
                <p>Legs, frame, mat and wordmark are added by the system on every image and cannot be changed by this prompt. The whole rebounder is always kept in frame.</p>
                {lock && <button type="button" className="link" onClick={() => setShowFull(v => !v)}>{showFull ? "Hide" : "Show"} the full prompt sent to the model</button>}
                {lock && showFull && <pre>{lock.prompt}</pre>}
              </div>
            </div>
          </div>
        )}

        {/* 5 ── Generate ───────────────────────────────────────────────────── */}
        {s.step === 5 && (
          <div className="ic-body">
            <div className="ic-gen">
              <div className="ic-gen-main">
                {busy === "generate" ? (
                  <div className="ic-placeholder" style={{ aspectRatio: String(aspect) }}><Loader2 size={22} className="spin" /><strong>Generating{isPost && !s.copy ? " the image and the copy" : ""}…</strong><small>Usually about a minute. <Elapsed running={busy === "generate"} /> so far.</small><div className="ic-progress" aria-hidden="true"><i /></div></div>
                ) : image ? (
                  <div className="ic-result" style={{ aspectRatio: String(aspect) }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image.url} alt="Generated" />
                    <div className="ic-result-check"><ProductCheck score={image.score} verdict={image.verdict} issues={image.issues} /></div>
                  </div>
                ) : (
                  <div className="ic-placeholder" style={{ aspectRatio: String(aspect) }}><ImageIcon size={24} /><strong>Nothing generated yet</strong><small>{options.placements.find(p => p.id === s.placement)?.label} · {size.replace("x", " × ")}</small></div>
                )}
                {s.images.length > 1 && (
                  <div className="ic-thumbs is-pick">
                    {s.images.map((im, i) => (
                      <button key={im.url} type="button" className={i === s.selected ? "is-on" : ""} aria-pressed={i === s.selected} onClick={() => set({ selected: i })}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={im.url} alt={`Option ${i + 1}`} />
                      </button>
                    ))}
                  </div>
                )}
                {image && busy !== "generate" && (
                  )}
              </div>
              <div className="ic-gen-side">
                <label className="ic-label"><span>How many to make <Tip text="Make up to three versions of the same idea and keep the one you like. Each one is a separate paid generation." /></span>
                  <select className="input" value={s.drafts} onChange={e => set({ drafts: Number(e.target.value) })}>{[1, 2, 3].map(n => <option key={n} value={n}>{n === 1 ? "1 image" : `${n} versions`}</option>)}</select>
                </label>
                <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => void generate()} disabled={busy === "generate" || !s.scene.trim()}>
                  {busy === "generate" ? <><Loader2 size={15} className="spin" /> Generating…</> : <><Sparkles size={15} /> {image ? "Generate again" : isPost ? "Generate image and copy" : "Generate image"}</>}
                </button>
                <small className="ic-cost">Made with GPT Image 2. Each image is a paid generation and is saved to the library.</small>

                {isPost && s.copy && (
                  <div className="ic-copy">
                    <div className="ic-copy-head"><strong>Post copy</strong>
                      <button type="button" className="link" onClick={() => void rewriteCopy()} disabled={busy === "copy"}>{busy === "copy" ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />} Rewrite</button>
                    </div>
                    <label className="ic-label">Title<input className="input" value={s.copy.title} maxLength={70} onChange={e => set({ copy: { ...s.copy!, title: e.target.value }, confidence: null })} /></label>
                    <label className="ic-label">Description<textarea className="input" rows={4} value={s.copy.description} maxLength={320} onChange={e => set({ copy: { ...s.copy!, description: e.target.value }, confidence: null })} /></label>
                    <label className="ic-label">SEO keywords<input className="input" value={s.copy.keywords.join(", ")} onChange={e => set({ copy: { ...s.copy!, keywords: e.target.value.split(",").map(k => k.trim()).filter(Boolean) } })} /></label>
                    <label className="ic-label">Hashtags<input className="input" value={s.copy.hashtags.join(" ")} onChange={e => set({ copy: { ...s.copy!, hashtags: e.target.value.split(/\s+/).filter(Boolean) } })} /></label>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 6 ── Edit ───────────────────────────────────────────────────────── */}
        {s.step === 6 && image && (
          <div className="ic-body">
            <CanvasEditor background={image.url} aspect={aspect} layers={s.layers} onChange={layers => set({ layers })} avatars={avatars} defaultFont={s.font} />
            <div className="ic-inline">
              <button type="button" className="btn" onClick={resetLayers}><RefreshCw size={16} /> Reset text from my layout</button>
              <small>Text is laid over the picture, so it stays sharp, editable and spelled the way you typed it.</small>
            </div>
          </div>
        )}

        {/* 7 ── Finish ─────────────────────────────────────────────────────── */}
        {s.step === 7 && image && (
          <div className="ic-body">
            <div className="ic-gen">
              <div className="ic-gen-main">
                <Composite background={image.url} layers={s.layers} aspect={aspect} />
                <ScorePanel score={s.confidence} previous={s.confidenceBefore} factors={factors} busy={scoring} applying={applying} onScore={() => void runScore()} onApply={sg => void applySuggestion(sg)} />
              </div>
              <div className="ic-gen-side">
                <label className="ic-label">Name<input className="input" value={s.name} maxLength={60} onChange={e => set({ name: e.target.value })} placeholder={s.headline || "Give it a name"} /></label>
                <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => setReviewOpen(true)}><Eye size={15} /> Final review</button>
                <ScorePanel score={s.confidence} previous={s.confidenceBefore} factors={factors} busy={scoring} applying={applying} onScore={() => void runScore()} onApply={sg => void applySuggestion(sg)} />
                <div className="ic-stack">
                  <button type="button" className="btn" onClick={() => void exportImage()} disabled={busy === "export"}>{busy === "export" ? <Loader2 size={16} className="spin" /> : <Download size={16} />} Export image (PNG)</button>
                  {isPost && s.copy && <button type="button" className="btn" onClick={exportCopy}><FileText size={16} /> Export copy (text)</button>}
                  <button type="button" className="btn" onClick={doSaveDraft}><Save size={16} /> Save draft</button>
                </div>
                {isPost && s.copy && (
                  <div className="ic-copy is-read">
                    <div className="ic-copy-head"><strong>{s.copy.title}</strong><CopyButton text={copyAsText(s.copy)} label="Copy all" /></div>
                    <p>{s.copy.description}</p>
                    <p className="ic-tags">{s.copy.hashtags.join(" ")}</p>
                    <p className="ic-keys"><span>SEO keywords</span>{s.copy.keywords.join(", ")}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Back / Next ─────────────────────────────────────────────────── */}
        <footer className="ic-nav">
          <button type="button" className="btn" onClick={() => go(s.step - 1)} disabled={s.step === 1}><ArrowLeft size={16} /> Back</button>
          <span className="ic-saved"><Check size={16} /> Saved in this browser as you go</span>
          {s.step < 5 && !image && (
            <button type="button" className="btn" onClick={() => void quickCreate()} disabled={!!busy || !s.pick} title="Use defaults for the remaining steps and generate now">
              <Zap size={16} /> Skip to generate
            </button>
          )}
          {s.step < STEPS.length ? (
            <button type="button" className="btn btn-primary" onClick={() => go(s.step + 1)} disabled={!!blocked(s.step + 1)} title={blocked(s.step + 1) ?? undefined}>
              {s.step === 5 && !image ? "Generate first" : `Next: ${STEPS[s.step]!.label}`} <ArrowRight size={16} />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => setReviewOpen(true)}><Eye size={16} /> Final review</button>
          )}
        </footer>
      </main>
      </div>

      {/* ── Final review modal ────────────────────────────────────────────── */}
      {reviewOpen && image && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Final review" onClick={() => setReviewOpen(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <header className="modal-head"><h3>Final review</h3><button type="button" className="icon-btn" onClick={() => setReviewOpen(false)} aria-label="Close"><X size={18} /></button></header>
            <div className="modal-body ic-modal-body">
              <div className="ic-modal-img"><Composite background={image.url} layers={s.layers} aspect={aspect} /></div>
              <div className="ic-modal-side">
                <ul className="ic-checks">
                  <li className={image.verdict === "pass" ? "is-ok" : image.score === null ? "" : "is-warn"}>
                    {image.score === null ? "Product check did not run. Look at the legs and the wordmark yourself." : `Product check ${image.score}/100${image.verdict === "pass" ? "" : ". Compare the rebounder with its reference photos."}`}
                  </li>
                  <li className="is-ok">{options.placements.find(p => p.id === s.placement)?.label}, {size.replace("x", " × ")}</li>
                  <li className={s.layers.some(l => l.kind === "text") ? "is-ok" : ""}>{s.layers.filter(l => l.kind === "text").length} text layer{s.layers.filter(l => l.kind === "text").length === 1 ? "" : "s"} on the image</li>
                  <li className={s.confidence ? (s.confidence.score >= 70 ? "is-ok" : "is-warn") : ""}>{s.confidence ? `Confidence ${s.confidence.score} out of 100` : "Not scored yet"}</li>
                  {isPost && <li className={s.copy ? "is-ok" : "is-warn"}>{s.copy ? "Title, description and SEO keywords written" : "No post copy yet. Generate it in step 5."}</li>}
                </ul>
                {isPost && s.copy && (
                  <div className="ic-copy is-read">
                    <strong>{s.copy.title}</strong>
                    <p>{s.copy.description}</p>
                    <p className="ic-tags">{s.copy.hashtags.join(" ")}</p>
                    <p className="ic-keys"><span>SEO keywords</span>{s.copy.keywords.join(", ")}</p>
                  </div>
                )}
                <p className="ic-note">Nothing is published from here. Export the files and post them where you normally do.</p>
              </div>
            </div>
            <footer className="modal-foot">
              <button type="button" className="btn" onClick={() => { setReviewOpen(false); go(6); }}><PenLine size={16} /> Keep editing</button>
              <span className="grow" />
              <button type="button" className="btn" onClick={doSaveDraft}><Save size={16} /> Save draft</button>
              {isPost && s.copy && <CopyButton text={copyAsText(s.copy)} label="Copy the post text" />}
              <button type="button" className="btn btn-primary" onClick={() => void exportImage()} disabled={busy === "export"}>{busy === "export" ? <Loader2 size={16} className="spin" /> : <Download size={16} />} Export image</button>
            </footer>
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status"><Check size={16} /> {toast}</div>}
    </div>
  );
}
