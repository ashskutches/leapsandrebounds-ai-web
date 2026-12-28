"use client";
/** The right-hand side: the finished picture, the panel beside it, and the two dialogs that open from it. */
import { useState, type CSSProperties } from "react";
import { Save, Download, Loader2, Maximize2, PenLine, RefreshCw, Wand2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import { Tip } from "@/components/create/parts";
import { Composite } from "../../CanvasEditor";
import { ProductCheck, ScorePanel, type Factor, type Score, type Suggestion } from "../../ScorePanel";
import { copyAsText, type GeneratedImage, type Layer, type PostCopy } from "../../lib";
import { CopyButton, CopyIcon } from "./bits";

export interface Shape { size: string; aspect: number; placementLabel: string }
export const ratioLabel = (aspect: number) => (aspect > 1.2 ? "16:9" : aspect < 0.7 ? "9:16" : aspect < 0.9 ? "4:5" : "1:1");
const pixels = (size: string) => size.replace("x", " × ");
const QUICK_CHANGES = ["Brighter morning light", "Pull the camera back", "Tidy the background", "Warmer colours", "Leave more empty space at the top"];

export function Shot({ image, layers, shape, onZoom }: { image: GeneratedImage; layers: Layer[]; shape: Shape; onZoom: () => void }) {
  return (
    <div className="ws-shot">
      <Composite background={image.url} layers={layers} aspect={shape.aspect} />
      <span className="ws-ratio" data-tip={`${shape.placementLabel}, ${pixels(shape.size)} pixels`}>{ratioLabel(shape.aspect)}</span>
      <button type="button" className="ws-full" onClick={onZoom} aria-label="View full screen" data-tip="View full screen" data-tip-side="left"><Maximize2 size={16} /></button>
      <div className="ic-result-check"><ProductCheck score={image.score} verdict={image.verdict} issues={image.issues} /></div>
    </div>
  );
}

export function PostViewer({ image, layers, shape, onClose }: { image: string; layers: Layer[]; shape: Shape; onClose: () => void }) {
  return (
    <Dialog variant="lightbox" label="Full screen view" onClose={onClose}>
      <div className="lightbox-body" style={{ "--ar": shape.aspect } as CSSProperties}><Composite background={image} layers={layers} aspect={shape.aspect} /></div>
      <span className="lightbox-cap">{shape.placementLabel} · {ratioLabel(shape.aspect)} · {pixels(shape.size)}</span>
    </Dialog>
  );
}

export function PhotoViewer({ url, alt = "Reference photo", onClose }: { url: string; alt?: string; onClose: () => void }) {
  return (
    <Dialog variant="lightbox" label="Full screen view" onClose={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="lightbox-body" style={{ "--ar": 1 } as CSSProperties}><img src={url} alt={alt} /></div>
    </Dialog>
  );
}

/** Confidence, post copy, and changing the picture. */
export function ImprovePanel(p: {
  isPost: boolean;
  score: Score | null; previous: number | null; factors: Factor[]; scoring: boolean; applying: string | null;
  onScore: () => void; onApply: (s: Suggestion) => void; onApplyAll: () => void;
  copy: PostCopy | null; setCopy: (copy: PostCopy, words: boolean) => void; onRewrite: () => void; onExportCopy: () => void; copyBusy: boolean; copyNote?: string;
  onChange: (instruction: string) => Promise<boolean>; changeBusy: boolean;
}) {
  const [chosen, setTab] = useState<"score" | "copy" | "change">("score");
  const [change, setChange] = useState("");
  const tab = chosen === "copy" && !p.isPost ? "score" : chosen;
  const c = p.copy;
  const send = async (text: string) => { if (text.trim().length >= 3 && !p.changeBusy && await p.onChange(text)) setChange(""); };
  return (
    <aside className="ws-panel" aria-label="Improve and finish">
      <div className="ws-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "score"} onClick={() => setTab("score")}>Confidence{p.score ? ` ${p.score.score}` : ""}</button>
        {p.isPost && <button type="button" role="tab" aria-selected={tab === "copy"} onClick={() => setTab("copy")}>Post copy</button>}
        <button type="button" role="tab" aria-selected={tab === "change"} onClick={() => setTab("change")}>Change picture</button>
      </div>
      {tab === "score" && <ScorePanel score={p.score} previous={p.previous} factors={p.factors} busy={p.scoring} applying={p.applying} onScore={p.onScore} onApply={p.onApply} onApplyAll={p.onApplyAll} />}
      {tab === "copy" && (c ? (
        <div className="ic-copy">
          <div className="ic-copy-head"><strong>Post copy</strong>
            <span className="ic-inline">
              <CopyButton text={copyAsText(c)} label="Copy all" />
              <button type="button" className="link" onClick={p.onExportCopy}><Download size={16} /> Download</button>
              <button type="button" className="link" onClick={p.onRewrite} disabled={p.copyBusy}>{p.copyBusy ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />} Rewrite</button>
            </span>
          </div>
          <div className="ic-label"><span className="ic-label-row">Title<CopyIcon text={c.title} what="title" /></span><input className="input" aria-label="Title" value={c.title} maxLength={70} onChange={e => p.setCopy({ ...c, title: e.target.value }, true)} /></div>
          <div className="ic-label"><span className="ic-label-row">Description<CopyIcon text={c.description} what="description" /></span><textarea className="input" aria-label="Description" rows={4} value={c.description} maxLength={320} onChange={e => p.setCopy({ ...c, description: e.target.value }, true)} /></div>
          <div className="ic-label"><span className="ic-label-row">SEO keywords<CopyIcon text={c.keywords.join(", ")} what="SEO keywords" /></span><input className="input" aria-label="SEO keywords" value={c.keywords.join(", ")} onChange={e => p.setCopy({ ...c, keywords: e.target.value.split(",").map(k => k.trim()).filter(Boolean) }, false)} /></div>
          <div className="ic-label"><span className="ic-label-row">Hashtags<CopyIcon text={c.hashtags.join(" ")} what="hashtags" /></span><input className="input" aria-label="Hashtags" value={c.hashtags.join(" ")} onChange={e => p.setCopy({ ...c, hashtags: e.target.value.split(/\s+/).filter(Boolean) }, false)} /></div>
        </div>
      ) : (
        <div className="sc sc-empty"><p>{p.copyNote ?? "No post copy yet."}</p><button type="button" className="btn btn-sm" onClick={p.onRewrite} disabled={p.copyBusy}>{p.copyBusy ? <><Loader2 size={15} className="spin" /> Writing</> : "Write the post copy"}</button></div>
      ))}
      {tab === "change" && (
        <div className="ws-change">
          <label htmlFor="ws-change">Describe the change <Tip text={`Describe what to change and the image model edits this picture. The rebounder is kept as it is${p.isPost ? ", and the words on top stay where they are" : ""}. A paid generation.`} /></label>
          <div className="ws-change-row">
            <input id="ws-change" className="input" value={change} maxLength={600} onChange={e => setChange(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void send(change); }} placeholder="e.g. make it a sunny morning and move her a little to the left" />
            <button type="button" className="btn" onClick={() => void send(change)} disabled={change.trim().length < 3 || p.changeBusy}><Wand2 size={15} /> Change</button>
          </div>
          <div className="ic-chips">
            {QUICK_CHANGES.map(q => <button key={q} type="button" className="chip" disabled={p.changeBusy} onClick={() => void send(q)}>{q}</button>)}
          </div>
        </div>
      )}
    </aside>
  );
}

export function FinishDialog(p: {
  image: GeneratedImage; layers: Layer[]; shape: Shape; isPost: boolean; score: Score | null; copy: PostCopy | null;
  name: string; namePlaceholder: string; setName: (name: string) => void;
  onClose: () => void; onEdit: () => void; onDownload: () => void; downloading: boolean; onSaveDraft?: () => void;
}) {
  const { image, copy, isPost } = p;
  return (
    <Dialog label="Review and finish" bodyClassName="ic-modal-body" onClose={p.onClose} footer={<>
      <button type="button" className="btn" onClick={p.onEdit}><PenLine size={16} /> Keep editing</button>
      <span className="grow" />
      {p.onSaveDraft && <button type="button" className="btn" onClick={p.onSaveDraft}><Save size={16} /> Save draft</button>}
      {isPost && copy && <CopyButton text={copyAsText(copy)} label="Copy the post text" />}
      <button type="button" className="btn btn-primary" onClick={p.onDownload} disabled={p.downloading}>{p.downloading ? <Loader2 size={16} className="spin" /> : <Download size={16} />} Download image</button>
    </>}>
      <div className="ic-modal-img"><Composite background={image.url} layers={p.layers} aspect={p.shape.aspect} /></div>
      <div className="ic-modal-side">
        <label className="ic-label">Name<input className="input" value={p.name} maxLength={60} onChange={e => p.setName(e.target.value)} placeholder={p.namePlaceholder} /></label>
        <ul className="ic-checks">
          <li className={image.verdict === "pass" ? "is-ok" : image.score === null ? "" : "is-warn"}>
            {image.score === null ? "Product check did not run on this picture. Look at the legs and the wordmark yourself." : `Product check ${image.score}/100${image.verdict === "pass" ? "" : ". Compare the rebounder with its reference photos."}`}
          </li>
          <li className="is-ok">{p.shape.placementLabel}, {pixels(p.shape.size)}</li>
          <li className={p.score ? (p.score.score >= 70 ? "is-ok" : "is-warn") : ""}>{p.score ? `Confidence ${p.score.score} out of 100` : "Not scored yet"}</li>
          {isPost && <li className={copy ? "is-ok" : "is-warn"}>{copy ? "Title, description and SEO keywords written" : "No post copy yet"}</li>}
        </ul>
        {isPost && copy && (
          <div className="ic-copy is-read">
            <strong>{copy.title}</strong>
            <p>{copy.description}</p>
            <p className="ic-tags">{copy.hashtags.join(" ")}</p>
            <p className="ic-keys"><span>SEO keywords</span>{copy.keywords.join(", ")}</p>
          </div>
        )}
        <p className="ic-note">Nothing is published from here. Download the files and post them where you normally do.</p>
      </div>
    </Dialog>
  );
}
