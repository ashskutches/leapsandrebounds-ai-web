"use client";
/** The voice and the music of the video: how each stands, and a person's own file in its place. */
import { useRef } from "react";
import { AlertCircle, Check, Loader2, Mic, Music, Upload, X } from "lucide-react";
import { SOUND_FILES, going, soundLine, type MakingCard, type SoundKind } from "../../making";
import { addOwnSound, removeOwnSound, startMaking } from "../../_hooks/useMaking";

const ROWS = [{ kind: "voice", title: "Voice", icon: Mic, add: "Add my own recording" }, { kind: "music", title: "Music", icon: Music, add: "Add my own track" }] as const;

export default function SoundPanel({ card, busy, allowed }: { card: MakingCard; busy: boolean; /** The approval still covers the video. */ allowed: boolean }) {
  const make = card.make!, on = going(make), off = busy || on || !allowed;
  const files = useRef<Partial<Record<SoundKind, HTMLInputElement | null>>>({});
  // One from before there was sound, or one that did not work.
  const missing = !on && make.status === "done" && make.current && (!make.sound || make.sound.voice.state === "failed" || make.sound.music.state === "failed");
  return (
    <section className="mk-sound" aria-label="Sound">
      <h3>Sound</h3>
      {ROWS.map(({ kind, title, icon: Icon, add }) => {
        const own = card.own?.[kind], s = make.sound?.[kind], line = soundLine(kind, make, own?.name);
        return (
          <div key={kind} className="mk-sound-row" role="group" aria-label={title}>
            <Icon size={18} aria-hidden="true" />
            <p><strong>{title}</strong> <span>{on ? <Loader2 size={13} className="spin" /> : s?.state === "ready" ? <Check size={13} /> : s?.note ? <AlertCircle size={13} /> : null} {line}</span></p>
            <div className="ic-inline">
              <input ref={el => { files.current[kind] = el; }} type="file" hidden accept={SOUND_FILES} aria-label={`${title} file`} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void addOwnSound(kind, f); }} />
              <button type="button" className="btn btn-sm" disabled={off} onClick={() => files.current[kind]?.click()}><Upload size={14} /> {own ? "Replace" : add}</button>
              {own && <button type="button" className="btn btn-sm" disabled={off} onClick={() => void removeOwnSound(kind)}><X size={14} /> Remove</button>}
            </div>
          </div>
        );
      })}
      <p className="mk-hint">MP3, M4A or WAV, up to 6 MB. Only add music you have the rights to use. Your own files cost nothing.</p>
      {missing && <p><button type="button" className="btn btn-primary" disabled={off} onClick={() => void startMaking()}>{busy && <Loader2 size={16} className="spin" />} {make.sound ? "Try the sound again" : "Add the voice and music"}</button></p>}
    </section>
  );
}
