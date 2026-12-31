"use client";
/**
 * Image Studio with its work kept in this browser: how it runs while batches
 * are switched off in the API. Making an image here waits for it to finish.
 *
 * To be deleted with the drafts code in lib.ts once batches are on for everyone.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { AlertCircle, Check, Compass, Download, Eye, FolderOpen, ImageIcon, Loader2, PenLine, Plus, RefreshCw, Save, Sparkles, Trash2, X } from "lucide-react";
import { useGenerating } from "@/components/LeaveWarning";
import CanvasEditor from "../../CanvasEditor";
import Tour, { STUDIO_TOUR, useTour } from "../../Tour";
import { useDismiss, type Factor, type Score, type Suggestion } from "../../ScorePanel";
import { useStudioForm, type Busy } from "../../_hooks/useStudioForm";
import { withDefaults, type StudioData } from "../../_hooks/useStudioData";
import {
  INITIAL_STATE, copyAsText, defaultName, deleteDraft, download, errorText, invalidate, layersForLayout, listDrafts, loadCurrent, openState, post,
  renderComposite, saveCurrent, saveDraft, slug, type CreatorState, type Draft, type GeneratedImage, type Layer, type PostCopy,
} from "../../lib";
import { Elapsed, NEEDS_REBOUNDER } from "./bits";
import PromptSection from "./PromptSection";
import { FormatSection, GoalSection, IdeaSection, ProductSection, WordsSection } from "./sections";
import { FinishDialog, ImprovePanel, PhotoViewer, PostViewer, Shot } from "./stage";

/** What was being made, or the draft the dashboard linked to. */
function opening(data: StudioData): { state: CreatorState; draftId?: string } {
  const wanted = new URLSearchParams(window.location.search).get("draft");
  const draft = wanted ? listDrafts().find(d => d.id === wanted) : undefined;
  const saved = draft ? openState(draft.state, true) : loadCurrent() ?? INITIAL_STATE;
  return { state: withDefaults(saved, data), draftId: draft?.id };
}

export default function BrowserWorkspace({ data, setData }: { data: StudioData; setData: React.Dispatch<React.SetStateAction<StudioData | null>> }) {
  const [start] = useState(() => opening(data));
  const [s, setS] = useState(start.state);
  const [draftId, setDraftId] = useState(start.draftId);
  const [busy, setBusy] = useState<Busy>("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>(listDrafts);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const draftsRef = useDismiss(draftsOpen, () => setDraftsOpen(false));
  const [reviewOpen, setReviewOpen] = useState(false);
  const [factors, setFactors] = useState<Factor[]>([]);
  const [scoring, setScoring] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [editText, setEditText] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null); // "post" for the finished post, or an image address
  const tour = useTour();

  const setQuiet = useCallback((patch: Partial<CreatorState>) => setS(prev => ({ ...prev, ...patch })), []);
  const set = useCallback((patch: Partial<CreatorState>, shape = false) => setS(prev => ({ ...prev, ...patch, ...(shape ? { layers: [] } : {}) })), []);
  const editLayers = useCallback((fn: (l: Layer[]) => Layer[]) => setS(prev => ({ ...prev, layers: fn(prev.layers) })), []);
  const flash = (text: string) => { setToast(text); setTimeout(() => setToast(null), 2600); };
  useEffect(() => { saveCurrent(s); }, [s]);

  const image = s.images[s.selected] ?? null;
  const f = useStudioForm({
    s, set, setQuiet, data, setData, copy: s.copy, editLayers, busy, setBusy, setError,
    onMode: mode => {
      setEditText(false);
      // Back to a post, with a picture made meanwhile: put its words on it.
      const words = { headline: s.headline || s.copy?.headline || "", subline: s.subline || s.copy?.subline || "", cta: s.cta || s.copy?.cta || "" };
      return { confidence: null, confidenceBefore: null, ...(mode === "post" && image && !s.layers.length ? { layers: place(words) } : {}) };
    },
  });
  const { isPost, brief, layout, size, aspect, placementLabel, writeCopy } = f;
  const shape = { size, aspect, placementLabel };
  const place = (words: { headline: string; subline: string; cta: string }) => layersForLayout(layout, words, { font: s.font, color: s.accent, aspect, withCta: true });
  /** What is drawn over the picture. Nothing in Image only; the post's words are kept, and return with it. */
  const shownLayers = isPost ? s.layers : [];
  /** The score to show. An image on its own has no words to improve. */
  const shownScore = s.confidence && !isPost ? { ...s.confidence, suggestions: s.confidence.suggestions.filter(x => x.field === "image") } : s.confidence;
  const modeNow = useRef(s.mode);
  useEffect(() => { modeNow.current = s.mode; }, [s.mode]);

  const runScore = async (over: { image?: GeneratedImage; copy?: PostCopy | null; layers?: Layer[]; scene?: string } = {}) => {
    const img = over.image ?? image;
    if (!img) return;
    const layers = isPost ? over.layers ?? s.layers : [];
    setScoring(true);
    try {
      const out = await post<{ score: Score; factors: Factor[] }>("/admin/studio/score", {
        image_url: img.url, product_check: img.score, image_only: !isPost, copy: isPost ? (over.copy !== undefined ? over.copy : s.copy) : null,
        brief, placement: s.placement, idea: s.idea, scene: over.scene ?? s.scene,
        on_image: layers.filter(l => l.kind === "text" && l.text).map(l => l.text),
      });
      setFactors(out.factors);
      // Switched between post and image while it was being scored: that score is for something else.
      if (modeNow.current === s.mode) setQuiet({ confidence: out.score });
    } catch (err) { setError(errorText(err, "The score could not be worked out")); }
    setScoring(false);
  };

  const generate = async (sceneText: string, opts: { keepBefore?: boolean; copy?: PostCopy | null; layers?: Layer[] } = {}) => {
    const baseCopy = opts.copy !== undefined ? opts.copy : s.copy;
    const baseLayers = opts.layers ?? s.layers;
    const scene = sceneText.trim();
    if (!scene || !s.pick || busy === "generate") return;
    setBusy("generate"); setError(null);
    try {
      const [img, copy] = await Promise.all([
        post<{ url: string; variants?: { url: string; accuracy?: { score?: number; verdict?: string; issues?: string[] } | null }[] }>("/admin/generate/image", {
          prompt: scene, engine: "gpt-image-2", size, resolution: "1K", count: s.drafts, ...f.productFields, ...(await f.angleField()),
        }),
        isPost && !baseCopy ? writeCopy(scene) : Promise.resolve(baseCopy),
      ]);
      const made: GeneratedImage[] = (img.variants?.length ? img.variants : [{ url: img.url, accuracy: null }])
        .map(v => ({ url: v.url, score: v.accuracy?.score ?? null, verdict: v.accuracy?.verdict ?? null, issues: v.accuracy?.issues ?? null }));
      invalidate("/admin/studio/summary"); // the dashboard's figures and recent images now include this one
      const next: Partial<CreatorState> = { images: [...made, ...s.images].slice(0, 12), selected: 0, scene, reached: 7, confidence: null, confidenceBefore: opts.keepBefore ? s.confidence?.score ?? null : null };
      setBusy("");
      if (!isPost) {
        // The picture alone. Any words from an earlier post are left as they were, out of sight.
        setQuiet(next);
        if (made[0]) void runScore({ image: made[0], scene });
        return;
      }
      // The words on the image: what was typed wins; otherwise the written copy fills in.
      const words = {
        headline: opts.copy?.headline || s.headline || copy?.headline || "",
        subline: opts.copy?.subline || s.subline || copy?.subline || "",
        cta: opts.copy?.cta || s.cta || copy?.cta || "",
      };
      const layers = baseLayers.length ? baseLayers : place(words);
      const finalCopy = copy ?? baseCopy;
      setQuiet({ ...next, copy: finalCopy, layers, ...words });
      // Score what was just made, so the number is there without asking for it.
      if (made[0]) void runScore({ image: made[0], copy: finalCopy, layers, scene });
      return;
    } catch (err) { setError(errorText(err, "The image could not be generated")); }
    setBusy("");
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
        const scene = `${(await f.currentScene()).trim()} ${out.scene_addition}`;
        set({ scene, sceneEdited: true }); setApplying(null);
        await generate(scene, { keepBefore: true });
        flash("New image made from the suggestion");
        return;
      }
      if (out.copy) {
        const onImage = (["headline", "subline", "cta"] as const).find(x => x === sg.field);
        const layers = onImage && s.copy ? s.layers.map(l => (l.kind === "text" && l.text === s.copy![onImage] ? { ...l, text: out.copy![onImage] } : l)) : s.layers;
        set({ copy: out.copy, layers, confidenceBefore: s.confidence?.score ?? null, ...(onImage ? { [onImage]: out.copy[onImage] } : {}) });
        flash(`${sg.field === "cta" ? "Button" : sg.field.charAt(0).toUpperCase() + sg.field.slice(1)} updated`);
        await runScore({ copy: out.copy, layers });
      }
    } catch (err) { setError(errorText(err, "That change could not be made")); }
    setApplying(null);
  };

  /** Put rewritten words into the text layers that were showing the old ones. */
  const syncLayers = (after: PostCopy) => s.layers.map(l => {
    const key = l.kind === "text" && s.copy ? (["headline", "subline", "cta"] as const).find(k => l.text === s.copy![k]) : undefined;
    return key ? { ...l, text: after[key] } : l;
  });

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
      const layers = out.copy ? syncLayers(out.copy) : s.layers;
      const words = out.copy ? { headline: out.copy.headline, subline: out.copy.subline, cta: out.copy.cta } : {};
      if (out.scene_addition) {
        const scene = `${(await f.currentScene()).trim()} ${out.scene_addition}`;
        set({ copy, layers, ...words, scene, sceneEdited: true }); setApplying(null);
        await generate(scene, { keepBefore: true, copy, layers });
        flash("All suggestions applied");
        return;
      }
      set({ copy, layers, ...words, confidenceBefore: s.confidence?.score ?? null });
      flash("All suggestions applied");
      await runScore({ copy, layers });
    } catch (err) { setError(errorText(err, "Those changes could not be made")); }
    setApplying(null);
  };

  /** Change the picture by describing the change. The words on top stay where they are. */
  const editImage = async (instruction: string) => {
    if (!image || busy) return false;
    setBusy("edit"); setError(null);
    try {
      const out = await post<{ url: string }>("/admin/studio/edit-image", { image_url: image.url, instruction: instruction.trim(), size });
      const made: GeneratedImage = { url: out.url, score: null, verdict: null, issues: null };
      invalidate("/admin/studio/summary");
      setQuiet({ images: [made, ...s.images].slice(0, 12), selected: 0, confidenceBefore: s.confidence?.score ?? null, confidence: null });
      setBusy(""); flash("Picture changed");
      void runScore({ image: made });
      return true;
    } catch (err) { setError(errorText(err, "The picture could not be changed")); }
    setBusy("");
    return false;
  };

  /** Write the prompt from whatever is chosen (the defaults, if nothing was touched) and generate straight away. */
  const quickCreate = async () => {
    if (!s.pick || busy) return;
    setBusy("compose"); setError(null);
    let scene: string;
    try { scene = await f.currentScene(); }
    catch (err) { setError(errorText(err, "Could not write the prompt")); setBusy(""); return; }
    setQuiet({ scene, step: 5, reached: Math.max(s.reached, 5) });
    setBusy("");
    await generate(scene);
  };

  const rewriteCopy = async () => {
    setBusy("copy");
    const copy = await writeCopy(s.scene, s.copy?.headline);
    // The first words for a picture made without any also go on the picture.
    if (copy && !s.copy && !s.layers.length) {
      const words = { headline: s.headline || copy.headline, subline: s.subline || copy.subline, cta: s.cta || copy.cta };
      set({ copy, ...words, layers: place(words) });
    } else if (copy) set({ copy }); else setError("The copy could not be rewritten. Try again.");
    setBusy("");
  };

  const doSaveDraft = () => {
    const d = saveDraft(s, draftId);
    setDraftId(d.id); setDrafts(listDrafts()); flash(`Draft saved: ${d.name}`);
  };
  const openDraft = (d: Draft) => { setS(openState(d.state, true)); setEditText(false); setDraftId(d.id); setDraftsOpen(false); flash(`Opened: ${d.name}`); };
  const startNew = () => {
    setS({ ...INITIAL_STATE, model: data.options.default_model, pick: s.pick, color: s.color });
    setDraftId(undefined); setError(null); setEditText(false); flash("Started a new one");
  };

  const exportName = slug(s.name.trim() || defaultName(s));
  const exportImage = async () => {
    if (!image) return;
    setBusy("export"); setError(null);
    try { download(await renderComposite(image.url, shownLayers), `${exportName}.png`); flash("Image downloaded"); }
    catch (err) { setError(errorText(err, "The image could not be exported")); }
    setBusy("");
  };
  const exportCopy = () => {
    if (!s.copy) return;
    download(new Blob([copyAsText(s.copy)], { type: "text/plain" }), `${exportName}.txt`); flash("Copy downloaded");
  };

  const working = busy === "generate" || busy === "compose";
  useGenerating("images", working || busy === "edit");
  const showPanel = !!image && !working && !editText;

  return (
    <div className="ic-wrap">
      <header className="page-head">
        <div>
          <h1>Image Studio</h1>
          <p>Pick an aspect ratio, press Generate, then fine-tune.</p>
        </div>
        <div className="ic-head-actions">
          <input className="input ws-name" value={s.name} maxLength={60} onChange={e => set({ name: e.target.value })} placeholder={defaultName(s)} aria-label="Name" data-tip="The name this is saved and downloaded under. Leave it and a name is chosen for you." data-tip-side="bottom" />
          <button type="button" className="btn btn-sm" onClick={tour.start} data-tip="A two minute walk through every feature on this page." data-tip-side="bottom"><Compass size={16} /> Tour guide</button>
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
          <button type="button" className="btn btn-sm btn-new" onClick={startNew} data-tip="Clears the page and starts again. Saved drafts are kept." data-tip-side="bottom"><Plus size={16} /> New</button>
        </div>
      </header>

      <div className="ws">
        <aside className="ws-side" aria-label="What to make">
          <div className="ws-scroll">
            <FormatSection f={f} locked={!!busy || applying !== null} />
            <IdeaSection f={f} />
            <ProductSection f={f} onZoom={setZoom} />
            {isPost && <WordsSection f={f} />}
            <GoalSection f={f} />
            <PromptSection f={f} />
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

        <section className="ws-stage" aria-label="Result">
          {error && <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{error}</span><button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X size={16} /></button></div>}
          <div className={`ws-work${showPanel ? " has-panel" : ""}`}>
            <div className="ws-view">
              <div className="ws-canvas" style={{ "--ar": aspect } as CSSProperties}>
                {working || busy === "edit" ? (
                  <div className="ic-placeholder" style={{ aspectRatio: String(aspect) }}>
                    <Loader2 size={22} className="spin" />
                    <strong>{busy === "edit" ? "Changing the picture" : isPost && !s.copy ? "Making the image and writing the post" : "Making the image"}</strong>
                    <small>Usually about a minute. <Elapsed running /> so far.</small>
                    <div className="ic-progress" aria-hidden="true"><i /></div>
                  </div>
                ) : image ? (
                  editText
                    ? <CanvasEditor background={image.url} aspect={aspect} layers={s.layers} onChange={layers => set({ layers })} avatars={f.avatars} defaultFont={s.font} />
                    : <Shot image={image} layers={shownLayers} shape={shape} onZoom={() => setZoom("post")} />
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
                        <button key={im.url} type="button" className={i === s.selected ? "is-on" : ""} aria-pressed={i === s.selected} onClick={() => setQuiet({ selected: i, confidence: null })}>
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
                    {editText && <button type="button" className="btn btn-sm" onClick={() => { set({ layers: place(s) }); flash("Text reset from your layout"); }}><RefreshCw size={15} /> Reset text</button>}
                    <span className="grow" />
                    <button type="button" className="btn btn-sm" onClick={() => void exportImage()} disabled={busy === "export"}>{busy === "export" ? <Loader2 size={15} className="spin" /> : <Download size={15} />} Download</button>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setReviewOpen(true)}><Eye size={15} /> Finish</button>
                  </div>
                </>
              )}
            </div>
            {showPanel && (
              <ImprovePanel isPost={isPost} score={shownScore} previous={s.confidenceBefore} factors={factors} scoring={scoring} applying={applying}
                onScore={() => void runScore()} onApply={sg => void applySuggestion(sg)} onApplyAll={() => void applyAll()}
                copy={s.copy} setCopy={(copy, words) => set({ copy, ...(words ? { confidence: null } : {}) })} onRewrite={() => void rewriteCopy()} onExportCopy={exportCopy} copyBusy={busy === "copy"}
                onChange={editImage} changeBusy={!!busy} />
            )}
          </div>
        </section>
      </div>

      {reviewOpen && image && (
        <FinishDialog image={image} layers={shownLayers} shape={shape} isPost={isPost} score={s.confidence} copy={s.copy} name={s.name} namePlaceholder={defaultName(s)} setName={name => set({ name })}
          onClose={() => setReviewOpen(false)} onEdit={() => { setReviewOpen(false); setEditText(isPost); }} onDownload={() => void exportImage()} downloading={busy === "export"} onSaveDraft={doSaveDraft} />
      )}
      {zoom === "post" && image && <PostViewer image={image.url} layers={shownLayers} shape={shape} onClose={() => setZoom(null)} />}
      {zoom && zoom !== "post" && <PhotoViewer url={zoom} onClose={() => setZoom(null)} />}
      {tour.open && <Tour steps={isPost ? STUDIO_TOUR : STUDIO_TOUR.filter(x => x.target !== "[data-tour='words']")} onClose={tour.close} />}
      {toast && <div className="toast" role="status"><Check size={16} /> {toast}</div>}
    </div>
  );
}
