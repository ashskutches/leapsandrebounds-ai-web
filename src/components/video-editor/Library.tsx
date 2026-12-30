"use client";
/** What can be put in the video: the files given, new files, and words. And the shape it is cut to. */
import { useId, useRef, useState } from "react";
import { Check, Crop, Film, Loader2, Mic, Music, Plus, RotateCcw, Type, Upload } from "lucide-react";
import { FORMATS, PRESETS, WHOLE, addWords, clock as said, newId, setCrop, setFormat, type Media } from "./project";
import { useEditor } from "./state";

const TABS = [{ id: "media", name: "Media", icon: Film }, { id: "text", name: "Text", icon: Type }, { id: "sound", name: "Sound", icon: Music }, { id: "crop", name: "Crop", icon: Crop }] as const;

export default function Library({ busy, onAdd, onFiles }: { /** Files being read. */ busy: boolean; onAdd: (m: Media, as?: "voice" | "music") => void; onFiles?: (files: File[]) => void }) {
  const { media, change, choose, clock, cropping, setCropping } = useEditor(), [last, setTab] = useState<(typeof TABS)[number]["id"]>("media"), tab = cropping ? "crop" : last;
  const input = useRef<HTMLInputElement>(null), id = useId(), all = [...media.values()], shown = all.filter(m => (tab === "sound") === (m.kind === "audio"));
  const upload = onFiles && <>
    <input ref={input} type="file" hidden multiple accept={tab === "sound" ? "audio/*" : "video/*,image/*"} aria-label={tab === "sound" ? "Sound files" : "Video and image files"} onChange={e => { onFiles([...e.target.files ?? []]); e.target.value = ""; }} />
    <button type="button" className="btn btn-sm btn-block" disabled={busy} onClick={() => input.current?.click()}>{busy ? <Loader2 size={15} className="spin" /> : <Upload size={15} />} {tab === "sound" ? "Add a sound file" : "Add a video or image"}</button>
  </>;
  return (
    <section className="ve-lib" aria-label="Add to the video">
      <div className="ve-tabs" role="tablist">{TABS.map(t => <button key={t.id} type="button" role="tab" id={`${id}-${t.id}`} aria-selected={tab === t.id} aria-controls={`${id}-panel`} onClick={() => { setCropping(t.id === "crop"); if (t.id === "crop") choose(null); else setTab(t.id); }}><t.icon size={16} /> {t.name}</button>)}</div>
      <div className="ve-lib-in" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        {tab === "crop" ? <Shapes /> : tab === "text" ? PRESETS.map(p => (
          <button key={p.name} type="button" className="ve-preset" onClick={() => { const it = newId(); change(x => addWords(x, p.words, clock.get().time, it)); choose(it); }}><span className={`is-${p.words.look}`}>{p.name}</span><Plus size={16} /></button>
        )) : <>
          {upload}
          {!shown.length && <p className="ve-hint">{tab === "sound" ? "No sound files yet." : "No videos or images yet."}</p>}
          <ul className={tab === "sound" ? "ve-sounds" : "ve-files"}>{shown.map(m => (
            <li key={m.id}>{m.kind === "audio" ? <>
              <span><strong>{m.name}</strong>{m.seconds ? <small>{said(m.seconds)}</small> : null}</span>
              <button type="button" className="btn btn-sm" aria-label={`Add ${m.name} as music`} onClick={() => onAdd(m, "music")}><Music size={14} /> Music</button>
              <button type="button" className="btn btn-sm" aria-label={`Add ${m.name} as voice`} onClick={() => onAdd(m, "voice")}><Mic size={14} /> Voice</button>
            </> : (
              <button type="button" className="ve-file" aria-label={`Add ${m.name}`} onClick={() => onAdd(m)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- the file as it is, from any address */}
                {m.kind === "image" ? <img src={m.url} alt="" loading="lazy" /> : <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" />}
                <span>{m.name}</span><i><Plus size={14} /></i>
              </button>
            )}</li>
          ))}</ul>
        </>}
      </div>
    </section>
  );
}
/** The shape to begin from. Each side of it is then pulled on the picture. */
function Shapes() {
  const { project, change, setCropping } = useEditor(), { format, crop } = project;
  return <>
    <div className="ve-shapes" role="group" aria-label="Shape">{FORMATS.map(f => (
      <button key={f} type="button" aria-pressed={f === format && !crop} onClick={() => change(p => setFormat(p, f))}><span><i style={{ aspectRatio: f.replace(":", " / "), [f === "9:16" || f === "2:3" || f === "3:4" || f === "4:5" ? "height" : "width"]: "100%" }} /></span>{f}</button>
    ))}</div>
    <p className="ve-hint" role="status"><strong>{crop ? `Custom, from ${format}` : format}</strong></p>
    <p className="ve-hint">Drag any side or corner on the picture. Drag inside the box to move it.</p>
    <div className="ve-two">
      <button type="button" className="btn btn-sm" disabled={!crop} onClick={() => change(p => setCrop(p, WHOLE))}><RotateCcw size={14} /> Reset</button>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setCropping(false)}><Check size={14} /> Done</button>
    </div>
  </>;
}
