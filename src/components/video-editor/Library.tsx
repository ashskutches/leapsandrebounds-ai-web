"use client";
/** What can be put in the video: the files given, new files, and words. */
import { useId, useRef, useState } from "react";
import { Film, Loader2, Mic, Music, Plus, Type, Upload } from "lucide-react";
import { PRESETS, addWords, clock as said, newId, type Media } from "./project";
import { useEditor } from "./state";

const TABS = [{ id: "media", name: "Media", icon: Film }, { id: "text", name: "Text", icon: Type }, { id: "sound", name: "Sound", icon: Music }] as const;

export default function Library({ busy, onAdd, onFiles }: { /** Files being read. */ busy: boolean; onAdd: (m: Media, as?: "voice" | "music") => void; onFiles?: (files: File[]) => void }) {
  const { media, change, choose, clock } = useEditor(), [tab, setTab] = useState<(typeof TABS)[number]["id"]>("media");
  const input = useRef<HTMLInputElement>(null), id = useId(), all = [...media.values()], shown = all.filter(m => (tab === "sound") === (m.kind === "audio"));
  const upload = onFiles && <>
    <input ref={input} type="file" hidden multiple accept={tab === "sound" ? "audio/*" : "video/*,image/*"} aria-label={tab === "sound" ? "Sound files" : "Video and image files"} onChange={e => { onFiles([...e.target.files ?? []]); e.target.value = ""; }} />
    <button type="button" className="btn btn-sm btn-block" disabled={busy} onClick={() => input.current?.click()}>{busy ? <Loader2 size={15} className="spin" /> : <Upload size={15} />} {tab === "sound" ? "Add a sound file" : "Add a video or image"}</button>
  </>;
  return (
    <section className="ve-lib" aria-label="Add to the video">
      <div className="ve-tabs" role="tablist">{TABS.map(t => <button key={t.id} type="button" role="tab" id={`${id}-${t.id}`} aria-selected={tab === t.id} aria-controls={`${id}-panel`} onClick={() => setTab(t.id)}><t.icon size={16} /> {t.name}</button>)}</div>
      <div className="ve-lib-in" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        {tab === "text" ? PRESETS.map(p => (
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
