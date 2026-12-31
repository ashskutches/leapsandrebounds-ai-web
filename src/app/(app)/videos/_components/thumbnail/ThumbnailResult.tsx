"use client";
/** A thumbnail that was made: look at it, make it better, look again, and download it. */
import { useState } from "react";
import { AlertCircle, Download, Loader2, Plus, RefreshCw, Sparkles } from "lucide-react";
import { READY, REQUEST_MAX, TYPES, newestOf, otherSizes, pending, ratioOf, readyFor, versionsOf, type Shape, type Thumbnail } from "../../thumbnails";
import { saveFile } from "../../_hooks/saveFile";
import type { Thumbnails } from "../../_hooks/useThumbnails";
import type { Project } from "@/components/video-editor";
import ThumbnailStrip from "./ThumbnailStrip";

export default function ThumbnailResult({ t, all, project, thumbs, videoId, onOpen, onNew }: {
  t: Thumbnail; all: Thumbnail[]; project: Project; thumbs: Thumbnails; videoId: string; onOpen: (id: string) => void; /** Begin a new one, like this one when it is given. */ onNew: (like?: Thumbnail) => void;
}) {
  const [before, setBefore] = useState(false), [text, setText] = useState(""), [saving, setSaving] = useState(false);
  const versions = versionsOf(all, t), parent = versions.find(v => v.id === t.parent), root = versions[0]!, waits = pending(t), kind = TYPES.find(x => x.id === t.type)!.label;
  const seen = (before || !t.url) && parent?.url ? parent : t, options = readyFor(t), busy = thumbs.busy || waits;
  const open = (id: string) => { setBefore(false); onOpen(id); };
  const improve = async (b: { ready?: string; text?: string; again?: boolean }, of = t.id) => { const id = await thumbs.improve(of, b); if (id) { setText(""); open(id); } };
  const again = async () => {
    if (parent) { const ready = READY.find(r => r.label === t.request); await improve({ ...(ready ? { ready: ready.id } : { text: t.request }), again: true }, parent.id); return; }
    const id = t.ai ? await thumbs.again(t.id) : await thumbs.create({ type: t.type, at: t.at, shape: t.shape, captions: t.captions, headline: t.headline, again: true });
    if (id) open(id);
  };
  const resize = async (shape: Shape) => { const id = await thumbs.resize(t.id, shape); if (id) open(id); }, sizes = t.w ? otherSizes(project, t) : [];
  const save = async () => { setSaving(true); await saveFile(t.url!, videoId, "jpg", t.w ? `${t.w}x${t.h}` : ""); setSaving(false); };
  return (
    <div className="th-in">
      <div className="th-see">
        <div className="th-pic" aria-busy={waits}>
          {seen.url
            // eslint-disable-next-line @next/next/no-img-element -- a private link that changes
            ? <img src={seen.url} alt={`${kind}, version ${seen.version}${seen.headline ? `: ${seen.headline.text}` : ""}`} /> : <div className="skeleton" />}
          {waits && <p role="status"><Loader2 size={18} className="spin" /> {t.ai ? t.type === "cover" && !parent ? "AI is making this cover. A minute or two." : "AI is working on it. About a minute." : "Making your thumbnail"}</p>}
        </div>
        {parent?.url && t.url && <div className="seg" role="group" aria-label="Compare"><button type="button" aria-pressed={before} onClick={() => setBefore(true)}>Before</button><button type="button" aria-pressed={!before} onClick={() => setBefore(false)}>After</button></div>}
      </div>
      <div className="th-set">
        {t.status === "failed" && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{t.note}</span><button type="button" className="btn btn-sm" disabled={busy} onClick={() => void again()}>Try again</button></div>}
        {t.status === "done" && t.ok === false && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span><strong>Look closely before you use this one.</strong> {t.note}</span>
          {t.ai && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void again()}>Try again</button>}{parent && <button type="button" className="btn btn-sm" onClick={() => open(parent.id)}>Back to version {parent.version}</button>}</div>}
        {t.status === "done" && t.ai && t.ok === null && <div className="notice"><AlertCircle size={16} /><span>This picture could not be checked. Look closely at the rebounder and the person.</span></div>}
        {!t.current && t.status === "done" && <div className="notice notice-brand"><AlertCircle size={16} /><span>This was made from an earlier edit.</span><button type="button" className="btn btn-sm" onClick={() => onNew(root)}><RefreshCw size={14} /> Make again</button></div>}
        {versions.length > 1 && <div className="th-versions" role="group" aria-label="Versions">{versions.map(v => <button key={v.id} type="button" className="chip" aria-pressed={v.id === t.id} title={v.request || kind} onClick={() => open(v.id)}>{pending(v) && <Loader2 size={13} className="spin" />}{v.version === 1 ? "Original" : `Version ${v.version}`}</button>)}</div>}
        <ThumbnailStrip all={newestOf(all)} at={t.root} onOpen={open} />
        {t.w > 0 && <p className="th-asked">Size: {t.w} × {t.h}</p>}
        {t.request && <p className="th-asked">Asked for: {t.request}</p>}
        <div className="th-get">
          <button type="button" className="btn btn-primary" disabled={!t.url || saving} onClick={() => void save()}>{saving ? <Loader2 size={16} className="spin" /> : <Download size={16} />} Download thumbnail</button>
          <button type="button" className="btn" onClick={() => onNew()}><Plus size={16} /> New thumbnail</button>
        </div>
        {t.status === "done" && sizes.length > 0 && <section className="th-better" aria-label="Other sizes">
          <h3>Other sizes</h3>
          <div className="th-sizes">{sizes.map(s => <button key={s.id} type="button" className="chip" disabled={busy} onClick={() => void resize(s.id)}><i aria-hidden style={{ aspectRatio: ratioOf(s.id, project) }} />{s.label}</button>)}</div>
          <p className="field-hint">{t.type === "product" ? "The same card, drawn for another place." : "The same design for another place. AI adds more of the background, so nothing is cut off or stretched. About a minute."}</p>
        </section>}
        {t.status === "done" && <section className="th-better" aria-label="Improve it">
          <h3>Improve it</h3>
          <div>{options.map(o => <button key={o.id} type="button" className="chip" disabled={busy} onClick={() => void improve({ ready: o.id })}>{o.for === "picture" && <Sparkles size={13} />}{o.label}</button>)}</div>
          <form onSubmit={e => { e.preventDefault(); if (text.trim() && !busy) void improve({ text: text.trim() }); }}>
            <label className="field"><span className="field-label">Or say what should be better</span>
              <textarea className="input" rows={2} value={text} maxLength={REQUEST_MAX} placeholder={t.type === "product" ? "Change the headline to Quiet, soft and strong" : "Make the room brighter and the headline shorter"} onChange={e => setText(e.target.value)} /></label>
            <button type="submit" className="btn" disabled={busy || !text.trim()}>{thumbs.busy ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />} Improve</button>
          </form>
          <p className="field-hint">{versions.length > 1 ? `This changes ${t.version === 1 ? "the original" : `version ${t.version}`} and keeps every version. ` : "You get a new version and keep this one. "}{t.type === "product" ? "The product photo always stays as it is." : "The rebounder always stays as it is."}</p>
        </section>}
      </div>
    </div>
  );
}
