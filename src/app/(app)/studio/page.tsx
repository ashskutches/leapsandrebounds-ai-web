"use client";
/**
 * Image Studio: one screen.
 *
 * Choices on the left (format, idea, and optional sections for the look, the
 * words, the goal and the prompt), the result on the right. Everything has a
 * default, so Generate works straight away. After an image is made the right
 * side offers: edit the text laid over it, change the picture by describing
 * the change, a confidence score with suggestions that apply one at a time or
 * all at once, and the post copy.
 *
 * Every input lives in one state object saved to this browser as it changes.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, Check, Copy, Download, Eye, FileText, FolderOpen, ImageIcon, Loader2, Lock,
  Compass, Maximize2, PenLine, Plus, RefreshCw, Save, Sparkles, Trash2, Upload, UserRound, Wand2, X,
} from "lucide-react";
import CanvasEditor, { Composite } from "./CanvasEditor";
import Tour, { STUDIO_TOUR } from "./Tour";
import { useCachedUrl } from "@/app/lib/api";
import { ProductCheck, ScorePanel, Tip, type Factor, type Score, type Suggestion, useDismiss } from "./ScorePanel";
import {
  BRAND_COLORS, CONTENT_TYPES, FONTS, FRAME_COLORS, INITIAL_STATE, TTL, defaultName, api, cached, invalidate, postCached, aspectOf, copyAsText, deleteDraft, download, fontFamily, isOffered, isRebounder,
  layersForLayout, listDrafts, loadCurrent, openState, post, renderComposite, saveCurrent, saveDraft, shortTitle, sizeFor, slug,
  type Avatar, type CreatorState, type Draft, type GeneratedImage, type PostCopy, type ReferenceSet, type StudioOptions, type StudioProduct,
} from "./lib";

/** A new image cannot be made with no rebounder chosen. */
const NEEDS_REBOUNDER = "Pick a rebounder under Product & scene first.";
const SCENE_QUESTIONS = ["setting", "person", "light"];
/** Who the guided tour opens for by itself on a first visit, by sign-in ID. Everyone has the Tour guide button. */
const TOUR_FOR = ["local:ash"];
const TOUR_SEEN = "lr-studio-tour-seen-v1";
/** Ends a subject that is not a person, so the image model adds no one. */
const NO_PEOPLE = "No people in the photograph.";
const OTHER_SUBJECTS = [
  { label: "A dog", text: `A friendly golden retriever sits on the floor beside the rebounder, looking at the camera. ${NO_PEOPLE}` },
  { label: "A cat", text: `A tabby cat sits on the mat of the rebounder, looking at the camera. ${NO_PEOPLE}` },
  { label: "A child's toys", text: `A few children's toys lie on the floor near the rebounder. ${NO_PEOPLE}` },
];

function Field({ label, hint, tip, children }: { label: string; hint?: string; tip?: string; children: React.ReactNode }) {
  return (
    <div className="ic-field">
      <div className="ic-field-head"><span>{label}{tip && <Tip text={tip} />}</span>{hint && <small>{hint}</small>}</div>
      {children}
    </div>
  );
}

/** A small copy icon beside one field: copies just that field, and shows a tick when it has. */
function CopyIcon({ text, what }: { text: string; what: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="ic-copy-one" aria-label={`Copy the ${what}`} data-tip={done ? "Copied" : `Copy the ${what}`} disabled={!text}
      onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* clipboard blocked */ } }}>
      {done ? <Check size={15} /> : <Copy size={15} />}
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

  const [busy, setBusy] = useState<"" | "compose" | "generate" | "copy" | "inspiration" | "avatar" | "export" | "edit">("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lock, setLock] = useState<{ references: number; prompt: string } | null>(null);
  const [showFull, setShowFull] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const draftsRef = useDismiss(draftsOpen, () => setDraftsOpen(false));
  const [draftId, setDraftId] = useState<string | undefined>();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [factors, setFactors] = useState<Factor[]>([]);
  const [scoring, setScoring] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [newAvatar, setNewAvatar] = useState("");
  const [promptOpen, setPromptOpen] = useState(false);
  const [editText, setEditText] = useState(false);
  const [tab, setTab] = useState<"score" | "copy" | "change">("score");
  const [change, setChange] = useState("");
  // The guided tour: opens once by itself for the reviewer it was written for, and from its button after that.
  const { data: me } = useCachedUrl<{ user: { id?: string } | null }>("/api/auth/me", TTL.list);
  const [tourOpen, setTourOpen] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null); // "post" for the finished post, or an image address
  const [wordsOpen, setWordsOpen] = useState(false);
  const [ideas, setIdeas] = useState<{ headline: string[]; subline: string[]; cta: string[] } | null>(null);
  const [ideasBusy, setIdeasBusy] = useState(false);
  const inspirationFile = useRef<HTMLInputElement>(null);
  const avatarFile = useRef<HTMLInputElement>(null);

  const set = useCallback((patch: Partial<CreatorState>) => setS(prev => ({ ...prev, ...patch })), []);
  useEffect(() => {
    if (!zoom) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setZoom(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);
  useEffect(() => {
    if (!options) return;
    const forced = new URLSearchParams(window.location.search).get("tour") === "1";
    const first = TOUR_FOR.includes(me?.user?.id ?? "") && !localStorage.getItem(TOUR_SEEN);
    if (!forced && !first) return;
    // After the page has drawn, so the first step has something to point at.
    const t = setTimeout(() => setTourOpen(true), 500);
    return () => clearTimeout(t);
  }, [options, me]);
  const closeTour = () => { setTourOpen(false); try { localStorage.setItem(TOUR_SEEN, "1"); } catch { /* storage blocked */ } };
  const flash = (text: string) => { setToast(text); setTimeout(() => setToast(null), 2600); };

  // ── Load: saved work first, then the studio's options ──────────────────────
  useEffect(() => {
    const all = listDrafts();
    const wanted = new URLSearchParams(window.location.search).get("draft");
    const fromDashboard = wanted ? all.find(d => d.id === wanted) : undefined;
    const saved = fromDashboard ? openState(fromDashboard.state, true) : loadCurrent();
    if (saved) setS(saved);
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
          const offered = prods.products.filter(isOffered);
          const firstProduct = offered.find(isRebounder) ?? offered[0];
          const pickStillThere = prev.pick && (prev.pick.kind === "set" ? rsets.sets.some(x => x.id === prev.pick!.id) : offered.some(x => x.product_id === prev.pick!.id));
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
  /** Something typed or picked in place of a person: a pet, an object. */
  const customSubject = !!s.answers.person && s.answers.person.endsWith(NO_PEOPLE);
  const noPerson = s.answers.person === "none" || customSubject;
  // Photos of the chosen colour when there are any, else all of them: the colour is then carried by the prompt.
  const colorPhotos = refSet?.images.filter(i => i.color === s.color) ?? [];
  const refPhotos = colorPhotos.length ? colorPhotos : refSet?.images ?? [];
  const image = s.images[s.selected] ?? null;
  const isPost = s.mode === "post";
  const hasText = !!layout?.textBox;
  /** What is drawn over the picture. Nothing in Image only; the post's words are kept, and return with it. */
  const shownLayers = useMemo(() => (isPost ? s.layers : []), [isPost, s.layers]);
  /** The score to show. An image on its own has no words to improve. */
  const shownScore = s.confidence && !isPost ? { ...s.confidence, suggestions: s.confidence.suggestions.filter(x => x.field === "image") } : s.confidence;
  const modeNow = useRef(s.mode);
  useEffect(() => { modeNow.current = s.mode; }, [s.mode]);

  // Work saved with a colour that is no longer offered goes back to grey. None at all is a choice: the colour in the photos.
  useEffect(() => {
    if (s.color && !FRAME_COLORS.some(c => c.id === s.color)) set({ color: "grey" });
  }, [s.color, set]);

  const brief = useMemo(() => ({ goal: s.goal, audience: s.audience, layout: isPost ? s.layout : "image_only", inspiration: s.inspiration }), [s.goal, s.audience, s.layout, s.inspiration, isPost]);
  const shotType = noPerson && !customSubject ? "packshot" : "lifestyle";
  const productFields = useMemo(() => ({
    ...(refSet ? { reference_set_id: refSet.id } : {}),
    ...(product ? { product_id: product.product_id } : {}),
    ...(s.color ? { color: s.color } : {}),
    ...(avatar && !noPerson ? { person_reference_url: avatar.image_url } : {}),
    ...(theme ? { color_theme: theme.description } : {}),
    shot_type: shotType, realism: true, full_product: true,
  }), [refSet, product, s.color, avatar, noPerson, theme, shotType]);

  // ── The scene: written from the choices until somebody edits it ────────────
  const choices = JSON.stringify([s.idea, s.answers, s.avatarId, brief]);
  const reworded = !s.sceneEdited && !!s.scene.trim() && s.rewordedFor === choices;
  const compose = useCallback(async (polish: boolean) => {
    setBusy("compose"); setError(null);
    try {
      const body = { idea: s.idea, answers: s.answers, polish, brief, ...(s.avatarId ? { avatar_id: s.avatarId } : {}) };
      // The plain composition is the same for the same choices, so it is cached. A rewording is asked for fresh each time.
      const out = polish ? await post<{ scene: string; source?: string }>("/admin/studio/compose", body) : await postCached<{ scene: string; source?: string }>("/admin/studio/compose", body);
      set({ scene: out.scene, sceneEdited: false, rewordedFor: out.source === "reworded" ? choices : "" });
      if (polish && out.source !== "reworded") setError("The prompt could not be reworded just now. Try again in a moment.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not write the prompt"); }
    setBusy("");
  }, [s.idea, s.answers, s.avatarId, brief, choices, set]);

  useEffect(() => {
    if (!options || s.sceneEdited || reworded || !promptOpen) return;
    void compose(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptOpen, options, s.idea, s.answers, s.avatarId, brief]);

  // The rebounder lock, shown read-only on the prompt step.
  useEffect(() => {
    if (!promptOpen || !s.scene.trim() || !s.pick) { return; }
    const t = setTimeout(async () => {
      try {
        const out = await postCached<{ matched: boolean; prompt: string; references: unknown[] }>("/admin/generate/preview", { prompt: s.scene.trim(), ...productFields });
        setLock(out.matched ? { references: out.references.length, prompt: out.prompt } : null);
      } catch { setLock(null); }
    }, 600);
    return () => clearTimeout(t);
  }, [promptOpen, s.scene, s.pick, productFields]);

  // ── Step 5: the image, and the words for a post ────────────────────────────
  const writeCopy = useCallback(async (scene: string, avoid?: string): Promise<PostCopy | null> => {
    try {
      const out = await post<{ copy: PostCopy }>("/admin/studio/post-copy", {
        brief, idea: s.idea, scene, placement: s.placement,
        product: refSet?.name ?? (product ? shortTitle(product.title) : ""), ...(avoid ? { avoid } : {}),
      });
      return out.copy;
    } catch { return null; }
  }, [brief, s.idea, s.placement, refSet, product]);

  const generate = async (sceneOverride?: string, opts: { keepBefore?: boolean; copy?: PostCopy | null; layers?: CreatorState["layers"] } = {}) => {
    const baseCopy = opts.copy !== undefined ? opts.copy : s.copy;
    const baseLayers = opts.layers ?? s.layers;
    const scene = (sceneOverride ?? s.scene).trim();
    if (!scene || !s.pick || busy === "generate") return;
    setBusy("generate"); setError(null);
    try {
      const [img, copy] = await Promise.all([
        post<{ url: string; variants?: { url: string; accuracy?: { score?: number; verdict?: string; issues?: string[] } | null }[] }>("/admin/generate/image", {
          prompt: scene, engine: "gpt-image-2", size, resolution: "1K", count: s.drafts, ...productFields,
        }),
        isPost && !baseCopy ? writeCopy(scene) : Promise.resolve(baseCopy),
      ]);
      const made: GeneratedImage[] = (img.variants?.length ? img.variants : [{ url: img.url, accuracy: null }])
        .map(v => ({ url: v.url, score: v.accuracy?.score ?? null, verdict: v.accuracy?.verdict ?? null, issues: v.accuracy?.issues ?? null }));
      invalidate("/admin/studio/summary"); // the dashboard's figures and recent images now include this one
      const images = [...made, ...s.images].slice(0, 12);
      if (!isPost) {
        // The picture alone. Any words from an earlier post are left as they were, out of sight.
        set({ images, selected: 0, reached: 7, confidenceBefore: opts.keepBefore ? s.confidence?.score ?? null : null, confidence: null, ...(sceneOverride ? { scene } : {}) });
        setBusy("");
        if (made[0]) void runScore({ image: made[0], scene });
        return;
      }
      // The words on the image: what was typed in step 3 wins; otherwise the written copy fills in.
      const words = {
        headline: opts.copy?.headline || s.headline || copy?.headline || "",
        subline: opts.copy?.subline || s.subline || copy?.subline || "",
        cta: opts.copy?.cta || s.cta || copy?.cta || "",
      };
      const layers = baseLayers.length ? baseLayers : layersForLayout(layout, words, { font: s.font, color: s.accent, aspect, withCta: true });
      const finalCopy = copy ?? baseCopy;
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
    const layers = isPost ? over.layers ?? s.layers : [];
    setScoring(true);
    try {
      const out = await post<{ score: Score; factors: Factor[] }>("/admin/studio/score", {
        image_url: img.url, product_check: img.score, image_only: !isPost, copy: isPost ? copy : null,
        brief, placement: s.placement, idea: s.idea, scene: over.scene ?? s.scene,
        on_image: layers.filter(l => l.kind === "text" && l.text).map(l => l.text),
      });
      setFactors(out.factors);
      // Switched between post and image while it was being scored: that score is for something else.
      if (modeNow.current === s.mode) set({ confidence: out.score });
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
    if (sg.field === "image" && !s.pick) { setError(NEEDS_REBOUNDER); return; }
    setApplying(sg.id); setError(null);
    try {
      const out = await post<{ field: string; copy?: PostCopy; scene_addition?: string }>("/admin/studio/improve", {
        field: sg.field, change: sg.change, problem: sg.problem, copy: s.copy, brief, placement: s.placement, idea: s.idea, scene: s.scene,
      });
      if (out.scene_addition) {
        const scene = `${(await currentScene()).trim()} ${out.scene_addition}`;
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

  /** Options for the headline, supporting line and button. Cached for the same idea and brief; "More ideas" asks fresh. */
  const loadIdeas = useCallback(async (fresh: boolean, seen: string[] = []) => {
    setIdeasBusy(true);
    try {
      const body = { idea: s.idea, brief, placement: s.placement, ...(fresh ? { avoid: seen } : {}) };
      const out = fresh
        ? await post<{ ideas: { headline: string[]; subline: string[]; cta: string[] } }>("/admin/studio/text-ideas", body)
        : await postCached<{ ideas: { headline: string[]; subline: string[]; cta: string[] } }>("/admin/studio/text-ideas", body);
      setIdeas(out.ideas);
    } catch { setIdeas({ headline: [], subline: [], cta: [] }); }
    setIdeasBusy(false);
  }, [s.idea, s.placement, brief]);

  useEffect(() => {
    if (!wordsOpen || !options || !isPost) return;
    const t = setTimeout(() => void loadIdeas(false), 500);
    return () => clearTimeout(t);
  }, [wordsOpen, options, isPost, loadIdeas]);

  /** Put a word choice into its field, and into the matching text layer if the image is already made. */
  const setWord = (field: "headline" | "subline" | "cta", value: string) => {
    const old = s[field] || s.copy?.[field] || "";
    const layers = old ? s.layers.map(l => (l.kind === "text" && l.text === old ? { ...l, text: value } : l)) : s.layers;
    set({ [field]: value, layers, ...(s.copy ? { copy: { ...s.copy, [field]: value }, confidence: null } : {}) } as Partial<CreatorState>);
  };

  /** Put rewritten words into the text layers that were showing the old ones. */
  const syncLayers = (before: PostCopy | null, after: PostCopy) =>
    before ? s.layers.map(l => {
      if (l.kind !== "text") return l;
      const f = (["headline", "subline", "cta"] as const).find(k => l.text === before[k]);
      return f ? { ...l, text: after[f] } : l;
    }) : s.layers;

  /** Carry out every suggestion at once: all the words in one rewrite, then one new image if the picture needs to change. */
  const applyAll = async () => {
    const list = shownScore?.suggestions ?? [];
    if (applying || !list.length) return;
    if (list.some(x => x.field === "image") && !s.pick) { setError(NEEDS_REBOUNDER); return; }
    setApplying("all"); setError(null);
    try {
      const out = await post<{ copy: PostCopy | null; changed: string[]; scene_addition: string }>("/admin/studio/improve-all", {
        suggestions: list.map(x => ({ field: x.field, change: x.change, problem: x.problem })),
        copy: isPost ? s.copy : null, brief, placement: s.placement, idea: s.idea, scene: s.scene,
      });
      const copy = out.copy ?? s.copy;
      const layers = out.copy ? syncLayers(s.copy, out.copy) : s.layers;
      const words = out.copy ? { headline: out.copy.headline, subline: out.copy.subline, cta: out.copy.cta } : {};
      if (out.scene_addition) {
        const scene = `${(await currentScene()).trim()} ${out.scene_addition}`;
        set({ copy, layers, ...words, scene, sceneEdited: true });
        setApplying(null);
        await generate(scene, { keepBefore: true, copy, layers });
        flash("All suggestions applied");
        return;
      }
      set({ copy, layers, ...words, confidenceBefore: s.confidence?.score ?? null });
      flash("All suggestions applied");
      await runScore({ copy, layers });
    } catch (err) { setError(err instanceof Error ? err.message : "Those changes could not be made"); }
    setApplying(null);
  };

  /** Change the picture by describing the change. The words on top stay where they are. */
  const editImage = async (instruction: string) => {
    const text = instruction.trim();
    if (!image || text.length < 3 || busy) return;
    setBusy("edit"); setError(null);
    try {
      const out = await post<{ url: string }>("/admin/studio/edit-image", { image_url: image.url, instruction: text, size });
      const made: GeneratedImage = { url: out.url, score: null, verdict: null, issues: null };
      invalidate("/admin/studio/summary");
      set({ images: [made, ...s.images].slice(0, 12), selected: 0, confidenceBefore: s.confidence?.score ?? null, confidence: null });
      setChange(""); setBusy(""); flash("Picture changed");
      void runScore({ image: made });
      return;
    } catch (err) { setError(err instanceof Error ? err.message : "The picture could not be changed"); }
    setBusy("");
  };

  /**
   * The short way through: write the prompt from whatever is chosen (the
   * defaults, if nothing was touched) and generate straight away. Every step in
   * between has a default, so skipping them is a real path, not a shortcut that
   * produces something worse. The steps are still there to refine afterwards.
   */
  /** Write the prompt from the choices on the page. */
  const composeScene = async () => (await postCached<{ scene: string }>("/admin/studio/compose", {
    idea: s.idea, answers: s.answers, polish: false, brief, ...(s.avatarId ? { avatar_id: s.avatarId } : {}),
  })).scene;
  /** The prompt as it stands. Switching between post and image clears it, so then it is written afresh. */
  const currentScene = async () => (s.scene.trim() ? s.scene : composeScene());

  const quickCreate = async () => {
    if (!s.pick || busy) return;
    setBusy("compose"); setError(null);
    let scene = s.sceneEdited || reworded ? s.scene : "";
    if (!scene.trim()) {
      try {
        scene = await composeScene();
      } catch (err) { setError(err instanceof Error ? err.message : "Could not write the prompt"); setBusy(""); return; }
    }
    set({ scene, step: 5, reached: Math.max(s.reached, 5) });
    setBusy("");
    await generate(scene);
  };

  const rewriteCopy = async () => {
    setBusy("copy");
    const copy = await writeCopy(s.scene, s.copy?.headline);
    // The first words for a picture made without any also go on the picture.
    if (copy && !s.copy && !s.layers.length) {
      const words = { headline: s.headline || copy.headline, subline: s.subline || copy.subline, cta: s.cta || copy.cta };
      set({ copy, ...words, layers: layersForLayout(layout, words, { font: s.font, color: s.accent, aspect, withCta: true }) });
    } else if (copy) set({ copy }); else setError("The copy could not be rewritten. Try again.");
    setBusy("");
  };

  /** Rebuild the text layers from the layout and the current words. Replaces what is on the canvas. */
  const resetLayers = () => {
    set({ layers: layersForLayout(layout, { headline: s.headline, subline: s.subline, cta: s.cta }, { font: s.font, color: s.accent, aspect, withCta: true }) });
    flash("Text reset from your layout");
  };

  /**
   * What changes with "With post copy" and "Image only". The score was for the
   * other thing, and the prompt says whether to leave room for words, so both
   * are dropped. The words themselves are kept for switching back.
   */
  const switchMode = (mode: CreatorState["mode"]): Partial<CreatorState> => {
    if (mode === s.mode) return {};
    setWordsOpen(false); setEditText(false);
    if (mode === "image" && tab === "copy") setTab("score");
    return { mode, confidence: null, confidenceBefore: null, scene: "", sceneEdited: false };
  };
  const chooseMode = (mode: CreatorState["mode"]) => {
    const patch: Partial<CreatorState> = { ...switchMode(mode), imageChosen: mode === "image" };
    // Back to a post, with a picture made meanwhile: put its words on it.
    if (mode === "post" && s.mode === "image" && image && !s.layers.length) {
      const words = { headline: s.headline || s.copy?.headline || "", subline: s.subline || s.copy?.subline || "", cta: s.cta || s.copy?.cta || "" };
      patch.layers = layersForLayout(layout, words, { font: s.font, color: s.accent, aspect, withCta: true });
    }
    set(patch);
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

  /** Choose who is in the picture ("" is anyone). It replaces a pet, an object or "no person": only one of them can be true. */
  const pickPerson = (id: string) => setS(prev => {
    const person = prev.answers.person ?? "";
    const nobody = person === "none" || person.endsWith(NO_PEOPLE);
    return { ...prev, avatarId: id, ...(nobody ? { answers: { ...prev.answers, person: INITIAL_STATE.answers.person! }, sceneEdited: false } : {}) };
  });
  /** Put something other than a person in the picture. It replaces the chosen person; "" goes back to a person. */
  const pickSubject = (text: string) => set({ answers: { ...s.answers, person: text || INITIAL_STATE.answers.person! }, avatarId: "", sceneEdited: false });

  const makeAvatar = async () => {
    if (!newAvatar.trim() || busy) return;
    setBusy("avatar"); setError(null);
    try {
      const out = await post<{ avatar: Avatar }>("/admin/studio/avatars/generate", { description: newAvatar });
      setAvatars(prev => [out.avatar, ...prev]); invalidate("/admin/studio/avatars"); pickPerson(out.avatar.id); setNewAvatar("");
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
      setAvatars(prev => [out.avatar, ...prev]); invalidate("/admin/studio/avatars"); pickPerson(out.avatar.id);
    } catch (err) { setError(err instanceof Error ? err.message : "Upload failed"); }
    setBusy("");
  };

  // ── Drafts and export ──────────────────────────────────────────────────────
  const doSaveDraft = () => {
    const d = saveDraft(s, draftId);
    setDraftId(d.id); setDrafts(listDrafts()); flash(`Draft saved: ${d.name}`);
  };
  const openDraft = (d: Draft) => { setS(openState(d.state, true)); setEditText(false); setDraftId(d.id); setDraftsOpen(false); flash(`Opened: ${d.name}`); };
  const startNew = () => {
    setS({ ...INITIAL_STATE, model: options?.default_model ?? "", pick: s.pick, color: s.color });
    setDraftId(undefined); setLock(null); setError(null); flash("Started a new one");
  };

  const exportName = slug(s.name.trim() || defaultName(s));
  const exportImage = async () => {
    if (!image) return;
    setBusy("export"); setError(null);
    try { download(await renderComposite(image.url, shownLayers), `${exportName}.png`); flash("Image downloaded"); }
    catch (err) { setError(err instanceof Error ? err.message : "The image could not be exported"); }
    setBusy("");
  };
  const exportCopy = () => {
    if (!s.copy) return;
    download(new Blob([copyAsText(s.copy)], { type: "text/plain" }), `${exportName}.txt`); flash("Copy downloaded");
  };

  if (loadError) return <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>Image Studio could not load: {loadError}</span></div>;
  if (!options) return <StudioSkeleton />;

  const questions = options.questions.filter(q => SCENE_QUESTIONS.includes(q.id));
  const offered = products.filter(isOffered);
  const rebounders = offered.filter(isRebounder);
  const working = busy === "generate" || busy === "compose";
  const placementLabel = options.placements.find(p => p.id === s.placement)?.label ?? "";
  const lookSummary = [refSet?.name ?? (product ? shortTitle(product.title) : "No rebounder"), customSubject ? "No person, something else" : noPerson ? "No person" : avatar?.name ?? "Anyone", theme?.name ?? "Natural colours"].filter(Boolean).join(" · ");
  const ratioLabel = aspect > 1.2 ? "16:9" : aspect < 0.8 ? "9:16" : "1:1";
  const QUICK_CHANGES = ["Brighter morning light", "Pull the camera back", "Tidy the background", "Warmer colours", "Leave more empty space at the top"];

  return (
    <div className="ic-wrap">
      <header className="page-head">
        <div>
          <h1>Image Studio</h1>
          <p>Pick an aspect ratio, press Generate, then fine-tune.</p>
        </div>
        <div className="ic-head-actions">
          <input className="input ws-name" value={s.name} maxLength={60} onChange={e => set({ name: e.target.value })} placeholder={defaultName(s)} aria-label="Name" data-tip="The name this is saved and downloaded under. Leave it and a name is chosen for you." data-tip-side="bottom" />
          <button type="button" className="btn btn-sm" onClick={() => setTourOpen(true)} data-tip="A two minute walk through every feature on this page." data-tip-side="bottom"><Compass size={16} /> Tour guide</button>
          <div className="ic-pop" ref={draftsRef}>
            <button type="button" className="btn btn-sm" onClick={() => setDraftsOpen(v => !v)} aria-expanded={draftsOpen}><FolderOpen size={16} /> Drafts{drafts.length ? ` (${drafts.length})` : ""}</button>
            {draftsOpen && (
              <div className="ic-drafts">
                {drafts.length === 0 && <p>No drafts yet. Press Save draft to keep one.</p>}
                {drafts.map(d => (
                  <div key={d.id} className="ic-draft">
                    <button type="button" onClick={() => openDraft(d)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {d.thumb ? <img src={d.thumb} alt="" /> : <span />}
                      <span><strong>{d.name}</strong><small>{new Date(d.savedAt).toLocaleString()}</small></span>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Delete draft ${d.name}`} onClick={() => setDrafts(deleteDraft(d.id))}><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="btn btn-sm" onClick={doSaveDraft} data-tip="Keeps everything on this page in this browser, so you can come back to it." data-tip-side="bottom"><Save size={16} /> Save draft</button>
          <button type="button" className="btn btn-sm btn-new" onClick={() => { startNew(); setEditText(false); }} data-tip="Clears the page and starts again. Saved drafts are kept." data-tip-side="bottom"><Plus size={16} /> New</button>
        </div>
      </header>

      <div className="ws">
        {/* ── Left: the choices ─────────────────────────────────────────── */}
        <aside className="ws-side" aria-label="What to make">
          <div className="ws-scroll">
            <section className="ws-sec">
              <h2>Aspect Ratio <Tip text="Each option sets the right shape for where it will run and a layout that suits it." /></h2>
              <div className="ws-formats">
                {CONTENT_TYPES.map(c => {
                  const a = aspectOf(options.placements.find(x => x.id === c.placement)?.size ?? "1024x1024");
                  return (
                    <button key={c.id} type="button" aria-pressed={s.contentType === c.id} title={c.hint} disabled={working}
                      onClick={() => set({ ...switchMode(s.imageChosen ? "image" : c.mode), contentType: c.id, placement: c.placement, layout: c.layout, goal: c.goal, layers: [], sceneEdited: false })}>
                      <i style={{ aspectRatio: String(a), ...(a >= 1 ? { width: 22 } : { height: 22 }) }} />
                      {c.label}
                    </button>
                  );
                })}
              </div>
              <div className="seg ws-seg" role="group" aria-label="What you need">
                <button type="button" aria-pressed={isPost} disabled={!!busy || applying !== null} onClick={() => chooseMode("post")}><FileText size={15} /> With post copy</button>
                <button type="button" aria-pressed={!isPost} disabled={!!busy || applying !== null} onClick={() => chooseMode("image")}><ImageIcon size={15} /> Image only</button>
              </div>
            </section>

            <section className="ws-sec" data-tour="idea">
              <h2>Your idea <small>Optional</small></h2>
              <textarea className="input" rows={2} value={s.idea} maxLength={600} onChange={e => set({ idea: e.target.value, sceneEdited: false })} placeholder="e.g. a quick bounce before the school run" />
            </section>

            <details className="ws-acc" data-tour="product">
              <summary><span>Product &amp; scene</span><small>{lookSummary}</small></summary>
              <div className="ws-acc-body">
                <Field label="Rebounder" tip="The image model is shown these photos and told to keep the rebounder exactly as it is: legs, frame, mat and wordmark.">
                  <div className="ic-cards">
                    {sets.filter(x => x.image_count > 0).map(x => (
                      <button key={x.id} type="button" className="ic-card" aria-pressed={s.pick?.kind === "set" && s.pick.id === x.id} onClick={() => set({ pick: refSet?.id === x.id ? null : { kind: "set", id: x.id } })}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <span>{x.thumbnail && <img src={x.thumbnail} alt="" loading="lazy" />}</span>
                        <strong>{x.name}</strong><small>{x.image_count} photos</small>
                      </button>
                    ))}
                    {(rebounders.length ? rebounders : offered).map(p => (
                      <button key={p.product_id} type="button" className="ic-card" aria-pressed={s.pick?.kind === "product" && s.pick.id === p.product_id} onClick={() => set({ pick: product?.product_id === p.product_id ? null : { kind: "product", id: p.product_id } })}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <span>{p.thumbnail && <img src={p.thumbnail} alt="" loading="lazy" />}</span>
                        <strong>{shortTitle(p.title)}</strong><small>{p.units !== null ? `${p.units.toLocaleString()} sold` : `${p.ref_count} photos`}</small>
                      </button>
                    ))}
                  </div>
                  {refSet && (
                    <div className="ws-refs">
                      <div className="ws-refs-head"><span>{refPhotos.length} reference photos</span><small>Click one to see it full size</small></div>
                      <div className="ws-refs-grid">
                        {refPhotos.map(i => (
                          <button key={i.id} type="button" onClick={() => setZoom(i.url)} title={i.view.replace(/_/g, " ")}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={i.url} alt={i.view.replace(/_/g, " ")} loading="lazy" /><small>{i.view.replace(/_/g, " ")}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {(refSet || product) && <div className="ws-refs-head"><span>Bungee colour</span>{s.color && <small>Bungees and mat ring</small>}</div>}
                  {(refSet || product) && (
                    <div className="ws-colors" role="group" aria-label="Bungee colour">
                      {FRAME_COLORS.map(c => (
                        <button key={c.id} type="button" aria-pressed={s.color === c.id} onClick={() => set({ color: s.color === c.id ? "" : c.id })}><i style={{ background: c.hex }} />{c.id}</button>
                      ))}
                    </div>
                  )}
                </Field>
                <Field label="Person" tip="A saved person keeps the same face across images. With Anyone, a new person is made each time.">
                  <div className="ic-avatars">
                    <button type="button" className="ic-avatar" aria-pressed={!s.avatarId && !noPerson} onClick={() => pickPerson("")}><span><UserRound size={20} /></span><small>Anyone</small></button>
                    {avatars.map(a => (
                      <button key={a.id} type="button" className="ic-avatar" aria-pressed={a.id === s.avatarId && !noPerson} title={a.description} onClick={() => pickPerson(a.id)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={a.image_url} alt={a.description} loading="lazy" /><small>{a.name}</small>
                      </button>
                    ))}
                  </div>
                  <input className="input" value={newAvatar} maxLength={220} onChange={e => setNewAvatar(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void makeAvatar(); }}
                    placeholder="New person, e.g. a woman in her 50s with short grey hair" aria-label="Describe a new person" />
                  <div className="ic-inline">
                    <button type="button" className="btn btn-sm" onClick={() => void makeAvatar()} disabled={!newAvatar.trim() || busy === "avatar"}>{busy === "avatar" ? <><Loader2 size={15} className="spin" /> Making</> : <><Sparkles size={15} /> Create person</>}</button>
                    <button type="button" className="btn btn-sm" onClick={() => avatarFile.current?.click()} disabled={busy === "avatar"}><Upload size={15} /> Upload a photo</button>
                    <input ref={avatarFile} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); e.target.value = ""; }} />
                  </div>
                </Field>
                <Field label="Not a person?" hint="Optional" tip="Put a pet or anything else in the picture instead of a person. Pick one or describe it in your own words. The rebounder itself never changes.">
                  <div className="ic-chips">
                    {OTHER_SUBJECTS.map(o => (
                      <button key={o.label} type="button" className="chip" aria-pressed={s.answers.person === o.text}
                        onClick={() => pickSubject(s.answers.person === o.text ? "" : o.text)}>{o.label}</button>
                    ))}
                  </div>
                  <input className="input" maxLength={200} aria-label="Describe what is in the picture instead of a person"
                    value={customSubject ? s.answers.person!.slice(0, -NO_PEOPLE.length - 1) : ""}
                    onChange={e => pickSubject(e.target.value.trim() ? `${e.target.value} ${NO_PEOPLE}` : "")}
                    placeholder="e.g. a tabby cat curled up on the mat" />
                </Field>
                {questions.map(q => (
                  <Field key={q.id} label={q.label}>
                    <div className="ic-chips">
                      {q.options.map(o => (
                        <button key={o.id} type="button" className="chip" aria-pressed={s.answers[q.id] === o.id} onClick={() => set({ answers: { ...s.answers, [q.id]: o.id }, ...(o.id === "none" ? { avatarId: "" } : {}), sceneEdited: false })}>{o.label}</button>
                      ))}
                    </div>
                  </Field>
                ))}
                <Field label="Colour theme" tip="For the room, clothes and light. The rebounder keeps the colours in its reference photos.">
                  <div className="ic-chips">
                    <button type="button" className="chip is-theme" aria-pressed={!s.themeId} onClick={() => set({ themeId: "" })}><b className="is-none" />Natural</button>
                    {options.themes.map(t => (
                      <button key={t.id} type="button" className="chip is-theme" aria-pressed={s.themeId === t.id} title={t.description} onClick={() => set({ themeId: t.id })}>
                        <b>{t.swatches.map(c => <i key={c} style={{ background: c }} />)}</b>{t.name}
                      </button>
                    ))}
                  </div>
                </Field>
              </div>
            </details>

            {isPost && <details className="ws-acc" data-tour="words" onToggle={e => setWordsOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary><span>Words on the image</span><small>{hasText ? `${layout?.label ?? ""} · written for you` : "No text"}</small></summary>
              <div className="ws-acc-body">
                <Field label="Where the words go" tip="The picture is composed to leave this area clear. You can still move the words afterwards.">
                  <div className="ws-layouts">
                    {options.layouts.map(l => (
                      <button key={l.id} type="button" aria-pressed={s.layout === l.id} title={l.hint} onClick={() => set({ layout: l.id, layers: [], sceneEdited: false })}><LayoutSketch box={l.textBox} /><small>{l.label}</small></button>
                    ))}
                  </div>
                </Field>
                {hasText && (
                  <>
                    <div className="ws-words-head">
                      <span>Text <Tip text="Pick a suggestion or type your own. Anything left empty is written for you when you generate." /></span>
                      <button type="button" className="link" onClick={() => void loadIdeas(true, [...(ideas?.headline ?? []), ...(ideas?.subline ?? []), ...(ideas?.cta ?? [])])} disabled={ideasBusy}>
                        {ideasBusy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} {ideasBusy ? "Thinking" : "More ideas"}
                      </button>
                    </div>
                    {([["headline", "Headline", 60], ["subline", "Supporting line", 110], ["cta", "Button", 30]] as ["headline" | "subline" | "cta", string, number][]).map(([f, label, max]) => (
                      <div key={f} className="ws-word">
                        <label htmlFor={`ws-${f}`}>{label}</label>
                        <input id={`ws-${f}`} className="input" value={s[f]} maxLength={max} onChange={e => setWord(f, e.target.value)} placeholder={ideasBusy && !ideas ? "Thinking of ideas…" : "Pick one below or type your own"} />
                        {ideas && ideas[f].length > 0 && (
                          <div className="ic-chips">
                            {ideas[f].map(x => <button key={x} type="button" className="chip is-idea" aria-pressed={s[f] === x} onClick={() => setWord(f, s[f] === x ? "" : x)}>{x}</button>)}
                          </div>
                        )}
                      </div>
                    ))}
                    <Field label="Font">
                      <div className="ic-chips">
                        {FONTS.map(f => (
                          <button key={f.id} type="button" className="chip" aria-pressed={s.font === f.id} style={{ fontFamily: fontFamily(f.id) }} onClick={() => set({ font: f.id, layers: s.layers.map(l => (l.kind === "text" ? { ...l, font: f.id } : l)) })}>{f.label}</button>
                        ))}
                      </div>
                    </Field>
                    <Field label="Text colour">
                      <div className="ic-swatches">
                        {BRAND_COLORS.map(c => <button key={c.id} type="button" title={c.name} aria-label={c.name} aria-pressed={s.accent === c.hex} className={s.accent === c.hex ? "is-on" : ""} style={{ background: c.hex }} onClick={() => set({ accent: c.hex, layers: s.layers.map(l => (l.kind === "text" ? { ...l, color: c.hex } : l)) })} />)}
                      </div>
                    </Field>
                  </>
                )}
              </div>
            </details>}

            <details className="ws-acc">
              <summary><span>Goal and audience</span><small>{[options.goals.find(g => g.id === s.goal)?.label, options.audiences.find(a => a.id === s.audience)?.label].filter(Boolean).join(" · ")}</small></summary>
              <div className="ws-acc-body">
                <Field label="Goal"><div className="ic-chips">{options.goals.map(g => <button key={g.id} type="button" className="chip" aria-pressed={s.goal === g.id} title={g.hint} onClick={() => set({ goal: g.id })}>{g.label}</button>)}</div></Field>
                <Field label="Audience"><div className="ic-chips">{options.audiences.map(a => <button key={a.id} type="button" className="chip" aria-pressed={s.audience === a.id} title={a.hint} onClick={() => set({ audience: a.id })}>{a.label}</button>)}</div></Field>
                <Field label="Shape"><div className="ic-chips">{options.placements.map(p => <button key={p.id} type="button" className="chip" aria-pressed={s.placement === p.id} title={p.hint} onClick={() => set({ placement: p.id })}>{p.label}</button>)}</div></Field>
                <Field label="Inspiration" hint="Optional">
                  <textarea className="input" rows={2} value={s.inspiration} maxLength={400} onChange={e => set({ inspiration: e.target.value })} placeholder="e.g. airy living room, soft morning light, muted colours" />
                  <div className="ic-inline">
                    <button type="button" className="btn btn-sm" onClick={() => inspirationFile.current?.click()} disabled={busy === "inspiration"} data-tip="Only its mood and composition are used. The picture itself is never sent to the image model.">
                      {busy === "inspiration" ? <><Loader2 size={15} className="spin" /> Reading</> : <><Upload size={15} /> Use a picture</>}
                    </button>
                    <input ref={inspirationFile} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void readInspiration(f); e.target.value = ""; }} />
                  </div>
                </Field>
              </div>
            </details>

            <details className="ws-acc" data-tour="prompt" onToggle={e => setPromptOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary><span>Prompt</span><small>{s.sceneEdited ? "Edited by you" : reworded ? "Reworded for you" : "Written for you"}</small></summary>
              <div className="ws-acc-body">
                <textarea className="input ic-prompt" rows={7} value={s.scene} onChange={e => set({ scene: e.target.value, sceneEdited: true })} placeholder="Writing your prompt…" aria-label="Prompt" />
                <div className="ic-inline">
                  <button type="button" className="btn btn-sm" onClick={() => void compose(true)} disabled={busy === "compose"}>{busy === "compose" ? <Loader2 size={15} className="spin" /> : <Wand2 size={15} />} Reword</button>
                  <button type="button" className="btn btn-sm" onClick={() => void compose(false)} disabled={busy === "compose"}><RefreshCw size={15} /> Reset</button>
                </div>
                {s.pick && <div className={`ic-lock${lock ? " is-set" : ""}`}>
                  <Lock size={16} />
                  <div>
                    <strong>{lock ? `Rebounder locked to ${lock.references} photo${lock.references === 1 ? "" : "s"}` : "The rebounder is locked"}</strong>
                    <p>Legs, frame, mat and wordmark are added by the system and cannot be changed by this prompt.</p>
                    {lock && <button type="button" className="link" onClick={() => setShowFull(v => !v)}>{showFull ? "Hide" : "Show"} the full prompt</button>}
                    {lock && showFull && <pre>{lock.prompt}</pre>}
                  </div>
                </div>}
              </div>
            </details>
          </div>

          <div className="ws-go">
            <select className="input" value={s.drafts} onChange={e => set({ drafts: Number(e.target.value) })} aria-label="How many to make" data-tip="Make up to three versions and keep the one you like. Each is a separate paid generation.">
              {[1, 2, 3].map(n => <option key={n} value={n}>{n === 1 ? "1 image" : `${n} versions`}</option>)}
            </select>
            <button type="button" className="btn btn-primary btn-lg btn-ai" onClick={() => void quickCreate()} disabled={!!busy || !s.pick}>
              {working ? <><Loader2 size={16} className="spin" /> Generating</> : !s.pick ? "Pick a rebounder" : <><Sparkles size={16} /> {image ? "Generate again" : "Generate"}</>}
            </button>
          </div>
        </aside>

        {/* ── Right: the result ─────────────────────────────────────────── */}
        <section className="ws-stage" aria-label="Result">
          {error && (
            <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{error}</span><button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X size={16} /></button></div>
          )}

          <div className={`ws-work${image && !working && !editText ? " has-panel" : ""}`}>
            <div className="ws-view">
          <div className="ws-canvas" style={{ "--ar": aspect } as React.CSSProperties}>
            {working || busy === "edit" ? (
              <div className="ic-placeholder" style={{ aspectRatio: String(aspect) }}>
                <Loader2 size={22} className="spin" />
                <strong>{busy === "edit" ? "Changing the picture" : isPost && !s.copy ? "Making the image and writing the post" : "Making the image"}</strong>
                <small>Usually about a minute. <Elapsed running /> so far.</small>
                <div className="ic-progress" aria-hidden="true"><i /></div>
              </div>
            ) : image ? (
              editText ? (
                <CanvasEditor background={image.url} aspect={aspect} layers={s.layers} onChange={layers => set({ layers })} avatars={avatars} defaultFont={s.font} />
              ) : (
                <div className="ws-shot">
                  <Composite background={image.url} layers={shownLayers} aspect={aspect} />
                  <span className="ws-ratio" data-tip={`${placementLabel}, ${size.replace("x", " × ")} pixels`}>{ratioLabel}</span>
                  <button type="button" className="ws-full" onClick={() => setZoom("post")} aria-label="View full screen" data-tip="View full screen" data-tip-side="left"><Maximize2 size={16} /></button>
                  <div className="ic-result-check"><ProductCheck score={image.score} verdict={image.verdict} issues={image.issues} /></div>
                </div>
              )
            ) : (
              <div className="ic-placeholder ws-empty" style={{ aspectRatio: String(aspect) }}>
                <ImageIcon size={26} />
                <strong>Your {isPost ? "post" : "image"} will appear here</strong>
                <small>{placementLabel} · {size.replace("x", " × ")}. Press Generate when you are ready.</small>
              </div>
            )}
          </div>

          {image && !working && (
            <>
              {s.images.length > 1 && !editText && (
                <div className="ic-thumbs is-pick">
                  {s.images.map((im, i) => (
                    <button key={im.url} type="button" className={i === s.selected ? "is-on" : ""} aria-pressed={i === s.selected} onClick={() => set({ selected: i, confidence: null })}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={im.url} alt={`Version ${i + 1}`} />
                    </button>
                  ))}
                </div>
              )}

              <div className="ws-tools">
                {isPost && <button type="button" className="btn btn-sm" aria-pressed={editText} onClick={() => setEditText(v => !v)} data-tip="The headline and button are placed for you. Open this to move, resize, reword or delete them, or to add a person.">
                  {editText ? <><Check size={15} /> Done editing</> : <><PenLine size={15} /> Edit text</>}
                </button>}
                {editText && <button type="button" className="btn btn-sm" onClick={resetLayers}><RefreshCw size={15} /> Reset text</button>}
                <span className="grow" />
                <button type="button" className="btn btn-sm" onClick={() => void exportImage()} disabled={busy === "export"}>{busy === "export" ? <Loader2 size={15} className="spin" /> : <Download size={15} />} Download</button>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setReviewOpen(true)}><Eye size={15} /> Finish</button>
              </div>

            </>
          )}
            </div>
          {image && !working && !editText && (
            <aside className="ws-panel" aria-label="Improve and finish">
              <div className="ws-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === "score"} onClick={() => setTab("score")}>Confidence{s.confidence ? ` ${s.confidence.score}` : ""}</button>
                {isPost && <button type="button" role="tab" aria-selected={tab === "copy"} onClick={() => setTab("copy")}>Post copy</button>}
                <button type="button" role="tab" aria-selected={tab === "change"} onClick={() => setTab("change")}>Change picture</button>
              </div>
              {tab === "score" && (
                <ScorePanel score={shownScore} previous={s.confidenceBefore} factors={factors} busy={scoring} applying={applying}
                  onScore={() => void runScore()} onApply={sg => void applySuggestion(sg)} onApplyAll={() => void applyAll()} />
              )}

              {isPost && tab === "copy" && (s.copy ? (
                <div className="ic-copy">
                  <div className="ic-copy-head"><strong>Post copy</strong>
                    <span className="ic-inline">
                      <CopyButton text={copyAsText(s.copy)} label="Copy all" />
                      <button type="button" className="link" onClick={exportCopy}><Download size={16} /> Download</button>
                      <button type="button" className="link" onClick={() => void rewriteCopy()} disabled={busy === "copy"}>{busy === "copy" ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />} Rewrite</button>
                    </span>
                  </div>
                  <div className="ic-label"><span className="ic-label-row">Title<CopyIcon text={s.copy.title} what="title" /></span><input className="input" aria-label="Title" value={s.copy.title} maxLength={70} onChange={e => set({ copy: { ...s.copy!, title: e.target.value }, confidence: null })} /></div>
                  <div className="ic-label"><span className="ic-label-row">Description<CopyIcon text={s.copy.description} what="description" /></span><textarea className="input" aria-label="Description" rows={4} value={s.copy.description} maxLength={320} onChange={e => set({ copy: { ...s.copy!, description: e.target.value }, confidence: null })} /></div>
                  <div className="ic-label"><span className="ic-label-row">SEO keywords<CopyIcon text={s.copy.keywords.join(", ")} what="SEO keywords" /></span><input className="input" aria-label="SEO keywords" value={s.copy.keywords.join(", ")} onChange={e => set({ copy: { ...s.copy!, keywords: e.target.value.split(",").map(k => k.trim()).filter(Boolean) } })} /></div>
                  <div className="ic-label"><span className="ic-label-row">Hashtags<CopyIcon text={s.copy.hashtags.join(" ")} what="hashtags" /></span><input className="input" aria-label="Hashtags" value={s.copy.hashtags.join(" ")} onChange={e => set({ copy: { ...s.copy!, hashtags: e.target.value.split(/\s+/).filter(Boolean) } })} /></div>
                </div>
              ) : (
                <div className="sc sc-empty"><p>No post copy yet.</p><button type="button" className="btn btn-sm" onClick={() => void rewriteCopy()} disabled={busy === "copy"}>{busy === "copy" ? <><Loader2 size={15} className="spin" /> Writing</> : "Write the post copy"}</button></div>
              ))}
              {tab === "change" && (
                <div className="ws-change">
                  <label htmlFor="ws-change">Describe the change <Tip text={`Describe what to change and the image model edits this picture. The rebounder is kept as it is${isPost ? ", and the words on top stay where they are" : ""}. A paid generation.`} /></label>
                  <div className="ws-change-row">
                    <input id="ws-change" className="input" value={change} maxLength={600} onChange={e => setChange(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void editImage(change); }} placeholder="e.g. make it a sunny morning and move her a little to the left" />
                    <button type="button" className="btn" onClick={() => void editImage(change)} disabled={change.trim().length < 3 || !!busy}><Wand2 size={15} /> Change</button>
                  </div>
                  <div className="ic-chips">
                    {QUICK_CHANGES.map(q => <button key={q} type="button" className="chip" disabled={!!busy} onClick={() => void editImage(q)}>{q}</button>)}
                  </div>
                </div>
              )}
            </aside>
          )}
          </div>
        </section>
      </div>

      {/* ── Review and finish ─────────────────────────────────────────────── */}
      {reviewOpen && image && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Review and finish" onClick={() => setReviewOpen(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <header className="modal-head"><h3>Review and finish</h3><button type="button" className="icon-btn" onClick={() => setReviewOpen(false)} aria-label="Close"><X size={18} /></button></header>
            <div className="modal-body ic-modal-body">
              <div className="ic-modal-img"><Composite background={image.url} layers={shownLayers} aspect={aspect} /></div>
              <div className="ic-modal-side">
                <label className="ic-label">Name<input className="input" value={s.name} maxLength={60} onChange={e => set({ name: e.target.value })} placeholder={defaultName(s)} /></label>
                <ul className="ic-checks">
                  <li className={image.verdict === "pass" ? "is-ok" : image.score === null ? "" : "is-warn"}>
                    {image.score === null ? "Product check did not run on this picture. Look at the legs and the wordmark yourself." : `Product check ${image.score}/100${image.verdict === "pass" ? "" : ". Compare the rebounder with its reference photos."}`}
                  </li>
                  <li className="is-ok">{placementLabel}, {size.replace("x", " × ")}</li>
                  <li className={s.confidence ? (s.confidence.score >= 70 ? "is-ok" : "is-warn") : ""}>{s.confidence ? `Confidence ${s.confidence.score} out of 100` : "Not scored yet"}</li>
                  {isPost && <li className={s.copy ? "is-ok" : "is-warn"}>{s.copy ? "Title, description and SEO keywords written" : "No post copy yet"}</li>}
                </ul>
                {isPost && s.copy && (
                  <div className="ic-copy is-read">
                    <strong>{s.copy.title}</strong>
                    <p>{s.copy.description}</p>
                    <p className="ic-tags">{s.copy.hashtags.join(" ")}</p>
                    <p className="ic-keys"><span>SEO keywords</span>{s.copy.keywords.join(", ")}</p>
                  </div>
                )}
                <p className="ic-note">Nothing is published from here. Download the files and post them where you normally do.</p>
              </div>
            </div>
            <footer className="modal-foot">
              <button type="button" className="btn" onClick={() => { setReviewOpen(false); setEditText(isPost); }}><PenLine size={16} /> Keep editing</button>
              <span className="grow" />
              <button type="button" className="btn" onClick={doSaveDraft}><Save size={16} /> Save draft</button>
              {isPost && s.copy && <CopyButton text={copyAsText(s.copy)} label="Copy the post text" />}
              <button type="button" className="btn btn-primary" onClick={() => void exportImage()} disabled={busy === "export"}>{busy === "export" ? <Loader2 size={16} className="spin" /> : <Download size={16} />} Download image</button>
            </footer>
          </div>
        </div>
      )}

      {zoom && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Full screen view" onClick={() => setZoom(null)}>
          <button type="button" className="icon-btn lightbox-x" onClick={() => setZoom(null)} aria-label="Close"><X size={20} /></button>
          <div className="lightbox-body" style={{ "--ar": zoom === "post" ? aspect : 1 } as React.CSSProperties} onClick={e => e.stopPropagation()}>
            {zoom === "post" && image
              ? <Composite background={image.url} layers={shownLayers} aspect={aspect} />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={zoom} alt="Reference photo" />}
          </div>
          {zoom === "post" && <span className="lightbox-cap">{placementLabel} · {ratioLabel} · {size.replace("x", " × ")}</span>}
        </div>
      )}

      {tourOpen && <Tour steps={isPost ? STUDIO_TOUR : STUDIO_TOUR.filter(x => x.target !== "[data-tour='words']")} onClose={closeTour} />}

      {toast && <div className="toast" role="status"><Check size={16} /> {toast}</div>}
    </div>
  );
}
