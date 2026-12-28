"use client";
/**
 * One batch: choices on the left, everything it has made on the right.
 *
 * Generate hands the work to the server and returns at once, so the page can be
 * closed. A round keeps the shape and prompt it was made with; changes to the
 * form afterwards are for the next one. Words are laid over a picture rather
 * than made into it, so their font, colour and text do follow the form until
 * somebody arranges them by hand on a picture.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Check, CloudOff, Compass, Download, Eye, ImageIcon, Loader2, PenLine, RefreshCw, Sparkles, ThumbsDown, ThumbsUp, X } from "lucide-react";
import CanvasEditor from "../../CanvasEditor";
import Tour, { BATCH_TOUR, useTour } from "../../Tour";
import type { Factor, Score, Suggestion } from "../../ScorePanel";
import { useStudioForm, type Busy } from "../../_hooks/useStudioForm";
import type { StudioData } from "../../_hooks/useStudioData";
import { useBatch, type SaveState } from "../../_hooks/useBatch";
import { asGenerated, autoImage, type Brief, imageWorking, timeLeft, wordsFor, type BatchImage, type Round } from "../../batches";
import {
  CONTENT_TYPES, aspectOf, compositeForScore, copyAsText, defaultName, download, errorText, layersForLayout, patch, post, postCached, renderComposite, samplePicture, slug,
  type CreatorState, type Layer, type PostCopy,
} from "../../lib";
import { NEEDS_REBOUNDER } from "./bits";
import PromptSection from "./PromptSection";
import BriefDialog from "./BriefDialog";
import Rounds from "./Rounds";
import { FormatSection, GoalSection, IdeaSection, ProductSection, WordsSection } from "./sections";
import ResearchSection from "../research/ResearchSection";
import ResearchField, { type Merge } from "../research/ResearchField";
import ResearchDialog, { type Kept } from "../research/ResearchDialog";
import { clearerLayout, readable } from "../../contrast";
import { zip, type ZipEntry } from "../../zip";
import { removeResearch, suggestions, undoResearch, type Form } from "../../research";
import { useResearch } from "../../_hooks/useResearch";
import { FinishDialog, ImprovePanel, PhotoViewer, PostViewer, Shot } from "./stage";

const WORDS = ["headline", "subline", "cta"] as const;
const LAYERS_AFTER_MS = 700;

function Saved({ state, error, onRetry }: { state: SaveState; error: string | null; onRetry: () => void }) {
  if (state === "new") return <span className="bw-save">Nothing saved yet</span>;
  if (state === "conflict" || state === "gone" || (state === "unsaved" && error)) return <button type="button" className="bw-save is-bad" onClick={onRetry} data-tip={error ?? (state === "gone" ? "This batch was deleted." : "Somebody else changed this batch.")} data-tip-side="bottom"><CloudOff size={14} /> Not saved</button>;
  if (state === "saved") return <span className="bw-save"><Check size={14} /> Saved</span>;
  return <span className="bw-save"><Loader2 size={14} className="spin" /> Saving</span>;
}

export default function BatchWorkspace({ startId, onCreated, data, setData }: { startId: string | null; onCreated: (id: string) => void; data: StudioData; setData: Dispatch<SetStateAction<StudioData | null>> }) {
  const router = useRouter();
  const b = useBatch(startId, data, onCreated);
  const { s, set, setQuiet, rounds, setRounds, research } = b;
  const [busy, setBusy] = useState<Busy>("");
  const [asking, setAsking] = useState(false); // a request to make something is on its way
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [briefOf, setBriefOf] = useState<Round | null>(null);
  const [editText, setEditText] = useState(false);
  const [factors, setFactors] = useState<Factor[]>([]);
  const [scoring, setScoring] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [previous, setPrevious] = useState<Record<string, number>>({});
  /** Pictures whose words changed since they were scored. */
  const [stale, setStale] = useState<Record<string, boolean>>({});
  const [own, setOwn] = useState<Record<string, Layer[]>>({});
  const tour = useTour();
  const flash = (text: string, undo?: () => void) => { const t = { text, undo }; setToast(t); setTimeout(() => setToast(x => (x === t ? null : x)), undo ? 9000 : 2600); };

  // ── What is on show ────────────────────────────────────────────────────────
  const all = useMemo(() => rounds.flatMap(r => r.images), [rounds]);
  const current: BatchImage | null = all.find(i => i.id === picked) ?? autoImage(rounds);
  const round = rounds.find(r => r.id === current?.round_id) ?? rounds[0] ?? null;
  const image = current?.status === "ready" && current.url ? current : null;
  /** Written words belong to their round. Once somebody edits them, the batch has one copy. */
  const copy = s.copy ?? round?.copy ?? null;

  // ── Words on the picture ───────────────────────────────────────────────────
  const timers = useRef<Record<string, { t: ReturnType<typeof setTimeout>; send: () => void }>>({});
  const saveLayers = useCallback((id: string, layers: Layer[]) => {
    setOwn(o => ({ ...o, [id]: layers }));
    clearTimeout(timers.current[id]?.t);
    const send = () => {
      delete timers.current[id];
      patch(`/admin/studio/batch-images/${id}`, { layers }).catch(err => setError(errorText(err, "The words on the picture were not saved.")));
    };
    timers.current[id] = { t: setTimeout(send, LAYERS_AFTER_MS), send };
  }, []);
  useEffect(() => { const waiting = timers.current; return () => { for (const w of Object.values(waiting)) { clearTimeout(w.t); w.send(); } }; }, []);
  const arranged = image ? own[image.id] ?? image.layers : null;
  const editLayers = (fn: (l: Layer[]) => Layer[]) => { if (image && arranged) saveLayers(image.id, fn(arranged)); };

  // ── Competitor research ────────────────────────────────────────────────────
  const canResearch = !!data.options.features?.research;
  const study = useResearch(canResearch);
  const [reading, setReading] = useState<string | null>(null); // the run whose report is open
  const [merge, setMerge] = useState<Merge | null>(null);
  /** What was picked and edited in the research window, so closing it loses nothing. */
  const [keep] = useState(() => new Map<string, Kept>());
  const startLayout = CONTENT_TYPES.find(c => c.id === s.contentType)?.layout ?? "text_top";
  const viewRun = research?.run_id ?? study.latest?.run?.id ?? null;
  const applyResearch = (next: Form) => {
    const before: Form = { s, research };
    b.setForm(next); setReading(null); if (reading) keep.delete(reading); f.setPromptOpen(true);
    flash("Research applied", () => b.setForm(x => undoResearch(x, before, next)));
    // After the dialog has gone and given the focus back.
    setTimeout(() => { const el = document.getElementById("ws-research"); el?.scrollIntoView({ block: "center" }); el?.focus(); }, 120);
  };
  const dropResearch = () => {
    const before: Form = { s, research }, after = removeResearch(before, startLayout);
    b.setForm(x => removeResearch(x, startLayout));
    flash("Research removed", () => b.setForm(x => undoResearch(x, before, after)));
  };

  const promptKey = useMemo(() => JSON.stringify([s.scene, s.pick, s.color, s.avatarId, s.themeId, s.placement, s.answers, s.touched, research]), [s, research]);
  const f = useStudioForm({
    s, set, setQuiet, data, setData, copy, editLayers, busy, setBusy, setError, promptKey,
    onMode: () => { setEditText(false); return {}; },
    fullPrompt: async () => {
      const { brief, research: r } = JSON.parse(b.packedJson()) as { brief: unknown; research: unknown };
      const merged = await post<Merge & { request: Record<string, unknown> }>("/admin/studio/batches/preview", { brief, research: r });
      setMerge(merged);
      const out = await postCached<{ matched: boolean; prompt: string; references: unknown[] }>("/admin/generate/preview", merged.request);
      return out.matched ? { references: out.references.length, prompt: out.prompt } : null;
    },
  });
  const { isPost, options } = f;

  /** The picture's own shape while one is on show; otherwise what the form asks for. */
  const placement = options.placements.find(p => p.id === (round?.form?.placement ?? s.placement));
  const shape = round && (current || b.working)
    ? { size: round.size ?? placement?.size ?? f.size, aspect: aspectOf(round.size ?? placement?.size ?? f.size), placementLabel: placement?.label ?? f.placementLabel }
    : { size: f.size, aspect: f.aspect, placementLabel: f.placementLabel };
  // The picture was composed to leave room where its own round's layout puts the words.
  const layoutId = round?.form?.mode === "post" ? round.form.layout : s.layout;
  const words = wordsFor(s, copy);
  const place = useCallback((id: string | undefined, aspect: number) => layersForLayout(options.layouts.find(l => l.id === id), { headline: words.headline, subline: words.subline, cta: words.cta }, { font: s.font, color: s.accent, aspect, withCta: true }),
    [options.layouts, words.headline, words.subline, words.cta, s.font, s.accent]);
  /** The picture on show, small, so the words can be made readable on it. Null inside when the browser cannot read it. */
  const [pixels, setPixels] = useState<{ url: string; data: ImageData | null } | null>(null);
  const wantsPixels = isPost ? image?.url ?? null : null;
  useEffect(() => {
    if (!wantsPixels) return;
    let dead = false;
    samplePicture(wantsPixels).catch(() => null).then(data => { if (!dead) setPixels({ url: wantsPixels, data }); });
    return () => { dead = true; };
  }, [wantsPixels]);
  const measured = !!pixels && pixels.url === image?.url;
  const ownColor = !!s.touched?.includes("accent");
  const { placed, busyPhoto } = useMemo(() => {
    const plain = place(layoutId, shape.aspect), px = measured ? pixels.data : null;
    if (!px) return { placed: plain, busyPhoto: null };
    const r = readable(plain, px, ownColor);
    return { placed: r.layers, busyPhoto: r.busy ? { better: clearerLayout(options.layouts, layoutId, l => place(l.id, shape.aspect), px, ownColor)?.label ?? null } : null };
  }, [place, layoutId, shape.aspect, measured, pixels, ownColor, options.layouts]);
  const shown = isPost ? arranged ?? placed : [];

  const score = image && !stale[image.id] ? image.score : null;
  const shownScore = score && !isPost ? { ...score, suggestions: score.suggestions.filter(x => x.field === "image") } : score;

  // ── Confidence score ───────────────────────────────────────────────────────
  const runScore = async (img: BatchImage, over: { copy?: PostCopy | null; layers?: Layer[]; again?: boolean } = {}) => {
    if (!img.url || !round) return;
    const layers = over.layers ?? shown;
    setScoring(img.id);
    try {
      // The finished post is judged, words placed. If this browser cannot draw it, the plain picture is.
      const composite = isPost && layers.length ? await compositeForScore(img.url, layers).catch(() => undefined) : undefined;
      const out = await post<{ score: Score; factors: Factor[] }>(`/admin/studio/batch-images/${img.id}/score`, {
        ...(composite ? { composite } : {}), brief: { ...(round.form ?? {}), mode: s.mode }, scene: round.scene, copy: isPost ? (over.copy !== undefined ? over.copy : copy) : null,
        on_image: layers.filter(l => l.kind === "text" && l.text).map(l => l.text), again: !!over.again,
      });
      setFactors(out.factors);
      setStale(x => ({ ...x, [img.id]: false }));
      setRounds(rs => rs.map(r => ({ ...r, images: r.images.map(i => (i.id === img.id ? { ...i, score: out.score } : i)) })));
    } catch (err) { setError(errorText(err, "The score could not be worked out")); }
    setScoring(null);
  };
  // The first finished picture of the newest round is scored without asking. The answer is stored, so opening it again costs nothing.
  const tried = useRef(new Set<string>());
  const copyComing = !!round && ["pending", "writing"].includes(round.copy_status) && !s.copy;
  useEffect(() => {
    // One a round, and only for pictures made here (an imported draft has no size): looking at an old one costs nothing.
    const once = image ? (image.score || image.kind === "edited" ? image.id : image.round_id) : "";
    if (!image || !round?.size || tried.current.has(once) || copyComing || (isPost && !measured) || document.hidden) return;
    const known = !!image.score;
    if (known ? factors.length > 0 : round !== rounds[0] || image.kind === "edited" ? !previous[image.id] : round!.images.some(i => i.score)) return;
    const t = setTimeout(() => { tried.current.add(once); void runScore(image); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image?.id, copyComing, rounds, measured]);

  // ── Making things ──────────────────────────────────────────────────────────
  const act = async (run: () => Promise<void>, fallback: string): Promise<boolean> => {
    setAsking(true); setError(null);
    try { await run(); return true; }
    catch (err) { setError(errorText(err, fallback)); return false; }
    finally { setAsking(false); }
  };
  const generate = (count = s.drafts) => act(async () => { await b.generate(count); setPicked(null); setEditText(false); }, "The images could not be started");
  const retry = () => act(async () => { await b.askOnce("retry", () => post(`/admin/studio/batches/${b.id}/retry`, {})); setPicked(null); }, "Those images could not be started again");
  const cancel = () => act(async () => { await post(`/admin/studio/batches/${b.id}/cancel`, {}); await b.refresh(); }, "That could not be cancelled");
  const addFrom = (what: "redo" | "edit", instruction?: string) => act(async () => {
    const before = shownScore?.score;
    const key = await b.askOnce(`${what}:${image!.id}:${instruction ?? ""}`, k => post(`/admin/studio/batch-images/${image!.id}/${what}`, { idempotency_key: k, ...(instruction ? { instruction } : {}) }));
    if (before !== undefined) setPrevious(p => ({ ...p, [key]: before }));
    setPicked(key); setEditText(false);
  }, "That picture could not be started");
  const setVerdict = (verdict: "approved" | "rejected") => {
    if (!image) return;
    const next = image.verdict === verdict ? null : verdict;
    const put = (v: BatchImage["verdict"]) => setRounds(rs => rs.map(r => ({ ...r, images: r.images.map(i => (i.id === image.id ? { ...i, verdict: v } : i)) })));
    put(next);
    patch(`/admin/studio/batch-images/${image.id}`, { verdict: next }).catch(err => { put(image.verdict); setError(errorText(err, "That was not saved")); });
  };

  // ── Copy and suggestions ───────────────────────────────────────────────────
  const setCopy = (next: PostCopy, scored = true) => {
    if (arranged && copy) editLayers(ls => ls.map(l => { const k = l.kind === "text" ? WORDS.find(w => l.text === copy[w]) : undefined; return k ? { ...l, text: next[k] } : l; }));
    set({ copy: next, copyEdited: true });
    if (scored && image) setStale(x => ({ ...x, [image.id]: true }));
  };
  const rewriteCopy = async () => {
    setBusy("copy");
    const out = await f.writeCopy(round?.scene || await f.currentScene().catch(() => s.scene), copy?.headline);
    if (out) setCopy(out); else setError("The copy could not be rewritten. Try again.");
    setBusy("");
  };
  /** Take rewritten copy: into the form's own words where they were typed, onto the picture, and into the post. */
  const takeCopy = (next: PostCopy): Layer[] => {
    const old = { ...wordsFor(s, copy) };
    const typed: Partial<CreatorState> = {};
    for (const k of WORDS) if (s[k] && next[k] !== (copy?.[k] ?? "")) typed[k] = next[k];
    const swap = (ls: Layer[]) => ls.map(l => { const k = l.kind === "text" ? WORDS.find(w => old[w] && l.text === old[w]) : undefined; return k && (typed[k] || !s[k]) ? { ...l, text: next[k] } : l; });
    set({ ...typed, copy: next, copyEdited: true });
    if (arranged) editLayers(swap);
    return swap(arranged ?? placed);
  };
  const applySuggestions = async (list: Suggestion[], id: string) => {
    if (!image || applying || !list.length) return;
    if (list.some(x => x.field === "image") && !s.pick) { setError(NEEDS_REBOUNDER); return; }
    setApplying(id); setError(null);
    try {
      const body = { copy: isPost ? copy : null, brief: f.brief, placement: s.placement, idea: s.idea, scene: round?.scene ?? s.scene };
      const one = id !== "all" ? list[0]! : null;
      const out = one
        ? await post<{ copy?: PostCopy | null; scene_addition?: string }>("/admin/studio/improve", { field: one.field, change: one.change, problem: one.problem, ...body })
        : await post<{ copy?: PostCopy | null; scene_addition?: string }>("/admin/studio/improve-all", { suggestions: list.map(x => ({ field: x.field, change: x.change, problem: x.problem })), ...body });
      const before = shownScore?.score;
      const layers = out.copy ? takeCopy(out.copy) : shown;
      if (out.scene_addition) {
        const scene = `${(await f.currentScene()).trim()} ${out.scene_addition}`;
        // Drawn at once, because Generate saves and sends what is on screen.
        flushSync(() => set({ scene, sceneEdited: true }));
        if (await generate(1)) flash("Making a new image with the changes");
      } else if (out.copy) {
        if (before !== undefined) setPrevious(p => ({ ...p, [image.id]: before }));
        flash(one ? `${one.field === "cta" ? "Button" : one.field.charAt(0).toUpperCase() + one.field.slice(1)} updated` : "All suggestions applied");
        await runScore(image, { copy: out.copy, layers, again: true });
      }
    } catch (err) { setError(errorText(err, "Those changes could not be made")); }
    setApplying(null);
  };

  // ── Files ──────────────────────────────────────────────────────────────────
  // The same name the list gives it, which knows the idea and not the words.
  const title = defaultName({ ...s, copy: null, headline: "" }, b.batch ? new Date(b.batch.created_at) : undefined);
  const exportName = slug(s.name.trim() || title);
  const exportImage = async () => {
    if (!image) return;
    setBusy("export"); setError(null);
    try { download(await renderComposite(image.url!, shown), `${exportName}.png`); flash("Image downloaded"); }
    catch (err) { setError(errorText(err, "The image could not be exported")); }
    setBusy("");
  };
  const liked = all.filter(i => i.verdict === "approved" && i.status === "ready" && i.url);
  /** Every approved picture as it would be downloaded on its own, words included, with the post text. */
  const exportApproved = async () => {
    setBusy("export"); setError(null);
    try {
      const files: ZipEntry[] = [];
      for (const [n, i] of liked.entries()) {
        const r = rounds.find(x => x.id === i.round_id), size = r?.size ?? f.size, text = r?.form?.mode === "image" || !isPost;
        let layers = text ? [] : own[i.id] ?? i.layers;
        if (!layers) {
          const px = await samplePicture(i.url!).catch(() => null), w = wordsFor(s, s.copy ?? r?.copy ?? null);
          layers = layersForLayout(options.layouts.find(l => l.id === (r?.form?.layout ?? s.layout)), w, { font: s.font, color: s.accent, aspect: aspectOf(size), withCta: true });
          if (px) layers = readable(layers, px, ownColor).layers;
        }
        files.push({ name: `${exportName}-${n + 1}.png`, bytes: new Uint8Array(await (await renderComposite(i.url!, layers)).arrayBuffer()) });
      }
      const texts = s.copy ? [s.copy] : [...new Set(liked.map(i => rounds.find(r => r.id === i.round_id)?.copy).filter((c): c is PostCopy => !!c))];
      if (isPost && texts.length) files.push({ name: `${exportName}.txt`, bytes: new TextEncoder().encode(texts.map(copyAsText).join("\n\n----------\n\n")) });
      download(new Blob([zip(files)], { type: "application/zip" }), `${exportName}.zip`);
      flash(`${liked.length} approved image${liked.length === 1 ? "" : "s"} downloaded`);
    } catch (err) { setError(errorText(err, "The images could not be downloaded together")); }
    setBusy("");
  };
  const exportCopy = () => { if (copy) { download(new Blob([copyAsText(copy)], { type: "text/plain" }), `${exportName}.txt`); flash("Copy downloaded"); } };

  // ── Opening ────────────────────────────────────────────────────────────────
  if (b.loadError) {
    return (
      <div className="empty bw-gone">
        <strong>{b.loadError.missing ? "This batch no longer exists" : "This batch could not be opened"}</strong>
        <p>{b.loadError.missing ? "It may have been deleted by somebody on the team." : b.loadError.text}</p>
        <div className="ic-inline">{!b.loadError.missing && <button type="button" className="btn" onClick={b.reload}><RefreshCw size={16} /> Try again</button>}<Link className="btn" href="/studio">Back to batches</Link></div>
      </div>
    );
  }
  if (b.loading) return <div className="ic-wrap" aria-busy="true" aria-label="Opening the batch"><div className="skeleton" style={{ height: 40, width: 280, marginBottom: 24 }} /><div className="ws"><div className="skeleton" style={{ height: 560 }} /><div className="skeleton" style={{ height: 560 }} /></div></div>;

  const newest = rounds[0];
  const counted = newest?.images.filter(i => i.status !== "cancelled") ?? [];
  const ready = counted.filter(i => i.status === "ready").length, failed = counted.filter(i => i.status === "failed").length;
  const making = counted.filter(i => imageWorking(i.status)).length;
  const busyHere = current ? imageWorking(current.status) : making > 0;
  const showPanel = !!image && !editText;
  const generated = asGenerated(image ?? ({} as BatchImage));
  const failure = !image && !busyHere ? (current?.status === "failed" ? current : counted.find(i => i.status === "failed")) : undefined;
  const progress = making ? `${ready} of ${counted.length} ready${failed ? `, ${failed} failed` : ""}` : "";

  return (
    <div className="ic-wrap bw">
      <header className="page-head">
        <div>
          <Link href="/studio" className="link bw-back"><ArrowLeft size={15} /> Batches</Link>
          <h1 className="bw-title">{s.name.trim() || (b.id ? title : "New batch")}</h1>
        </div>
        <div className="ic-head-actions">
          <span role="status"><Saved state={b.saveState} error={b.saveError} onRetry={() => void b.save()} /></span>
          <input className="input ws-name" value={s.name} maxLength={60} onChange={e => set({ name: e.target.value })} placeholder={title} aria-label="Name" data-tip="The name this batch is saved and downloaded under. Leave it and a name is chosen for you." data-tip-side="bottom" />
          <button type="button" className="btn btn-sm" onClick={tour.start} data-tip="A two minute walk through every feature on this page." data-tip-side="bottom"><Compass size={16} /> Tour guide</button>
        </div>
      </header>

      {b.saveState === "gone" && (
        <div className="notice notice-bad bw-conflict" role="alert"><AlertCircle size={16} />
          <span><strong>Somebody deleted this batch.</strong> What you typed is still here. Save it as a new batch to keep it.</span>
          <button type="button" className="btn btn-sm" onClick={() => void act(async () => router.push(`/studio/${await b.saveAsCopy()}`), "The copy could not be saved")} disabled={asking}>Save mine as a copy</button>
        </div>
      )}
      {b.refused && b.saveError && <div className="notice notice-bad bw-conflict" role="alert"><AlertCircle size={16} /><span><strong>This could not be saved.</strong> {b.saveError} It will be tried again when you change something.</span></div>}
      {b.saveState === "conflict" && (
        <div className="notice notice-bad bw-conflict" role="alert"><AlertCircle size={16} />
          <span><strong>Somebody else changed this batch while you were working on it.</strong> Choose which one to carry on with. Nothing is lost if you save yours as a copy.</span>
          <button type="button" className="btn btn-sm" onClick={b.loadTheirs}>Load their version</button>
          <button type="button" className="btn btn-sm" onClick={() => void act(async () => router.push(`/studio/${await b.saveAsCopy()}`), "The copy could not be saved")} disabled={asking}>Save mine as a copy</button>
        </div>
      )}

      <div className="ws">
        <aside className="ws-side" aria-label="What to make">
          <div className="ws-scroll">
            <FormatSection f={f} locked={false} />
            <IdeaSection f={f} />
            <ProductSection f={f} onZoom={setZoom} />
            {isPost && <WordsSection f={f} suggested={suggestions(s, research)} />}
            <GoalSection f={f} />
            {canResearch && <ResearchSection r={study} applied={!!research?.enabled} onView={() => setReading(study.latest?.run?.id ?? viewRun)} />}
            <PromptSection f={f}>
              {research && <ResearchField value={research} merge={merge} onChange={b.setResearch} onView={() => setReading(viewRun)} onRemove={dropResearch} />}
            </PromptSection>
          </div>
          {b.working && <p className="bw-next">Changes here apply to the next images. The ones being made keep their settings.</p>}
          {research?.enabled && <p className="bw-next bw-research"><Check size={14} /> Research applied</p>}
          <div className="ws-go">
            <select className="input" value={s.drafts} onChange={e => set({ drafts: Number(e.target.value) })} aria-label="How many to make" data-tip="Make up to three versions and keep the one you like. Each is a separate paid generation.">
              {[1, 2, 3].map(n => <option key={n} value={n}>{n === 1 ? "1 image" : `${n} images`}</option>)}
            </select>
            <button type="button" className="btn btn-primary btn-lg btn-ai" onClick={() => void generate()} disabled={asking || !!applying || !s.pick || b.saveState === "conflict" || b.saveState === "gone" || !!b.batch?.archived_at}>
              {asking ? <><Loader2 size={16} className="spin" /> Starting</> : !s.pick ? "Pick a rebounder" : <><Sparkles size={16} /> {rounds.length ? "Generate again" : "Generate"}</>}
            </button>
          </div>
        </aside>

        <section className="ws-stage" aria-label="Result">
          {error && <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{error}</span><button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X size={16} /></button></div>}
          {b.batch?.archived_at && <div className="notice"><span>This batch is archived.</span><button type="button" className="link" onClick={() => void act(async () => { await patch(`/admin/studio/batches/${b.id}`, { archived: false }); await b.refresh(); }, "It could not be restored")}>Restore it</button></div>}
          {/* Read out when a picture arrives, not on every look. */}
          <span className="sr-only" role="status">{making ? progress : counted.length ? `Finished. ${ready} ready${failed ? `, ${failed} failed` : ""}.` : ""}</span>
          {making > 0 && !busyHere && <div className="notice bw-progress"><Loader2 size={16} className="spin" /><span><strong>{progress}</strong>{b.secondsLeft !== null ? `, ${timeLeft(b.secondsLeft)}` : ""}. You can keep working or leave this page.</span></div>}

          <div className={`ws-work${showPanel ? " has-panel" : ""}`}>
            <div className="ws-view">
              <div className="ws-canvas" style={{ "--ar": shape.aspect } as CSSProperties}>
                {image ? (
                  editText
                    ? <CanvasEditor background={image.url!} aspect={shape.aspect} layers={shown} onChange={layers => { saveLayers(image.id, layers); setStale(x => ({ ...x, [image.id]: true })); }} avatars={f.avatars} defaultFont={s.font} />
                    : <Shot image={generated} layers={shown} shape={shape} onZoom={() => setZoom("post")} />
                ) : busyHere ? (
                  <div className="ic-placeholder" style={{ aspectRatio: String(shape.aspect) }}>
                    <Loader2 size={22} className="spin" />
                    <strong>{current?.kind === "edited" ? "Changing the picture" : counted.length > 1 ? `Making ${counted.length} images` : "Making the image"}{isPost && copyComing ? " and writing the post" : ""}</strong>
                    <small>{b.secondsLeft !== null ? `${timeLeft(b.secondsLeft).replace(/^./, c => c.toUpperCase())}. ` : ""}You can leave this page. The work carries on.</small>
                    <div className="ic-progress" aria-hidden="true"><i /></div>
                  </div>
                ) : failure ? (
                  <div className="ic-placeholder" style={{ aspectRatio: String(shape.aspect) }}>
                    <AlertCircle size={24} />
                    <strong>{failure.kind === "edited" ? "The picture could not be changed" : "The image could not be made"}</strong>
                    <small>{failure.error}</small>
                    <button type="button" className="btn btn-sm" onClick={() => void retry()} disabled={asking}><RefreshCw size={15} /> Retry failed</button>
                  </div>
                ) : (
                  <div className="ic-placeholder ws-empty" style={{ aspectRatio: String(shape.aspect) }}>
                    <ImageIcon size={26} />
                    <strong>Your {isPost ? "post" : "image"} will appear here</strong>
                    <small>{shape.placementLabel} · {shape.size.replace("x", " × ")}. Press Generate when you are ready.</small>
                  </div>
                )}
              </div>

              {image && (
                <div className="ws-tools">
                  {isPost && <button type="button" className="btn btn-sm" aria-pressed={editText} onClick={() => setEditText(v => !v)} data-tip="The headline and button are placed for you. Open this to move, resize, reword or delete them, or to add a person.">
                    {editText ? <><Check size={15} /> Done editing</> : <><PenLine size={15} /> Edit text</>}
                  </button>}
                  {editText && <button type="button" className="btn btn-sm" onClick={() => { saveLayers(image.id, placed); flash("Text reset from your layout"); }}><RefreshCw size={15} /> Reset text</button>}
                  {!editText && <>
                    <button type="button" className="icon-btn" aria-pressed={image.verdict === "approved"} aria-label="Thumbs up" data-tip="A good one. It becomes the batch's cover." onClick={() => setVerdict("approved")}><ThumbsUp size={16} /></button>
                    <button type="button" className="icon-btn" aria-pressed={image.verdict === "rejected"} aria-label="Thumbs down" data-tip="Not this one." onClick={() => setVerdict("rejected")}><ThumbsDown size={16} /></button>
                    {round?.size && <button type="button" className="btn btn-sm" onClick={() => void addFrom("redo")} disabled={asking} data-tip="Makes this picture again with the same settings. A paid generation."><RefreshCw size={15} /> Redo</button>}
                  </>}
                  <span className="grow" />
                  <button type="button" className="btn btn-sm" onClick={() => void exportImage()} disabled={busy === "export"}>{busy === "export" ? <Loader2 size={15} className="spin" /> : <Download size={15} />} Download</button>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => setReviewOpen(true)}><Eye size={15} /> Finish</button>
                </div>
              )}
              {image && !editText && busyPhoto && !arranged && <p className="ic-note bw-busy">The photo is busy behind the words, so a soft shade was added. {busyPhoto.better ? `"${busyPhoto.better}" would be clearer on this picture.` : "Edit text lets you move them."}</p>}
              {liked.length > 0 && !editText && <button type="button" className="link bw-zip" onClick={() => void exportApproved()} disabled={busy === "export"}>{busy === "export" ? <Loader2 size={15} className="spin" /> : <Download size={15} />} Download {liked.length} approved</button>}
              {rounds.length > 0 && !editText && <Rounds onBrief={setBriefOf} rounds={rounds} current={current?.id ?? null} onPick={id => { setPicked(id); setEditText(false); }} onRetry={() => void retry()} onCancel={() => void cancel()} busy={asking} />}
            </div>
            {showPanel && (
              <ImprovePanel key={image.id} isPost={isPost} score={shownScore} previous={previous[image.id] ?? null} factors={factors} scoring={scoring === image.id} applying={applying}
                onScore={() => void runScore(image, { again: !!image.score })} onApply={sg => void applySuggestions([sg], sg.id)} onApplyAll={() => void applySuggestions(shownScore?.suggestions ?? [], "all")}
                copy={copy} setCopy={setCopy} onRewrite={() => void rewriteCopy()} onExportCopy={exportCopy} copyBusy={busy === "copy" || copyComing}
                copyNote={round?.copy_status === "failed" ? "The post copy could not be written. The pictures are safe." : undefined}
                onChange={text => addFrom("edit", text.trim())} changeBusy={asking} />
            )}
          </div>
        </section>
      </div>

      {reading && <ResearchDialog key={reading} runId={reading} r={study} form={{ s, research }} brief={(JSON.parse(b.packedJson()) as { brief: Brief }).brief} options={options} startLayout={startLayout} keep={keep} onApply={applyResearch} onClose={() => setReading(null)} />}
      {briefOf && <BriefDialog round={briefOf} options={options} onClose={() => setBriefOf(null)} />}
      {reviewOpen && image && (
        <FinishDialog image={generated} layers={shown} shape={shape} isPost={isPost} score={shownScore} copy={copy} name={s.name} namePlaceholder={title} setName={name => set({ name })}
          onClose={() => setReviewOpen(false)} onEdit={() => { setReviewOpen(false); setEditText(isPost); }} onDownload={() => void exportImage()} downloading={busy === "export"} />
      )}
      {zoom === "post" && image && <PostViewer image={image.url!} layers={shown} shape={shape} onClose={() => setZoom(null)} />}
      {zoom && zoom !== "post" && <PhotoViewer url={zoom} onClose={() => setZoom(null)} />}
      {tour.open && <Tour steps={BATCH_TOUR.filter(x => (isPost || x.target !== "[data-tour='words']") && (canResearch || x.target !== "[data-tour='research']"))} onClose={tour.close} />}
      {toast && <div className="toast" role="status"><Check size={16} /> {toast.text}{toast.undo && <button type="button" className="link" onClick={() => { toast.undo!(); setToast(null); }}>Undo</button>}</div>}
    </div>
  );
}
