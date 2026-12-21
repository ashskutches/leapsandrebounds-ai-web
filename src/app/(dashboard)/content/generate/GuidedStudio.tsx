"use client";
/**
 * GuidedStudio: Image Studio for people who do not write prompts.
 *
 * One panel, top to bottom: rebounder, person, scene, colours, prompt, generate.
 * Everything has a sensible default, so the page can generate on the first click;
 * the less common choices (angle, mood, framing, model) sit behind "More".
 *
 * The scene is editable. The rebounder is not: its rules are added on the
 * server on every generation and shown here read-only.
 *
 * Choices come from GET /admin/studio/options, so questions, themes and models
 * are edited in one place (the API).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, Loader2, Lock, Plus, Sparkles, Trash2, Upload, UserRound, Wand2 } from "lucide-react";

const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL || "http://localhost:3001";

// ── Types (mirrors of /admin/studio responses) ───────────────────────────────

interface StudioModel { id: string; label: string; hint: string; maxRefs: number; resolutions: string[] }
interface StudioOption { id: string; label: string; text: string }
interface StudioQuestion { id: string; label: string; help: string; allowCustom: boolean; options: StudioOption[] }
interface StudioTheme { id: string; name: string; description: string; swatches: string[] }
interface StudioOptions { models: StudioModel[]; default_model: string; questions: StudioQuestion[]; themes: StudioTheme[] }
interface ProductAngle { view: string; label: string; image_url: string; count: number }
interface StudioProduct {
  product_id: string; title: string; thumbnail: string | null; units: number | null; rank: number;
  ref_count: number; colors: string[]; sizes: string[]; angles: ProductAngle[];
}
interface SetImage { id: string; url: string; view: string; color: string }
interface ReferenceSet { id: string; name: string; thumbnail: string | null; colors: string[]; image_count: number; images: SetImage[] }
interface Avatar { id: string; name: string; description: string; image_url: string }
interface LockPreview {
  matched: boolean; warnings: string[]; sections: string[]; prompt: string;
  references: { image_url: string; view: string | null }[];
}

export interface GuidedPayload {
  prompt: string;
  product_id?: string;
  reference_set_id?: string;
  color?: string;
  size_label?: string;
  shot_type?: string;
  engine: string;
  size: string;
  resolution: string;
  count: number;
  realism: boolean;
  full_product: boolean;
  color_theme?: string;
  preferred_views?: string[];
  person_reference_url?: string;
}

/** What is picked as "the rebounder": a library product, or a set of hand-picked photos. */
type Pick = { kind: "set"; id: string } | { kind: "product"; id: string };

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BOT_URL}${path}`, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Request failed (${res.status})`);
  return json as T;
}
const postJson = <T,>(path: string, body: unknown) =>
  getJson<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** A short product name for a card: the storefront titles are long SEO strings. */
function shortTitle(title: string): string {
  // Split on separators with a space around them, so "No-slip" stays whole.
  const t = title.split(/\s[|\-\u2013\u2014]\s|\s?\|\s?|,\s/)[0]!.trim();
  return t.length > 34 ? `${t.slice(0, 32)}…` : t;
}
// Judged on the short name: the socks listing says "for all rebounders" further along its title.
const isRebounder = (p: { title: string }) => /rebounder|trampoline/i.test(shortTitle(p.title));

const FORMATS = [
  { id: "square", label: "Square", size: "1024x1024", w: 14, h: 14 },
  { id: "landscape", label: "Landscape", size: "1792x1024", w: 20, h: 12 },
  { id: "portrait", label: "Portrait", size: "1024x1792", w: 11, h: 18 },
] as const;

/** The dot shown for a frame or accent colour. */
const COLOR_DOT: Record<string, string> = {
  white: "#f3f3f0", silver: "#c9ccd1", grey: "#8d9299", black: "#1d1d1f", gold: "#d8a93f", mint: "#bfe5c8",
  teal: "#6fd3cc", blue: "#3b82f6", navy: "#1e3a8a", green: "#22a35a", orange: "#f08a24", red: "#dc3b3b",
  pink: "#ee7fb1", purple: "#8b5cf6", yellow: "#f4d03f",
};

/** Asked up front. The rest wait behind "More options". */
const MAIN_QUESTIONS = ["setting", "person", "light"];
const DEFAULT_ANSWERS: Record<string, string> = { setting: "living_room", person: "bouncing", light: "morning", shot: "wide", format: "square" };

function Row({ label, children, action }: { label: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="gs-row">
      <div className="gs-row-label"><span>{label}</span>{action}</div>
      <div className="gs-row-body">{children}</div>
    </section>
  );
}

function Chip({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return <button type="button" className={`gs-chip${active ? " is-on" : ""}`} onClick={onClick} aria-pressed={active} title={title}>{children}</button>;
}

// ── Main ─────────────────────────────────────────────────────────────────────

export default function GuidedStudio({ generating, onGenerate }: {
  generating: boolean;
  onGenerate: (payload: GuidedPayload) => void;
}) {
  const [options, setOptions] = useState<StudioOptions | null>(null);
  const [products, setProducts] = useState<StudioProduct[]>([]);
  const [sets, setSets] = useState<ReferenceSet[]>([]);
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [avatarIdeas, setAvatarIdeas] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pick, setPick] = useState<Pick | null>(null);
  const [showOthers, setShowOthers] = useState(false);
  const [views, setViews] = useState<string[]>([]);
  const [anglesOpen, setAnglesOpen] = useState(false);
  const [color, setColor] = useState("");
  const [avatarId, setAvatarId] = useState("");
  const [idea, setIdea] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>(DEFAULT_ANSWERS);
  const [customOpen, setCustomOpen] = useState<Record<string, boolean>>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const [themeId, setThemeId] = useState("");
  const [suggested, setSuggested] = useState<string[]>([]);

  const [scene, setScene] = useState("");
  const [sceneEdited, setSceneEdited] = useState(false);
  const [composing, setComposing] = useState(false);
  const [lock, setLock] = useState<LockPreview | null>(null);
  const [lockOpen, setLockOpen] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [model, setModel] = useState("");
  const [resolution, setResolution] = useState("1K");
  const [count, setCount] = useState(1);
  const [realism, setRealism] = useState(true);

  const [addingAvatar, setAddingAvatar] = useState(false);
  const [newAvatar, setNewAvatar] = useState("");
  const [avatarBusy, setAvatarBusy] = useState<"" | "generate" | "upload" | "starter">("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [refBusy, setRefBusy] = useState(false);
  const avatarFile = useRef<HTMLInputElement>(null);
  const refFile = useRef<HTMLInputElement>(null);

  const product = useMemo(() => (pick?.kind === "product" ? products.find(p => p.product_id === pick.id) ?? null : null), [products, pick]);
  const set = useMemo(() => (pick?.kind === "set" ? sets.find(s => s.id === pick.id) ?? null : null), [sets, pick]);
  const avatar = useMemo(() => avatars.find(a => a.id === avatarId) ?? null, [avatars, avatarId]);
  const theme = useMemo(() => options?.themes.find(t => t.id === themeId) ?? null, [options, themeId]);
  const noPerson = answers.person === "none";
  const colors = set ? set.colors : product ? product.colors : [];

  const loadProducts = useCallback(async () => {
    const out = await getJson<{ products: StudioProduct[] }>("/admin/studio/products");
    setProducts(out.products);
    return out.products;
  }, []);
  const loadSets = useCallback(async () => {
    const out = await getJson<{ sets: ReferenceSet[] }>("/admin/studio/reference-sets");
    setSets(out.sets);
    return out.sets;
  }, []);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const [opts, prods, rsets, avs] = await Promise.all([
          getJson<StudioOptions>("/admin/studio/options"),
          loadProducts(),
          loadSets(),
          getJson<{ avatars: Avatar[]; suggestions: string[] }>("/admin/studio/avatars"),
        ]);
        if (dead) return;
        setOptions(opts);
        setModel(opts.default_model);
        setAvatars(avs.avatars);
        setAvatarIdeas(avs.suggestions ?? []);
        // Hand-picked photos come first: they are the ones that show the legs clearly.
        const firstSet = rsets.find(s => s.image_count > 0);
        const firstProduct = prods.find(p => isRebounder(p) && p.angles.length > 0) ?? prods.find(isRebounder) ?? prods[0];
        if (firstSet) setPick({ kind: "set", id: firstSet.id });
        else if (firstProduct) setPick({ kind: "product", id: firstProduct.product_id });
      } catch (err) {
        if (!dead) setLoadError(err instanceof Error ? err.message : "Could not load Image Studio");
      }
    })();
    return () => { dead = true; };
  }, [loadProducts, loadSets]);

  // A different rebounder has its own colours and angles.
  const pickKey = pick ? `${pick.kind}:${pick.id}` : "";
  useEffect(() => { setViews([]); setColor(""); setAnglesOpen(false); }, [pickKey]);
  // A set is one frame colour per image, so one is always chosen.
  useEffect(() => { if (set && !color && set.colors[0]) setColor(set.colors[0]); }, [set, color]);

  const setAnswer = (qid: string, value: string) => setAnswers(prev => ({ ...prev, [qid]: value }));

  // ── Theme suggestions ──────────────────────────────────────────────────────
  const answersKey = JSON.stringify(answers);
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const out = await postJson<{ themes: StudioTheme[] }>("/admin/studio/themes/suggest", { idea, answers, ai: !!idea.trim() });
        setSuggested(out.themes.map(x => x.id));
      } catch { /* the full list is always there */ }
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idea, answersKey]);

  // ── The scene, rewritten from the choices until somebody edits it ──────────
  const compose = useCallback(async (polish: boolean) => {
    setComposing(true);
    try {
      const out = await postJson<{ scene: string }>("/admin/studio/compose", {
        idea, answers, polish, ...(avatarId ? { avatar_id: avatarId } : {}),
      });
      setScene(out.scene);
      setSceneEdited(false);
    } catch { /* keep what is in the box */ }
    setComposing(false);
  }, [idea, answers, avatarId]);

  useEffect(() => {
    if (sceneEdited || !options) return;
    const t = setTimeout(() => { void compose(false); }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idea, answersKey, avatarId, sceneEdited, options]);

  const shotType = answers.shot === "detail" ? "detail" : answers.shot === "banner" ? "banner" : noPerson ? "packshot" : "lifestyle";
  const personUrl = avatar && !noPerson ? avatar.image_url : "";
  const format = FORMATS.find(f => f.id === answers.format) ?? FORMATS[0];

  /** The part of a request that says which rebounder, and how it must look. */
  const productFields = useMemo(() => ({
    ...(set ? { reference_set_id: set.id } : {}),
    ...(product ? { product_id: product.product_id } : {}),
    ...(color ? { color } : {}),
    ...(views.length && product ? { preferred_views: views } : {}),
    ...(personUrl ? { person_reference_url: personUrl } : {}),
    ...(theme ? { color_theme: theme.description } : {}),
    shot_type: shotType,
    realism,
    full_product: shotType !== "detail",
  }), [set, product, color, views, personUrl, theme, shotType, realism]);

  // ── What the server adds: the rebounder lock, read-only ────────────────────
  useEffect(() => {
    if (!scene.trim() || !pick) { setLock(null); return; }
    const t = setTimeout(async () => {
      try {
        const out = await postJson<LockPreview>("/admin/generate/preview", { prompt: scene.trim(), ...productFields });
        setLock(out.matched ? out : null);
      } catch { setLock(null); }
    }, 700);
    return () => clearTimeout(t);
  }, [scene, pick, productFields]);

  // ── Avatars ────────────────────────────────────────────────────────────────
  const fail = (err: unknown, fallback: string) => setNote({ text: err instanceof Error ? err.message : fallback, bad: true });

  const makeAvatar = async () => {
    if (!newAvatar.trim() || avatarBusy) return;
    setAvatarBusy("generate"); setNote(null);
    try {
      const out = await postJson<{ avatar: Avatar }>("/admin/studio/avatars/generate", { description: newAvatar });
      setAvatars(prev => [out.avatar, ...prev]);
      setAvatarId(out.avatar.id);
      setNewAvatar(""); setAddingAvatar(false);
    } catch (err) { fail(err, "Could not make the avatar"); }
    setAvatarBusy("");
  };

  const uploadAvatar = async (file: File) => {
    setAvatarBusy("upload"); setNote(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("name", file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 40));
      form.append("description", newAvatar.trim() || "the person in the reference image");
      const out = await getJson<{ avatar: Avatar }>("/admin/studio/avatars/upload", { method: "POST", body: form });
      setAvatars(prev => [out.avatar, ...prev]);
      setAvatarId(out.avatar.id);
      setAddingAvatar(false);
    } catch (err) { fail(err, "Upload failed"); }
    setAvatarBusy("");
  };

  const makeStarterSet = async () => {
    setAvatarBusy("starter"); setNote(null);
    try {
      const out = await getJson<{ avatars: Avatar[]; failed: string[] }>("/admin/studio/avatars/starter", { method: "POST" });
      setAvatars(out.avatars);
      if (out.failed?.length) setNote({ text: `${out.failed.length} could not be made. The rest are saved.`, bad: true });
    } catch (err) { fail(err, "Could not make the starter set"); }
    setAvatarBusy("");
  };

  const deleteAvatar = async (id: string) => {
    try {
      await getJson(`/admin/studio/avatars/${id}`, { method: "DELETE" });
      setAvatars(prev => prev.filter(a => a.id !== id));
      if (avatarId === id) setAvatarId("");
    } catch (err) { fail(err, "Could not remove the avatar"); }
  };

  // ── A new photo of the rebounder, saved straight away ──────────────────────
  const uploadRef = async (file: File) => {
    if (!pick) return;
    setRefBusy(true); setNote(null);
    try {
      const form = new FormData();
      form.append("file", file);
      if (set) {
        form.append("color", color);
        form.append("view", "hero_three_quarter");
        await getJson(`/admin/studio/reference-sets/${set.id}/upload`, { method: "POST", body: form });
        await loadSets();
        setNote({ text: `Photo saved to "${set.name}"${color ? ` as ${color}` : ""}. It is used from the next image.` });
      } else if (product) {
        form.append("product_title", product.title);
        await getJson(`/admin/products/refs/${product.product_id}/upload`, { method: "POST", body: form });
        await loadProducts();
        setNote({ text: "Photo saved to this product. Its angle is labelled in the background." });
      }
    } catch (err) { fail(err, "Upload failed"); }
    setRefBusy(false);
  };

  const canGenerate = !!scene.trim() && !!pick && !generating;
  const submit = () => {
    if (!canGenerate) return;
    onGenerate({
      prompt: scene.trim(),
      engine: model || options?.default_model || "gpt-image-2",
      size: format.size,
      resolution: count > 1 ? "1K" : resolution,
      count,
      ...productFields,
    });
  };

  if (loadError) {
    return <div className="gs-state gs-state-bad" role="alert"><AlertCircle size={15} /> Image Studio could not load: {loadError}<style>{CSS}</style></div>;
  }
  if (!options) {
    return <div className="gs-state"><Loader2 size={15} className="gs-spin" /> Loading the studio…<style>{CSS}</style></div>;
  }

  const rebounders = products.filter(isRebounder);
  const others = products.filter(p => !isRebounder(p));
  const shownProducts = showOthers ? products : rebounders.length ? rebounders : products;
  const questions = options.questions.filter(q => q.id !== "format");
  const visibleQuestions = questions.filter(q => moreOpen || MAIN_QUESTIONS.includes(q.id));
  const themeOrder = [...suggested, ...options.themes.map(t => t.id).filter(id => !suggested.includes(id))];
  const currentModel = options.models.find(m => m.id === model);
  const setThumbs = set ? set.images.filter(i => !color || i.color === color).slice(0, 6) : [];

  return (
    <div className="gs">
      {/* ── Rebounder ─────────────────────────────────────────────────────── */}
      <Row label="Rebounder">
        <div className="gs-cards">
          {sets.filter(s => s.image_count > 0).map(s => {
            const on = pick?.kind === "set" && pick.id === s.id;
            return (
              <button key={s.id} type="button" className={`gs-card${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => setPick({ kind: "set", id: s.id })}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="gs-card-img">{s.thumbnail && <img src={s.thumbnail} alt="" loading="lazy" />}{on && <i><Check size={11} /></i>}</span>
                <strong>{s.name}</strong>
                <small>{s.image_count} photos · exact legs</small>
              </button>
            );
          })}
          {shownProducts.map(p => {
            const on = pick?.kind === "product" && pick.id === p.product_id;
            return (
              <button key={p.product_id} type="button" className={`gs-card${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => setPick({ kind: "product", id: p.product_id })}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="gs-card-img">{p.thumbnail && <img src={p.thumbnail} alt="" loading="lazy" />}{on && <i><Check size={11} /></i>}</span>
                <strong>{shortTitle(p.title)}</strong>
                <small>{p.units !== null ? `${p.units.toLocaleString()} sold in 90 days` : `${p.ref_count} photos`}</small>
              </button>
            );
          })}
        </div>

        <div className="gs-line">
          {colors.length > 0 && (
            <div className="gs-dots" role="group" aria-label={set ? "Frame colour" : "Colour"}>
              {!set && <Chip active={!color} onClick={() => setColor("")}>Any colour</Chip>}
              {colors.map(c => (
                <button key={c} type="button" className={`gs-dot${color === c ? " is-on" : ""}`} aria-pressed={color === c} onClick={() => setColor(c)} title={c}>
                  <span style={{ background: COLOR_DOT[c] ?? "#888" }} />{c}
                </button>
              ))}
            </div>
          )}
          <span className="gs-spacer" />
          {product && product.angles.length > 0 && (
            <button type="button" className="gs-link" onClick={() => setAnglesOpen(o => !o)}>{anglesOpen ? "Hide angles" : views.length ? `Angle: ${views.length} picked` : "Pick an angle"}</button>
          )}
          <button type="button" className="gs-link" onClick={() => refFile.current?.click()} disabled={refBusy}>
            {refBusy ? <Loader2 size={12} className="gs-spin" /> : <Upload size={12} />} Add a photo
          </button>
          {others.length > 0 && (
            <button type="button" className="gs-link" onClick={() => setShowOthers(v => !v)}>{showOthers ? "Rebounders only" : "Other products"}</button>
          )}
          <input ref={refFile} type="file" accept="image/jpeg,image/png,image/webp" hidden
            onChange={e => { const f = e.target.files?.[0]; if (f) void uploadRef(f); e.target.value = ""; }} />
        </div>

        {set && setThumbs.length > 0 && (
          <div className="gs-thumbs" aria-label="Reference photos used">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {setThumbs.map(i => <img key={i.id} src={i.url} alt={i.view.replace(/_/g, " ")} title={i.view.replace(/_/g, " ")} loading="lazy" />)}
            <span>These photos define the rebounder. Legs, frame and wordmark are copied from them.</span>
          </div>
        )}

        {product && anglesOpen && (
          <div className="gs-angles">
            {product.angles.map(a => {
              const on = views.includes(a.view);
              return (
                <button key={a.view} type="button" className={`gs-angle${on ? " is-on" : ""}`} aria-pressed={on}
                  onClick={() => setViews(prev => on ? prev.filter(v => v !== a.view) : [...prev, a.view])}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.image_url} alt="" loading="lazy" /><span>{a.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </Row>

      {/* ── Person ────────────────────────────────────────────────────────── */}
      <Row label="Person">
        <div className="gs-avatars">
          <button type="button" className={`gs-avatar${!avatarId ? " is-on" : ""}`} onClick={() => setAvatarId("")} aria-pressed={!avatarId}>
            <span className="gs-avatar-ph"><UserRound size={20} /></span><small>Anyone</small>
          </button>
          {avatars.map(a => (
            <div key={a.id} className={`gs-avatar${a.id === avatarId ? " is-on" : ""}`}>
              <button type="button" onClick={() => setAvatarId(a.id)} aria-pressed={a.id === avatarId} title={a.description}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.image_url} alt={a.description} loading="lazy" /><small>{a.name}</small>
              </button>
              <button type="button" className="gs-avatar-x" onClick={() => void deleteAvatar(a.id)} aria-label={`Remove ${a.name}`}><Trash2 size={10} /></button>
            </div>
          ))}
          <button type="button" className="gs-avatar" onClick={() => setAddingAvatar(v => !v)} aria-expanded={addingAvatar}>
            <span className="gs-avatar-ph gs-avatar-add"><Plus size={20} /></span><small>New</small>
          </button>
        </div>

        {addingAvatar && (
          <div className="gs-add">
            <input autoFocus value={newAvatar} onChange={e => setNewAvatar(e.target.value)} maxLength={220}
              placeholder="Describe the person, e.g. a woman in her 50s with short grey hair"
              onKeyDown={e => { if (e.key === "Enter") void makeAvatar(); }} aria-label="Describe a new person" />
            <button type="button" className="gs-btn" onClick={() => void makeAvatar()} disabled={!newAvatar.trim() || !!avatarBusy}>
              {avatarBusy === "generate" ? <><Loader2 size={13} className="gs-spin" /> Making…</> : "Generate"}
            </button>
            <button type="button" className="gs-btn gs-btn-quiet" onClick={() => avatarFile.current?.click()} disabled={!!avatarBusy}>
              {avatarBusy === "upload" ? <Loader2 size={13} className="gs-spin" /> : <Upload size={13} />} Upload
            </button>
            <input ref={avatarFile} type="file" accept="image/jpeg,image/png,image/webp" hidden
              onChange={e => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); e.target.value = ""; }} />
            {!newAvatar && avatarIdeas.length > 0 && (
              <div className="gs-ideas">{avatarIdeas.slice(0, 3).map(s => <button key={s} type="button" onClick={() => setNewAvatar(s)}>{s}</button>)}</div>
            )}
            {avatars.length === 0 && (
              <button type="button" className="gs-link" onClick={() => void makeStarterSet()} disabled={!!avatarBusy}>
                {avatarBusy === "starter" ? <><Loader2 size={12} className="gs-spin" /> Making six people, about two minutes…</> : "Or create a starter set of six people"}
              </button>
            )}
          </div>
        )}
      </Row>

      {/* ── Scene ─────────────────────────────────────────────────────────── */}
      <Row label="Scene">
        <input className="gs-idea" value={idea} onChange={e => setIdea(e.target.value)} maxLength={600}
          placeholder="Optional: a simple idea, e.g. a quick bounce before the school run" aria-label="Your idea" />
        <div className="gs-qs">
          {visibleQuestions.map(q => {
            const value = answers[q.id] ?? "";
            const isCustom = !!value && !q.options.some(o => o.id === value);
            return (
              <div key={q.id} className="gs-q">
                <span title={q.help}>{q.label}</span>
                <div className="gs-chips">
                  {q.options.map(o => (
                    <Chip key={o.id} active={value === o.id} onClick={() => { setAnswer(q.id, o.id); setCustomOpen(p => ({ ...p, [q.id]: false })); }}>{o.label}</Chip>
                  ))}
                  {q.allowCustom && (customOpen[q.id] || isCustom ? (
                    <input className="gs-custom" autoFocus={!isCustom} value={isCustom ? value : ""} maxLength={300} placeholder="Type your own"
                      aria-label={`${q.label} (your own answer)`} onChange={e => setAnswer(q.id, e.target.value)} />
                  ) : (
                    <button type="button" className="gs-chip gs-chip-add" onClick={() => setCustomOpen(p => ({ ...p, [q.id]: true }))}>Other</button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <button type="button" className="gs-link" onClick={() => setMoreOpen(o => !o)}>{moreOpen ? "Fewer options" : "More options (mood, framing)"}</button>
      </Row>

      {/* ── Colours ───────────────────────────────────────────────────────── */}
      <Row label="Colours">
        <div className="gs-themes">
          <button type="button" className={`gs-theme${!themeId ? " is-on" : ""}`} onClick={() => setThemeId("")} aria-pressed={!themeId}>
            <span className="gs-sw gs-sw-none" />Natural
          </button>
          {themeOrder.map(id => {
            const t = options.themes.find(x => x.id === id);
            if (!t) return null;
            return (
              <button key={t.id} type="button" className={`gs-theme${themeId === t.id ? " is-on" : ""}`} onClick={() => setThemeId(t.id)}
                aria-pressed={themeId === t.id} title={`${t.description}${suggested.includes(t.id) ? " (suggested for this scene)" : ""}`}>
                <span className="gs-sw">{t.swatches.map(s => <i key={s} style={{ background: s }} />)}</span>{t.name}
                {suggested.includes(t.id) && <b aria-label="Suggested" />}
              </button>
            );
          })}
        </div>
        <p className="gs-hint">For the room, clothes and light. The rebounder keeps its own colours. A dot marks the ones suggested for your scene.</p>
      </Row>

      {/* ── Prompt ────────────────────────────────────────────────────────── */}
      <Row label="Prompt" action={
        <button type="button" className="gs-link" onClick={() => void compose(true)} disabled={composing}>
          {composing ? <Loader2 size={12} className="gs-spin" /> : <Wand2 size={12} />} Rewrite
        </button>
      }>
        <textarea className="gs-scene" value={scene} rows={4} aria-label="Scene prompt" placeholder="Your scene appears here."
          onChange={e => { setScene(e.target.value); setSceneEdited(true); }} />
        {sceneEdited && (
          <p className="gs-hint">You edited this, so it stays as written. <button type="button" className="gs-link" onClick={() => void compose(false)}>Reset from my choices</button></p>
        )}
        <button type="button" className={`gs-lock${lock ? " is-set" : ""}`} onClick={() => lock && setLockOpen(o => !o)} aria-expanded={lockOpen}>
          <Lock size={12} />
          {lock ? `Rebounder locked to ${lock.references.length} reference photo${lock.references.length === 1 ? "" : "s"}. Your prompt cannot change it.` : "The rebounder is locked to its reference photos."}
          {lock && <ChevronDown size={12} style={{ transform: lockOpen ? "rotate(180deg)" : "none" }} />}
        </button>
        {lock && lockOpen && (
          <div className="gs-lock-body">
            <div className="gs-thumbs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {lock.references.map(r => <img key={r.image_url} src={r.image_url} alt={r.view ?? "reference"} title={r.view ?? ""} loading="lazy" />)}
            </div>
            <details><summary>Full prompt sent to the model</summary><pre>{lock.prompt}</pre></details>
          </div>
        )}
        {lock?.warnings.map(w => <p key={w} className="gs-hint gs-warn">{w}</p>)}
      </Row>

      {note && <p className={`gs-note${note.bad ? " is-bad" : ""}`} role="status">{note.text}</p>}

      {/* ── Generate ──────────────────────────────────────────────────────── */}
      <footer className="gs-foot">
        <div className="gs-formats" role="group" aria-label="Shape">
          {FORMATS.map(f => (
            <button key={f.id} type="button" className={answers.format === f.id ? "is-on" : ""} aria-pressed={answers.format === f.id}
              onClick={() => setAnswer("format", f.id)} title={f.label}>
              <i style={{ width: f.w, height: f.h }} />{f.label}
            </button>
          ))}
        </div>
        <button type="button" className="gs-link" onClick={() => setSettingsOpen(o => !o)} aria-expanded={settingsOpen}>
          {currentModel?.label ?? "Model"}{count > 1 ? ` · ${count} drafts` : ""} <ChevronDown size={12} style={{ transform: settingsOpen ? "rotate(180deg)" : "none" }} />
        </button>
        <span className="gs-spacer" />
        <button type="button" className="gs-go" onClick={submit} disabled={!canGenerate}>
          {generating ? <><Loader2 size={15} className="gs-spin" /> Generating…</> : <><Sparkles size={15} /> Generate{count > 1 ? ` ${count} drafts` : ""}</>}
        </button>
        {settingsOpen && (
          <div className="gs-settings">
            <label>Model
              <select value={model} onChange={e => setModel(e.target.value)}>
                {options.models.map(m => <option key={m.id} value={m.id}>{m.label}{m.id === options.default_model ? " (default)" : ""}</option>)}
              </select>
            </label>
            <label>Drafts
              <select value={count} onChange={e => setCount(Number(e.target.value))}>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}</select>
            </label>
            <label>Detail
              <select value={count > 1 ? "1K" : resolution} onChange={e => setResolution(e.target.value)} disabled={count > 1}>
                {(currentModel?.resolutions ?? ["1K", "2K"]).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="gs-check"><input type="checkbox" checked={realism} onChange={e => setRealism(e.target.checked)} /> Real photo look</label>
            {currentModel && <p className="gs-hint">{currentModel.hint}</p>}
          </div>
        )}
      </footer>

      <style>{CSS}</style>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
// Scoped by the `gs-` prefix. Colours are the app's own tokens (globals.css).

const CSS = `
.gs { background: var(--bg-elevated); border: 1px solid rgba(255,255,255,0.07); border-radius: 16px; margin-bottom: 2rem; }
.gs-row { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 4px 20px; padding: 18px 22px; border-bottom: 1px solid rgba(255,255,255,0.055); }
.gs-row-label { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding-top: 3px; }
.gs-row-label > span { font-size: 13px; font-weight: 700; color: var(--text-primary); }
.gs-row-body { min-width: 0; display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.gs-row-body > * { max-width: 100%; }
.gs-spacer { flex: 1; }
.gs-hint { margin: 0; font-size: 11.5px; line-height: 1.5; color: var(--text-muted); }
.gs-warn { color: var(--accent-amber); }
.gs-note { margin: 0; padding: 10px 22px; font-size: 12px; color: var(--accent-emerald); border-bottom: 1px solid rgba(255,255,255,0.055); }
.gs-note.is-bad { color: var(--accent-rose); }
.gs-state { display: flex; align-items: center; gap: 10px; padding: 22px; margin-bottom: 2rem; border-radius: 16px; font-size: 13px; color: var(--text-secondary); background: var(--bg-elevated); border: 1px solid rgba(255,255,255,0.07); }
.gs-state-bad { color: var(--accent-rose); }
.gs-spin { animation: gs-spin 1s linear infinite; }
@keyframes gs-spin { to { transform: rotate(360deg); } }

.gs-link { display: inline-flex; align-items: center; gap: 5px; padding: 0; background: none; border: none; cursor: pointer; font: inherit; font-size: 12px; font-weight: 600; color: var(--text-muted); transition: color .15s; }
.gs-link:hover:not(:disabled) { color: var(--accent-amber); }
.gs-link:disabled { opacity: .5; cursor: wait; }
.gs-line { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; width: 100%; }

/* rebounder cards */
.gs-cards { display: flex; gap: 10px; flex-wrap: wrap; }
.gs-card { width: 158px; padding: 0; background: none; border: none; cursor: pointer; text-align: left; display: flex; flex-direction: column; gap: 2px; color: var(--text-secondary); }
.gs-card-img { position: relative; display: block; aspect-ratio: 4 / 3; border-radius: 10px; overflow: hidden; background: #fff; outline: 2px solid transparent; outline-offset: 2px; transition: outline-color .15s; margin-bottom: 5px; }
.gs-card-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.gs-card-img i { position: absolute; right: 6px; top: 6px; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; background: var(--accent-orange); color: #1a1a1c; }
.gs-card:hover .gs-card-img { outline-color: rgba(255,255,255,0.25); }
.gs-card.is-on .gs-card-img { outline-color: var(--accent-orange); }
.gs-card strong { font-size: 12.5px; font-weight: 700; line-height: 1.3; color: var(--text-primary); }
.gs-card small { font-size: 11px; color: var(--text-muted); }

.gs-dots { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.gs-dot { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 5px; border-radius: 999px; cursor: pointer; font: inherit; font-size: 12px; font-weight: 600; text-transform: capitalize; background: none; border: 1px solid rgba(255,255,255,0.1); color: var(--text-secondary); transition: border-color .15s, color .15s; }
.gs-dot span { width: 16px; height: 16px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.25); }
.gs-dot:hover { border-color: rgba(255,255,255,0.3); }
.gs-dot.is-on { border-color: var(--accent-orange); color: var(--text-primary); }

.gs-thumbs { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.gs-thumbs img { width: 44px; height: 44px; object-fit: cover; border-radius: 7px; background: #fff; }
.gs-thumbs span { font-size: 11.5px; color: var(--text-muted); margin-left: 6px; }
.gs-angles { display: flex; gap: 8px; flex-wrap: wrap; }
.gs-angle { width: 78px; padding: 0; background: none; border: none; cursor: pointer; display: flex; flex-direction: column; gap: 4px; align-items: center; font: inherit; font-size: 10.5px; font-weight: 600; color: var(--text-muted); }
.gs-angle img { width: 78px; height: 78px; object-fit: cover; border-radius: 8px; background: #fff; outline: 2px solid transparent; outline-offset: 2px; }
.gs-angle.is-on { color: var(--text-primary); }
.gs-angle.is-on img { outline-color: var(--accent-orange); }

/* avatars */
.gs-avatars { display: flex; gap: 12px; flex-wrap: wrap; }
.gs-avatar { position: relative; }
.gs-avatar, .gs-avatar > button:first-child { width: 60px; padding: 0; background: none; border: none; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; font: inherit; color: var(--text-muted); }
.gs-avatar img, .gs-avatar-ph { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; object-position: top; display: grid; place-items: center; background: rgba(255,255,255,0.05); outline: 2px solid transparent; outline-offset: 2px; transition: outline-color .15s; }
.gs-avatar-add { border: 1px dashed rgba(255,255,255,0.2); background: none; }
.gs-avatar small { font-size: 11px; font-weight: 600; }
.gs-avatar.is-on { color: var(--text-primary); }
.gs-avatar.is-on img, .gs-avatar.is-on .gs-avatar-ph { outline-color: var(--accent-orange); }
.gs-avatar-x { position: absolute; right: -2px; top: -2px; width: 18px; height: 18px; border-radius: 50%; display: none; place-items: center; padding: 0; background: #1a1a1c; border: 1px solid rgba(255,255,255,0.18); color: var(--accent-rose); cursor: pointer; }
.gs-avatar:hover .gs-avatar-x, .gs-avatar-x:focus-visible { display: grid; }
.gs-add { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; width: 100%; }
.gs-add input { flex: 1; min-width: 240px; }
.gs-ideas { flex-basis: 100%; display: flex; gap: 14px; flex-wrap: wrap; }
.gs-ideas button { background: none; border: none; padding: 0; font: inherit; font-size: 11.5px; color: var(--text-muted); cursor: pointer; text-align: left; }
.gs-ideas button:hover { color: var(--text-primary); }

/* inputs */
.gs-idea, .gs-add input, .gs-custom, .gs-scene, .gs-settings select {
  background: rgba(0,0,0,0.22); border: 1px solid rgba(255,255,255,0.09); border-radius: 10px; color: var(--text-primary);
  font: inherit; font-size: 13px; outline: none; transition: border-color .15s; box-shadow: none !important;
}
.gs-idea:focus, .gs-add input:focus, .gs-custom:focus, .gs-scene:focus, .gs-settings select:focus { border-color: var(--accent-orange) !important; }
.gs-idea, .gs-add input { padding: 9px 12px; }
.gs-idea { width: 100%; }
.gs-scene { width: 100%; padding: 11px 13px; resize: vertical; line-height: 1.6; }
.gs-custom { padding: 5px 11px; font-size: 12px; border-radius: 999px; min-width: 170px; }

/* questions */
.gs-qs { display: grid; gap: 10px; width: 100%; }
.gs-q { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 10px; align-items: start; }
.gs-q > span { font-size: 12px; color: var(--text-muted); line-height: 28px; }
.gs-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.gs-chip { padding: 5px 11px; border-radius: 999px; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; background: none; border: 1px solid rgba(255,255,255,0.1); color: var(--text-secondary); transition: border-color .15s, background .15s, color .15s; }
.gs-chip:hover { border-color: rgba(255,255,255,0.3); color: var(--text-primary); }
.gs-chip.is-on { background: var(--lrb-orange-dim); border-color: var(--accent-orange); color: var(--text-primary); }
.gs-chip-add { border-style: dashed; color: var(--text-muted); }

/* themes */
.gs-themes { display: flex; flex-wrap: wrap; gap: 6px; }
.gs-theme { position: relative; display: inline-flex; align-items: center; gap: 7px; padding: 4px 11px 4px 5px; border-radius: 999px; cursor: pointer; font: inherit; font-size: 12px; font-weight: 600; background: none; border: 1px solid rgba(255,255,255,0.1); color: var(--text-secondary); transition: border-color .15s, color .15s; }
.gs-theme:hover { border-color: rgba(255,255,255,0.3); color: var(--text-primary); }
.gs-theme.is-on { border-color: var(--accent-orange); color: var(--text-primary); background: var(--lrb-orange-dim); }
.gs-sw { display: flex; width: 34px; height: 18px; border-radius: 999px; overflow: hidden; }
.gs-sw i { flex: 1; }
.gs-sw-none { background: repeating-linear-gradient(135deg, rgba(255,255,255,0.12) 0 4px, transparent 4px 8px); }
.gs-theme b { width: 5px; height: 5px; border-radius: 50%; background: var(--accent-amber); }

/* lock */
.gs-lock { display: inline-flex; align-items: center; gap: 7px; padding: 0; background: none; border: none; font: inherit; font-size: 11.5px; color: var(--text-muted); text-align: left; cursor: default; }
.gs-lock.is-set { color: var(--accent-emerald); cursor: pointer; }
.gs-lock-body { width: 100%; display: grid; gap: 8px; }
.gs-lock-body summary { cursor: pointer; font-size: 11.5px; color: var(--text-muted); }
.gs-lock-body pre { margin: 8px 0 0; padding: 10px; max-height: 240px; overflow: auto; white-space: pre-wrap; font-size: 11px; line-height: 1.5; background: rgba(0,0,0,0.3); border-radius: 8px; color: var(--text-secondary); }

/* buttons */
.gs-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 13px; border-radius: 10px; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; background: var(--lrb-orange-dim); border: 1px solid rgba(233,141,32,0.4); color: var(--accent-amber); white-space: nowrap; }
.gs-btn:disabled { opacity: .5; cursor: not-allowed; }
.gs-btn-quiet { background: none; border-color: rgba(255,255,255,0.12); color: var(--text-secondary); }

/* footer */
.gs-foot { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; padding: 16px 22px; }
.gs-formats { display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px; background: rgba(0,0,0,0.22); }
.gs-formats button { display: inline-flex; align-items: center; gap: 7px; padding: 6px 11px; border-radius: 8px; border: none; background: none; cursor: pointer; font: inherit; font-size: 12px; font-weight: 600; color: var(--text-muted); }
.gs-formats button i { border: 1.5px solid currentColor; border-radius: 3px; }
.gs-formats button.is-on { background: rgba(255,255,255,0.08); color: var(--text-primary); }
.gs-go { display: inline-flex; align-items: center; gap: 8px; padding: 11px 24px; border-radius: 11px; border: none; cursor: pointer; background: var(--accent-orange); color: #1a1a1c; font: inherit; font-size: 13.5px; font-weight: 800; transition: background .15s, opacity .15s; }
.gs-go:hover:not(:disabled) { background: var(--accent-amber); }
.gs-go:disabled { opacity: .4; cursor: not-allowed; }
.gs-settings { flex-basis: 100%; display: flex; align-items: flex-end; gap: 14px; flex-wrap: wrap; padding-top: 4px; }
.gs-settings label { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; font-weight: 600; color: var(--text-muted); }
.gs-settings select { padding: 7px 10px; min-width: 92px; appearance: auto; }
.gs-settings .gs-check { flex-direction: row; align-items: center; gap: 7px; padding-bottom: 8px; font-size: 12.5px; color: var(--text-secondary); cursor: pointer; }
.gs-check input { accent-color: var(--accent-orange); width: 15px; height: 15px; }
.gs-settings .gs-hint { flex-basis: 100%; }

.gs button:focus-visible, .gs select:focus-visible, .gs input:focus-visible, .gs textarea:focus-visible { outline: 2px solid var(--accent-orange); outline-offset: 2px; }

@media (max-width: 760px) {
  .gs-row { grid-template-columns: 1fr; padding: 16px; }
  .gs-row-label { flex-direction: row; justify-content: space-between; width: 100%; }
  .gs-q { grid-template-columns: 1fr; gap: 2px; }
  .gs-card { width: calc(50% - 5px); }
  .gs-foot { padding: 14px 16px; }
  .gs-go { width: 100%; justify-content: center; }
}
`;
