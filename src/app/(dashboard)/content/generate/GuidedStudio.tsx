"use client";
/**
 * GuidedStudio: Image Studio for people who do not write prompts.
 *
 * Pick a rebounder and its angle, pick a person, answer a few questions by
 * clicking, pick a colour theme, and the scene is written for you. The scene
 * stays editable; the product rules do not. Those are added on the server on
 * every generation and are shown here read-only, so it is visible that nothing
 * typed in the scene box can change the rebounder.
 *
 * All of the choices come from GET /admin/studio/options, so the questions,
 * themes and models are edited in one place (the API), not here.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check, Loader2, Lock, Plus, RefreshCw, Sparkles, Trash2, Upload, UserRound, Wand2, X, AlertCircle, ChevronDown,
} from "lucide-react";

const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL || "http://localhost:3001";

// ── Types (mirrors of /admin/studio responses) ───────────────────────────────

interface StudioModel { id: string; label: string; hint: string; maxRefs: number; resolutions: string[] }
interface StudioOption { id: string; label: string; text: string }
interface StudioQuestion { id: string; label: string; help: string; allowCustom: boolean; options: StudioOption[] }
interface StudioTheme { id: string; name: string; description: string; swatches: string[] }
interface StudioOptions {
  models: StudioModel[]; default_model: string; questions: StudioQuestion[]; themes: StudioTheme[];
  views: { view: string; label: string }[];
}
interface ProductAngle { view: string; label: string; image_url: string; count: number }
interface StudioProduct {
  product_id: string; title: string; thumbnail: string | null; units: number | null; rank: number;
  ref_count: number; colors: string[]; sizes: string[]; lines: string[]; angles: ProductAngle[];
}
interface Avatar { id: string; name: string; description: string; image_url: string; source: string }
interface LockPreview {
  matched: boolean; product: string | null; shot_type: string; warnings: string[]; sections: string[]; prompt: string;
  references: { image_url: string; view: string | null }[];
}

export interface GuidedPayload {
  prompt: string;
  product_id?: string;
  color?: string;
  size_label?: string;
  shot_type?: string;
  engine: string;
  size: string;
  resolution: string;
  count: number;
  realism: boolean;
  color_theme?: string;
  preferred_views?: string[];
  person_reference_url?: string;
}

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
  return t.length > 44 ? `${t.slice(0, 42)}…` : t;
}

/** The studio opens on the rebounders; accessories are one click away. */
const isRebounder = (p: { title: string }) => /rebounder|trampoline/i.test(p.title);

const FORMAT_SIZES: Record<string, string> = { square: "1024x1024", landscape: "1792x1024", portrait: "1024x1792" };

// ── Small pieces ─────────────────────────────────────────────────────────────

function Step({ n, title, hint, children, aside }: {
  n: number; title: string; hint?: string; children: React.ReactNode; aside?: React.ReactNode;
}) {
  return (
    <section className="gs-step">
      <header className="gs-step-head">
        <span className="gs-step-n">{n}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 className="gs-step-title">{title}</h3>
          {hint && <p className="gs-step-hint">{hint}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

function Chip({ active, onClick, children, title }: {
  active: boolean; onClick: () => void; children: React.ReactNode; title?: string;
}) {
  return (
    <button type="button" className={`gs-chip${active ? " is-on" : ""}`} onClick={onClick} aria-pressed={active} title={title}>
      {children}
    </button>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────

export default function GuidedStudio({ generating, onGenerate }: {
  generating: boolean;
  onGenerate: (payload: GuidedPayload) => void;
}) {
  const [options, setOptions] = useState<StudioOptions | null>(null);
  const [products, setProducts] = useState<StudioProduct[]>([]);
  const [rankedBy, setRankedBy] = useState<string>("");
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [avatarIdeas, setAvatarIdeas] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Choices
  const [productId, setProductId] = useState<string>("");
  const [views, setViews] = useState<string[]>([]);
  const [color, setColor] = useState("");
  const [sizeLabel, setSizeLabel] = useState("");
  const [avatarId, setAvatarId] = useState<string>("");
  const [idea, setIdea] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [customOpen, setCustomOpen] = useState<Record<string, boolean>>({});
  const [themeId, setThemeId] = useState<string>("");
  const [suggested, setSuggested] = useState<string[]>([]);

  // Prompt
  const [scene, setScene] = useState("");
  const [sceneEdited, setSceneEdited] = useState(false);
  const [composing, setComposing] = useState(false);
  const [lock, setLock] = useState<LockPreview | null>(null);
  const [lockOpen, setLockOpen] = useState(false);

  // Output settings
  const [model, setModel] = useState("");
  const [resolution, setResolution] = useState("1K");
  const [count, setCount] = useState(1);
  const [realism, setRealism] = useState(true);

  // Avatar creation
  const [newAvatar, setNewAvatar] = useState("");
  const [avatarBusy, setAvatarBusy] = useState<"" | "generate" | "upload" | "starter">("");
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [refBusy, setRefBusy] = useState(false);
  const [refNote, setRefNote] = useState<string | null>(null);
  const avatarFile = useRef<HTMLInputElement>(null);
  const refFile = useRef<HTMLInputElement>(null);

  const product = useMemo(() => products.find(p => p.product_id === productId) ?? null, [products, productId]);
  const avatar = useMemo(() => avatars.find(a => a.id === avatarId) ?? null, [avatars, avatarId]);
  const theme = useMemo(() => options?.themes.find(t => t.id === themeId) ?? null, [options, themeId]);
  const noPerson = answers.person === "none";

  const loadProducts = useCallback(async () => {
    const out = await getJson<{ products: StudioProduct[]; ranked_by: string }>("/admin/studio/products");
    setProducts(out.products);
    setRankedBy(out.ranked_by);
    return out.products;
  }, []);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const [opts, prods, avs] = await Promise.all([
          getJson<StudioOptions>("/admin/studio/options"),
          loadProducts(),
          getJson<{ avatars: Avatar[]; suggestions: string[] }>("/admin/studio/avatars"),
        ]);
        if (dead) return;
        setOptions(opts);
        setModel(opts.default_model);
        setAvatars(avs.avatars);
        setAvatarIdeas(avs.suggestions ?? []);
        // The best seller is selected to begin with, so the page is never blank.
        const first = prods.find(p => isRebounder(p) && p.angles.length > 0) ?? prods.find(isRebounder) ?? prods[0];
        if (first) setProductId(first.product_id);
      } catch (err) {
        if (!dead) setLoadError(err instanceof Error ? err.message : "Could not load Image Studio");
      }
    })();
    return () => { dead = true; };
  }, [loadProducts]);

  // A new product: its own angles, colours and sizes.
  useEffect(() => { setViews([]); setColor(""); setSizeLabel(""); }, [productId]);

  const setAnswer = (qid: string, value: string) =>
    setAnswers(prev => {
      const next = { ...prev };
      if (next[qid] === value) delete next[qid]; else next[qid] = value;
      return next;
    });

  // ── Theme suggestions, as the idea takes shape ─────────────────────────────
  const answersKey = JSON.stringify(answers);
  useEffect(() => {
    if (!idea.trim() && Object.keys(answers).length === 0) { setSuggested([]); return; }
    const t = setTimeout(async () => {
      try {
        const out = await postJson<{ themes: StudioTheme[] }>("/admin/studio/themes/suggest", { idea, answers });
        setSuggested(out.themes.map(x => x.id));
      } catch { /* suggestions are a convenience; the full list is always there */ }
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idea, answersKey]);

  // ── The scene, rebuilt from the choices until somebody edits it ────────────
  const compose = useCallback(async (polish: boolean) => {
    if (!idea.trim() && Object.keys(answers).length === 0 && !avatarId) return;
    setComposing(true);
    try {
      const out = await postJson<{ scene: string }>("/admin/studio/compose", {
        idea, answers, polish, ...(avatarId ? { avatar_id: avatarId } : {}),
      });
      setScene(out.scene);
      setSceneEdited(false);
    } catch { /* keep whatever is in the box */ }
    setComposing(false);
  }, [idea, answers, avatarId]);

  useEffect(() => {
    if (sceneEdited) return;
    const t = setTimeout(() => { void compose(false); }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idea, answersKey, avatarId, sceneEdited]);

  const shotType = useMemo(() => {
    if (answers.shot === "detail") return "detail";
    if (answers.shot === "banner") return "banner";
    if (noPerson) return "packshot";
    return "lifestyle";
  }, [answers.shot, noPerson]);

  const personUrl = avatar && !noPerson ? avatar.image_url : "";

  // ── What the server will add: the product lock, read-only ──────────────────
  useEffect(() => {
    if (!scene.trim() || !productId) { setLock(null); return; }
    const t = setTimeout(async () => {
      try {
        const out = await postJson<LockPreview>("/admin/generate/preview", {
          prompt: scene.trim(), product_id: productId, shot_type: shotType,
          ...(color ? { color } : {}), ...(sizeLabel ? { size_label: sizeLabel } : {}),
          ...(views.length ? { preferred_views: views } : {}),
          ...(personUrl ? { person_reference_url: personUrl } : {}),
          ...(theme ? { color_theme: theme.description } : {}),
          realism,
        });
        setLock(out.matched ? out : null);
      } catch { setLock(null); }
    }, 700);
    return () => clearTimeout(t);
  }, [scene, productId, shotType, color, sizeLabel, views, personUrl, theme, realism]);

  // ── Avatars ────────────────────────────────────────────────────────────────
  const makeAvatar = async () => {
    if (!newAvatar.trim() || avatarBusy) return;
    setAvatarBusy("generate"); setAvatarError(null);
    try {
      const out = await postJson<{ avatar: Avatar }>("/admin/studio/avatars/generate", { description: newAvatar });
      setAvatars(prev => [out.avatar, ...prev]);
      setAvatarId(out.avatar.id);
      setNewAvatar("");
    } catch (err) { setAvatarError(err instanceof Error ? err.message : "Could not make the avatar"); }
    setAvatarBusy("");
  };

  const uploadAvatar = async (file: File) => {
    setAvatarBusy("upload"); setAvatarError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("name", file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 40));
      form.append("description", newAvatar.trim() || "the person in the reference image");
      const out = await getJson<{ avatar: Avatar }>("/admin/studio/avatars/upload", { method: "POST", body: form });
      setAvatars(prev => [out.avatar, ...prev]);
      setAvatarId(out.avatar.id);
    } catch (err) { setAvatarError(err instanceof Error ? err.message : "Upload failed"); }
    setAvatarBusy("");
  };

  const makeStarterSet = async () => {
    setAvatarBusy("starter"); setAvatarError(null);
    try {
      const out = await getJson<{ avatars: Avatar[]; failed: string[] }>("/admin/studio/avatars/starter", { method: "POST" });
      setAvatars(out.avatars);
      if (out.failed?.length) setAvatarError(`${out.failed.length} could not be made. The rest are saved.`);
    } catch (err) { setAvatarError(err instanceof Error ? err.message : "Could not make the starter set"); }
    setAvatarBusy("");
  };

  const deleteAvatar = async (id: string) => {
    try {
      await getJson(`/admin/studio/avatars/${id}`, { method: "DELETE" });
      setAvatars(prev => prev.filter(a => a.id !== id));
      if (avatarId === id) setAvatarId("");
    } catch (err) { setAvatarError(err instanceof Error ? err.message : "Could not remove the avatar"); }
  };

  // ── A new photo of the rebounder, saved to its references ──────────────────
  const uploadRef = async (file: File) => {
    if (!product) return;
    setRefBusy(true); setRefNote(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("product_title", product.title);
      await getJson(`/admin/products/refs/${product.product_id}/upload`, { method: "POST", body: form });
      setRefNote("Saved to this rebounder's reference photos. Its angle is labelled in the background and appears here shortly.");
      await loadProducts();
    } catch (err) { setRefNote(err instanceof Error ? err.message : "Upload failed"); }
    setRefBusy(false);
  };

  const canGenerate = !!scene.trim() && !!productId && !generating;

  const submit = () => {
    if (!canGenerate) return;
    onGenerate({
      prompt: scene.trim(),
      product_id: productId,
      shot_type: shotType,
      engine: model || options?.default_model || "gpt-image-2",
      size: FORMAT_SIZES[answers.format ?? ""] ?? "1024x1024",
      resolution: count > 1 ? "1K" : resolution,
      count,
      realism,
      ...(color ? { color } : {}),
      ...(sizeLabel ? { size_label: sizeLabel } : {}),
      ...(views.length ? { preferred_views: views } : {}),
      ...(personUrl ? { person_reference_url: personUrl } : {}),
      ...(theme ? { color_theme: theme.description } : {}),
    });
  };

  if (loadError) {
    return (
      <div className="gs-error" role="alert">
        <AlertCircle size={15} />
        <span>Image Studio could not load: {loadError}</span>
        <style>{CSS}</style>
      </div>
    );
  }
  if (!options) {
    return (
      <div className="gs-loading"><Loader2 size={16} className="gs-spin" /> Loading the studio…<style>{CSS}</style></div>
    );
  }

  const rebounders = products.filter(isRebounder);
  const others = rebounders.length ? products.length - rebounders.length : 0;
  const shown = showAll || !rebounders.length ? products : rebounders;
  const themeOrder = [...suggested, ...options.themes.map(t => t.id).filter(id => !suggested.includes(id))];
  const currentModel = options.models.find(m => m.id === model);

  return (
    <div className="gs">
      {/* 1 ── Trampoline ─────────────────────────────────────────────────── */}
      <Step n={1} title="Choose the rebounder"
        hint={rankedBy === "units_90d" ? "Best sellers first, by units sold in the last 90 days." : "Rebounders with the most reference photos first."}>
        <div className="gs-products">
          {shown.map(p => (
            <button key={p.product_id} type="button" onClick={() => setProductId(p.product_id)}
              className={`gs-product${p.product_id === productId ? " is-on" : ""}`} aria-pressed={p.product_id === productId}>
              <div className="gs-product-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.thumbnail ? <img src={p.thumbnail} alt="" loading="lazy" /> : <span>No photo</span>}
                {p.rank === 1 && p.units !== null && <em>Best seller</em>}
                {p.product_id === productId && <i><Check size={12} /></i>}
              </div>
              <strong>{shortTitle(p.title)}</strong>
              <small>
                {p.units !== null ? `${p.units.toLocaleString()} sold · ` : ""}{p.ref_count} reference photo{p.ref_count === 1 ? "" : "s"}
              </small>
            </button>
          ))}
        </div>
        {others > 0 && (
          <button type="button" className="gs-more" onClick={() => setShowAll(v => !v)}>
            {showAll ? "Show rebounders only" : `Show ${others} other product${others === 1 ? "" : "s"}`}
          </button>
        )}

        {product && (
          <div className="gs-sub">
            <div className="gs-row">
              <span className="gs-label">Angle</span>
              {product.angles.length === 0 && <span className="gs-muted">No labelled angles for this product yet. All its reference photos are used.</span>}
              <div className="gs-angles">
                {product.angles.map(a => {
                  const on = views.includes(a.view);
                  return (
                    <button key={a.view} type="button" className={`gs-angle${on ? " is-on" : ""}`} aria-pressed={on}
                      onClick={() => setViews(prev => on ? prev.filter(v => v !== a.view) : [...prev, a.view])}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={a.image_url} alt="" loading="lazy" />
                      <span>{a.label}</span>
                      {on && <i>{views.indexOf(a.view) + 1}</i>}
                    </button>
                  );
                })}
                <button type="button" className="gs-angle gs-angle-add" onClick={() => refFile.current?.click()} disabled={refBusy}>
                  {refBusy ? <Loader2 size={16} className="gs-spin" /> : <Upload size={16} />}
                  <span>Add a photo</span>
                </button>
                <input ref={refFile} type="file" accept="image/jpeg,image/png,image/webp" hidden
                  onChange={e => { const f = e.target.files?.[0]; if (f) void uploadRef(f); e.target.value = ""; }} />
              </div>
            </div>
            {views.length > 0 && <p className="gs-muted">The angle you pick first leads. Every other angle is still sent, so the rebounder stays accurate.</p>}
            {refNote && <p className="gs-note">{refNote}</p>}

            {(product.colors.length > 0 || product.sizes.length > 0) && (
              <div className="gs-row gs-row-wrap">
                {product.colors.length > 0 && (
                  <div className="gs-inline">
                    <span className="gs-label">Colour</span>
                    <Chip active={!color} onClick={() => setColor("")}>As photographed</Chip>
                    {product.colors.map(c => <Chip key={c} active={color === c} onClick={() => setColor(c)}>{c}</Chip>)}
                  </div>
                )}
                {product.sizes.length > 0 && (
                  <div className="gs-inline">
                    <span className="gs-label">Size</span>
                    <Chip active={!sizeLabel} onClick={() => setSizeLabel("")}>Any</Chip>
                    {["40", "48"].map(s => <Chip key={s} active={sizeLabel === s} onClick={() => setSizeLabel(s)}>{s}&quot;</Chip>)}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Step>

      {/* 2 ── Avatar ─────────────────────────────────────────────────────── */}
      <Step n={2} title="Choose the person" hint="The person you pick appears in the photo. Skip this for a new, unnamed person.">
        <div className="gs-avatars">
          <button type="button" className={`gs-avatar gs-avatar-none${!avatarId ? " is-on" : ""}`} onClick={() => setAvatarId("")} aria-pressed={!avatarId}>
            <div><UserRound size={22} /></div>
            <span>Anyone</span>
          </button>
          {avatars.map(a => (
            <div key={a.id} className={`gs-avatar${a.id === avatarId ? " is-on" : ""}`}>
              <button type="button" onClick={() => setAvatarId(a.id)} aria-pressed={a.id === avatarId} title={a.description}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.image_url} alt={a.description} loading="lazy" />
                <span>{a.name}</span>
              </button>
              <button type="button" className="gs-avatar-x" onClick={() => void deleteAvatar(a.id)} aria-label={`Remove ${a.name}`}>
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>

        {avatars.length === 0 && (
          <div className="gs-empty">
            <span>No avatars yet.</span>
            <button type="button" className="gs-btn" onClick={() => void makeStarterSet()} disabled={!!avatarBusy}>
              {avatarBusy === "starter" ? <><Loader2 size={13} className="gs-spin" /> Making six people, about two minutes…</> : <><Sparkles size={13} /> Create a starter set of six</>}
            </button>
          </div>
        )}

        <div className="gs-newavatar">
          <input value={newAvatar} onChange={e => setNewAvatar(e.target.value)} maxLength={220}
            placeholder="Describe a new person, e.g. a woman in her 50s with short grey hair"
            onKeyDown={e => { if (e.key === "Enter") void makeAvatar(); }} aria-label="Describe a new avatar" />
          <button type="button" className="gs-btn" onClick={() => void makeAvatar()} disabled={!newAvatar.trim() || !!avatarBusy}>
            {avatarBusy === "generate" ? <><Loader2 size={13} className="gs-spin" /> Making…</> : <><Plus size={13} /> Generate</>}
          </button>
          <button type="button" className="gs-btn gs-btn-ghost" onClick={() => avatarFile.current?.click()} disabled={!!avatarBusy}>
            {avatarBusy === "upload" ? <Loader2 size={13} className="gs-spin" /> : <Upload size={13} />} Upload
          </button>
          <input ref={avatarFile} type="file" accept="image/jpeg,image/png,image/webp" hidden
            onChange={e => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); e.target.value = ""; }} />
        </div>
        {avatarIdeas.length > 0 && !newAvatar && (
          <div className="gs-ideas">
            {avatarIdeas.slice(0, 4).map(s => <button key={s} type="button" onClick={() => setNewAvatar(s)}>{s}</button>)}
          </div>
        )}
        {avatarError && <p className="gs-note gs-note-bad">{avatarError}</p>}
        {avatar && noPerson && <p className="gs-note">“No person” is selected below, so {avatar.name} will not appear.</p>}
      </Step>

      {/* 3 ── Idea and questions ─────────────────────────────────────────── */}
      <Step n={3} title="Describe the idea" hint="Type a simple idea, click answers, or both.">
        <textarea className="gs-idea" value={idea} onChange={e => setIdea(e.target.value)} rows={2} maxLength={600}
          placeholder="A simple idea, e.g. mum getting a quick bounce in before the school run" aria-label="Your idea" />
        <div className="gs-questions">
          {options.questions.map(q => {
            const value = answers[q.id] ?? "";
            const isCustom = !!value && !q.options.some(o => o.id === value);
            return (
              <div key={q.id} className="gs-q">
                <span className="gs-label" title={q.help}>{q.label}</span>
                <div className="gs-chips">
                  {q.options.map(o => (
                    <Chip key={o.id} active={value === o.id} title={o.text || undefined}
                      onClick={() => { setAnswer(q.id, o.id); setCustomOpen(p => ({ ...p, [q.id]: false })); }}>
                      {o.label}
                    </Chip>
                  ))}
                  {q.allowCustom && (customOpen[q.id] || isCustom ? (
                    <input className="gs-custom" autoFocus={!isCustom} value={isCustom ? value : ""} maxLength={300}
                      placeholder="Type your own" aria-label={`${q.label} (your own answer)`}
                      onChange={e => setAnswers(prev => {
                        const next = { ...prev };
                        if (e.target.value) next[q.id] = e.target.value; else delete next[q.id];
                        return next;
                      })} />
                  ) : (
                    <button type="button" className="gs-chip gs-chip-add" onClick={() => setCustomOpen(p => ({ ...p, [q.id]: true }))}>
                      <Plus size={11} /> Other
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Step>

      {/* 4 ── Colour theme ───────────────────────────────────────────────── */}
      <Step n={4} title="Pick a colour theme" hint="For the room, clothes and light. The rebounder keeps its own colours.">
        <div className="gs-themes">
          <button type="button" className={`gs-theme${!themeId ? " is-on" : ""}`} onClick={() => setThemeId("")} aria-pressed={!themeId}>
            <div className="gs-swatches gs-swatches-none" />
            <strong>No theme</strong>
          </button>
          {themeOrder.map(id => {
            const t = options.themes.find(x => x.id === id);
            if (!t) return null;
            return (
              <button key={t.id} type="button" className={`gs-theme${themeId === t.id ? " is-on" : ""}`}
                onClick={() => setThemeId(t.id)} aria-pressed={themeId === t.id} title={t.description}>
                <div className="gs-swatches">{t.swatches.map(s => <span key={s} style={{ background: s }} />)}</div>
                <strong>{t.name}</strong>
                {suggested.includes(t.id) && <em>Suggested</em>}
              </button>
            );
          })}
        </div>
      </Step>

      {/* 5 ── Prompt ─────────────────────────────────────────────────────── */}
      <Step n={5} title="Check the prompt" hint="Written from your choices. Edit it freely; it only describes the scene."
        aside={
          <div className="gs-aside">
            <button type="button" className="gs-btn gs-btn-ghost" onClick={() => void compose(false)} disabled={composing} title="Rebuild from your choices">
              <RefreshCw size={12} className={composing ? "gs-spin" : ""} /> Rebuild
            </button>
            <button type="button" className="gs-btn" onClick={() => void compose(true)} disabled={composing}>
              {composing ? <Loader2 size={12} className="gs-spin" /> : <Wand2 size={12} />} Write it naturally
            </button>
          </div>
        }>
        <div className="gs-prompt">
          <div className="gs-attached">
            {(product && (views.length ? product.angles.filter(a => views.includes(a.view)) : product.angles.slice(0, 1))).map(a => (
              <figure key={a.view} title={`Rebounder, ${a.label.toLowerCase()}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.image_url} alt="" /><figcaption>{a.label}</figcaption>
              </figure>
            ))}
            {avatar && !noPerson && (
              <figure title={avatar.description}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={avatar.image_url} alt="" /><figcaption>{avatar.name}</figcaption>
                <button type="button" onClick={() => setAvatarId("")} aria-label={`Remove ${avatar.name}`}><X size={9} /></button>
              </figure>
            )}
            {theme && (
              <figure title={theme.description}>
                <div className="gs-swatches gs-swatches-fig">{theme.swatches.map(s => <span key={s} style={{ background: s }} />)}</div>
                <figcaption>{theme.name}</figcaption>
                <button type="button" onClick={() => setThemeId("")} aria-label="Remove the colour theme"><X size={9} /></button>
              </figure>
            )}
          </div>
          <textarea value={scene} rows={5} aria-label="Scene prompt"
            placeholder="Your scene appears here as you choose. You can also just type one."
            onChange={e => { setScene(e.target.value); setSceneEdited(true); }} />
          {sceneEdited && <p className="gs-muted">You edited this, so it will not be rewritten when you change an answer. Use Rebuild to start again from your choices.</p>}
        </div>

        <div className={`gs-lock${lock ? "" : " is-idle"}`}>
          <button type="button" className="gs-lock-head" onClick={() => setLockOpen(o => !o)} aria-expanded={lockOpen}>
            <Lock size={13} />
            <strong>Rebounder lock</strong>
            <span>
              {lock
                ? `Always added: same legs, frame, mat, colours and wordmark, from ${lock.references.length} reference photo${lock.references.length === 1 ? "" : "s"}.`
                : "Added to every image. It appears here once there is a scene."}
            </span>
            <ChevronDown size={13} style={{ transform: lockOpen ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
          </button>
          {lock && lockOpen && (
            <div className="gs-lock-body">
              <p>These parts are written by the system and cannot be edited here. Only the scene, the angle, the light and the person change.</p>
              <ul>{lock.sections.filter(s => s !== "SCENE").map(s => <li key={s}>{s.toLowerCase()}</li>)}</ul>
              <div className="gs-lock-refs">
                {lock.references.map(r => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={r.image_url} src={r.image_url} alt={r.view ?? "reference"} title={r.view ?? ""} loading="lazy" />
                ))}
              </div>
              <details><summary>Full prompt sent to the model</summary><pre>{lock.prompt}</pre></details>
            </div>
          )}
          {lock?.warnings.map(w => <p key={w} className="gs-note">{w}</p>)}
        </div>
      </Step>

      {/* 6 ── Generate ───────────────────────────────────────────────────── */}
      <section className="gs-go">
        <label>
          <span className="gs-label">Model</span>
          <select value={model} onChange={e => setModel(e.target.value)}>
            {options.models.map(m => <option key={m.id} value={m.id}>{m.label}{m.id === options.default_model ? " (default)" : ""}</option>)}
          </select>
        </label>
        <label>
          <span className="gs-label">Drafts</span>
          <select value={count} onChange={e => setCount(Number(e.target.value))}>
            {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label>
          <span className="gs-label">Detail</span>
          <select value={count > 1 ? "1K" : resolution} onChange={e => setResolution(e.target.value)} disabled={count > 1}
            title={count > 1 ? "Drafts are always 1K. Pick one draft to make at higher detail." : undefined}>
            {(currentModel?.resolutions ?? ["1K", "2K"]).map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="gs-check">
          <input type="checkbox" checked={realism} onChange={e => setRealism(e.target.checked)} />
          <span>Real photo look</span>
        </label>
        <div style={{ flex: 1 }} />
        <button type="button" className="gs-generate" onClick={submit} disabled={!canGenerate}>
          {generating ? <><Loader2 size={15} className="gs-spin" /> Generating…</> : <><Sparkles size={15} /> Generate {count > 1 ? `${count} drafts` : "image"}</>}
        </button>
        {currentModel && <p className="gs-muted gs-go-hint">{currentModel.hint}</p>}
      </section>

      <style>{CSS}</style>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
// Scoped by the `gs-` prefix. Colours come from the app's own tokens
// (globals.css), so the studio follows the dashboard and not its own palette.

const CSS = `
.gs { display: flex; flex-direction: column; gap: 14px; margin-bottom: 2rem; }
.gs-step, .gs-go {
  background: var(--bg-elevated); border: 1px solid rgba(255,255,255,0.07); border-radius: 14px; padding: 18px 20px;
}
.gs-step-head { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
.gs-step-n {
  flex: none; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center;
  font-size: 12px; font-weight: 800; color: var(--accent-orange); background: var(--lrb-orange-dim);
}
.gs-step-title { margin: 0; font-size: 14px; font-weight: 800; color: var(--text-primary); line-height: 24px; }
.gs-step-hint { margin: 0; font-size: 12px; color: var(--text-muted); }
.gs-aside { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.gs-label { font-size: 11px; font-weight: 700; color: var(--text-muted); white-space: nowrap; }
.gs-muted { margin: 8px 0 0; font-size: 11.5px; color: var(--text-muted); line-height: 1.5; }
.gs-note { margin: 8px 0 0; font-size: 12px; color: var(--accent-amber); line-height: 1.5; }
.gs-note-bad { color: var(--accent-rose); }
.gs-loading, .gs-error {
  display: flex; align-items: center; gap: 10px; padding: 22px; border-radius: 14px; font-size: 13px;
  background: var(--bg-elevated); border: 1px solid rgba(255,255,255,0.07); color: var(--text-secondary); margin-bottom: 2rem;
}
.gs-error { color: var(--accent-rose); border-color: rgba(244,63,94,0.25); }
.gs-spin { animation: gs-spin 1s linear infinite; }
@keyframes gs-spin { to { transform: rotate(360deg); } }

/* products */
.gs-products { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
.gs-product {
  display: flex; flex-direction: column; gap: 6px; padding: 8px; text-align: left; cursor: pointer;
  background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px;
  color: var(--text-primary); transition: border-color .15s, background .15s;
}
.gs-product:hover { border-color: rgba(255,255,255,0.2); }
.gs-product.is-on { border-color: var(--accent-orange); background: var(--lrb-orange-dim); }
.gs-product-img { position: relative; aspect-ratio: 4 / 3; border-radius: 8px; overflow: hidden; background: #fff; display: grid; place-items: center; }
.gs-product-img img { width: 100%; height: 100%; object-fit: cover; }
.gs-more {
  margin-top: 10px; background: none; border: none; padding: 0; cursor: pointer; font-size: 11.5px; color: var(--text-muted);
  text-decoration: underline; text-decoration-color: rgba(255,255,255,0.15); text-underline-offset: 3px;
}
.gs-more:hover { color: var(--text-primary); }
.gs-product-img span { font-size: 11px; color: #888; }
.gs-product-img em {
  position: absolute; left: 6px; top: 6px; font-style: normal; font-size: 10px; font-weight: 800;
  padding: 2px 7px; border-radius: 999px; background: var(--accent-orange); color: #1a1a1c;
}
.gs-product-img i, .gs-angle i {
  position: absolute; right: 6px; top: 6px; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center;
  background: var(--accent-orange); color: #1a1a1c; font-style: normal; font-size: 10px; font-weight: 800;
}
.gs-product strong { font-size: 12.5px; font-weight: 700; line-height: 1.3; }
.gs-product small { font-size: 11px; color: var(--text-muted); }

.gs-sub { margin-top: 14px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.06); }
.gs-row { display: flex; align-items: flex-start; gap: 12px; }
.gs-row > .gs-label { line-height: 28px; width: 44px; flex: none; }
.gs-row-wrap { flex-wrap: wrap; gap: 10px 26px; margin-top: 12px; }
.gs-inline { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.gs-angles { display: flex; gap: 8px; flex-wrap: wrap; }
.gs-angle {
  position: relative; width: 92px; padding: 5px 5px 6px; display: flex; flex-direction: column; gap: 4px; align-items: center;
  background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; cursor: pointer;
  color: var(--text-secondary); font-size: 10.5px; font-weight: 600; transition: border-color .15s;
}
.gs-angle img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 6px; background: #fff; }
.gs-angle:hover { border-color: rgba(255,255,255,0.2); }
.gs-angle.is-on { border-color: var(--accent-orange); color: var(--text-primary); }
.gs-angle-add { justify-content: center; border-style: dashed; min-height: 108px; color: var(--text-muted); }
.gs-angle-add:disabled { cursor: wait; opacity: .6; }

/* chips */
.gs-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.gs-chip {
  padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; text-transform: none;
  background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.1); color: var(--text-secondary);
  transition: border-color .15s, background .15s, color .15s; display: inline-flex; align-items: center; gap: 4px;
}
.gs-chip:hover { border-color: rgba(255,255,255,0.25); color: var(--text-primary); }
.gs-chip.is-on { background: var(--lrb-orange-dim); border-color: var(--accent-orange); color: var(--text-primary); }
.gs-chip-add { border-style: dashed; color: var(--text-muted); }
.gs-custom, .gs-newavatar input, .gs-idea, .gs-prompt textarea, .gs-go select {
  background: rgba(0,0,0,0.25); border: 1px solid rgba(255,255,255,0.1); border-radius: 9px; color: var(--text-primary);
  font: inherit; font-size: 13px; outline: none; transition: border-color .15s;
}
.gs-custom:focus, .gs-newavatar input:focus, .gs-idea:focus, .gs-prompt textarea:focus, .gs-go select:focus { border-color: var(--accent-orange); }
.gs-custom { padding: 5px 10px; font-size: 12px; min-width: 190px; border-radius: 999px; }

/* avatars */
.gs-avatars { display: flex; gap: 10px; flex-wrap: wrap; }
.gs-avatar { position: relative; width: 78px; }
.gs-avatar > button:first-child, .gs-avatar-none {
  width: 78px; padding: 0; background: none; border: none; cursor: pointer; display: flex; flex-direction: column;
  align-items: center; gap: 5px; color: var(--text-secondary); font-size: 11px; font-weight: 600;
}
.gs-avatar img, .gs-avatar-none > div {
  width: 70px; height: 70px; border-radius: 50%; object-fit: cover; object-position: top;
  border: 2px solid rgba(255,255,255,0.1); transition: border-color .15s; background: rgba(255,255,255,0.04);
}
.gs-avatar-none > div { display: grid; place-items: center; color: var(--text-muted); border-style: dashed; }
.gs-avatar.is-on img, .gs-avatar-none.is-on > div { border-color: var(--accent-orange); }
.gs-avatar.is-on, .gs-avatar-none.is-on { color: var(--text-primary); }
.gs-avatar-x {
  position: absolute; right: 2px; top: 0; width: 20px; height: 20px; border-radius: 50%; display: none; place-items: center;
  background: #1a1a1c; border: 1px solid rgba(255,255,255,0.15); color: var(--accent-rose); cursor: pointer; padding: 0;
}
.gs-avatar:hover .gs-avatar-x, .gs-avatar-x:focus-visible { display: grid; }
.gs-empty { display: flex; align-items: center; gap: 12px; margin-top: 12px; font-size: 12px; color: var(--text-muted); flex-wrap: wrap; }
.gs-newavatar { display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
.gs-newavatar input { flex: 1; min-width: 240px; padding: 8px 12px; }
.gs-ideas { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.gs-ideas button {
  background: none; border: none; padding: 0; font-size: 11.5px; color: var(--text-muted); cursor: pointer;
  text-decoration: underline; text-decoration-color: rgba(255,255,255,0.15); text-underline-offset: 3px; text-align: left;
}
.gs-ideas button:hover { color: var(--text-primary); }

/* buttons */
.gs-btn {
  display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 9px; font-size: 12px; font-weight: 700;
  cursor: pointer; background: var(--lrb-orange-dim); border: 1px solid rgba(233,141,32,0.4); color: var(--accent-amber);
  transition: background .15s, opacity .15s; white-space: nowrap;
}
.gs-btn:hover:not(:disabled) { background: rgba(233,141,32,0.25); }
.gs-btn:disabled { opacity: .5; cursor: not-allowed; }
.gs-btn-ghost { background: rgba(255,255,255,0.03); border-color: rgba(255,255,255,0.12); color: var(--text-secondary); }
.gs-btn-ghost:hover:not(:disabled) { background: rgba(255,255,255,0.07); }

/* idea + questions */
.gs-idea { width: 100%; padding: 10px 12px; resize: vertical; line-height: 1.5; }
.gs-questions { display: grid; gap: 12px; margin-top: 14px; }
.gs-q { display: grid; grid-template-columns: 190px 1fr; gap: 10px; align-items: start; }
.gs-q > .gs-label { line-height: 28px; white-space: normal; }

/* themes */
.gs-themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 8px; }
.gs-theme {
  position: relative; display: flex; flex-direction: column; gap: 7px; padding: 8px; cursor: pointer; text-align: left;
  background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; color: var(--text-secondary);
  transition: border-color .15s;
}
.gs-theme:hover { border-color: rgba(255,255,255,0.2); }
.gs-theme.is-on { border-color: var(--accent-orange); color: var(--text-primary); }
.gs-theme strong { font-size: 11.5px; font-weight: 700; }
.gs-theme em { position: absolute; right: 6px; top: 6px; font-style: normal; font-size: 9px; font-weight: 800; padding: 1px 6px; border-radius: 999px; background: #1a1a1c; color: var(--accent-amber); }
.gs-swatches { display: flex; height: 34px; border-radius: 6px; overflow: hidden; }
.gs-swatches span { flex: 1; }
.gs-swatches-none { background: repeating-linear-gradient(135deg, rgba(255,255,255,0.05) 0 6px, transparent 6px 12px); }
.gs-swatches-fig { width: 46px; height: 46px; }

/* prompt */
.gs-prompt { background: rgba(0,0,0,0.25); border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 10px; }
.gs-prompt:focus-within { border-color: var(--accent-orange); }
.gs-attached { display: flex; gap: 8px; flex-wrap: wrap; }
.gs-attached:not(:empty) { margin-bottom: 8px; }
.gs-attached figure { position: relative; margin: 0; width: 46px; }
.gs-attached img { width: 46px; height: 46px; object-fit: cover; border-radius: 6px; background: #fff; display: block; }
.gs-attached figcaption { font-size: 9px; color: var(--text-muted); text-align: center; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gs-attached figure button {
  position: absolute; right: -5px; top: -5px; width: 15px; height: 15px; border-radius: 50%; display: grid; place-items: center; padding: 0;
  background: #1a1a1c; border: 1px solid rgba(255,255,255,0.25); color: var(--text-secondary); cursor: pointer;
}
.gs-prompt textarea { width: 100%; border: none; background: none; padding: 4px; resize: vertical; line-height: 1.6; box-shadow: none !important; }

/* lock */
.gs-lock { margin-top: 10px; border: 1px solid rgba(34,197,94,0.22); background: rgba(34,197,94,0.05); border-radius: 12px; }
.gs-lock.is-idle { border-color: rgba(255,255,255,0.07); background: none; }
.gs-lock-head {
  width: 100%; display: flex; align-items: center; gap: 8px; padding: 10px 12px; background: none; border: none; cursor: pointer;
  color: var(--accent-emerald); text-align: left; font-size: 12px;
}
.gs-lock.is-idle .gs-lock-head { color: var(--text-muted); cursor: default; }
.gs-lock-head strong { font-weight: 800; white-space: nowrap; }
.gs-lock-head span { flex: 1; color: var(--text-secondary); }
.gs-lock-body { padding: 0 12px 12px; font-size: 12px; color: var(--text-secondary); }
.gs-lock-body p { margin: 0 0 8px; }
.gs-lock-body ul { margin: 0 0 10px; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 6px; }
.gs-lock-body li { padding: 2px 9px; border-radius: 999px; background: rgba(255,255,255,0.05); font-size: 11px; text-transform: capitalize; }
.gs-lock-refs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.gs-lock-refs img { width: 44px; height: 44px; object-fit: cover; border-radius: 6px; background: #fff; }
.gs-lock-body summary { cursor: pointer; color: var(--text-muted); font-size: 11.5px; }
.gs-lock-body pre {
  margin: 8px 0 0; padding: 10px; max-height: 260px; overflow: auto; white-space: pre-wrap; font-size: 11px; line-height: 1.5;
  background: rgba(0,0,0,0.3); border-radius: 8px; color: var(--text-secondary);
}
.gs-lock .gs-note { padding: 0 12px 10px; margin: 0; }

/* generate bar */
.gs-go { display: flex; align-items: flex-end; gap: 14px; flex-wrap: wrap; }
.gs-go label { display: flex; flex-direction: column; gap: 5px; }
.gs-go select { padding: 8px 28px 8px 10px; min-width: 96px; appearance: auto; }
.gs-check { flex-direction: row !important; align-items: center; gap: 7px !important; padding-bottom: 9px; font-size: 12.5px; color: var(--text-secondary); cursor: pointer; }
.gs-check input { accent-color: var(--accent-orange); width: 15px; height: 15px; }
.gs-generate {
  display: inline-flex; align-items: center; gap: 8px; padding: 11px 22px; border-radius: 10px; border: none; cursor: pointer;
  background: var(--accent-orange); color: #1a1a1c; font-size: 13.5px; font-weight: 800; transition: background .15s, opacity .15s;
}
.gs-generate:hover:not(:disabled) { background: var(--accent-amber); }
.gs-generate:disabled { opacity: .4; cursor: not-allowed; }
.gs-go-hint { flex-basis: 100%; margin: 0; }

.gs button:focus-visible, .gs select:focus-visible, .gs input:focus-visible { outline: 2px solid var(--accent-orange); outline-offset: 2px; }

@media (max-width: 720px) {
  .gs-step, .gs-go { padding: 14px; }
  .gs-q { grid-template-columns: 1fr; gap: 4px; }
  .gs-row { flex-direction: column; gap: 4px; }
  .gs-generate { width: 100%; justify-content: center; }
}
`;
