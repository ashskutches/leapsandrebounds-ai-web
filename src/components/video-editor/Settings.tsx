"use client";
/** The settings of the item being worked on, or of the whole video when there is none. */
import { useId, type ReactNode } from "react";
import { SHORTEST, SPEEDS, TEXT_COLORS, clock as said, find, isClip, isWords, lengthOf, move, replace, trim, update, type Format, type Look, type Motion } from "./project";
import { useEditor } from "./state";

const FORMATS: { value: Format; name: string }[] = [{ value: "9:16", name: "Tall" }, { value: "1:1", name: "Square" }, { value: "16:9", name: "Wide" }];
const LOOKS: { value: Look; name: string }[] = [{ value: "plain", name: "Plain" }, { value: "bold", name: "Bold" }, { value: "box", name: "Box" }, { value: "word", name: "By word" }];
const MOTIONS: { value: Motion; name: string }[] = [{ value: "still", name: "Barely" }, { value: "push_in", name: "Closer" }, { value: "follow", name: "Aside" }];
const percent = (n: number) => `${Math.round(n * 100)}%`, secs = (n: number) => `${n.toFixed(1)} s`;

export default function Settings() {
  const { project, media, total, chosen, change, guide, setGuide } = useEditor(), at = find(project, chosen);
  if (!at) return (
    <section className="ve-set" aria-label="Settings"><h3>Video</h3>
      <Pick label="Shape" value={project.format} options={FORMATS} onPick={format => change(p => ({ ...p, format }))} />
      <label className="ve-check"><input type="checkbox" checked={guide} onChange={e => setGuide(e.target.checked)} /> Show where apps cover the video</label>
      <p className="ve-hint">{total ? `${said(total)} long. ` : ""}Choose something on the timeline to change it.</p>
      <dl className="ve-keys"><dt>Space</dt><dd>Play or pause</dd><dt>S</dt><dd>Split</dd><dt>Delete</dt><dd>Remove</dd><dt>Left, Right</dt><dd>Move the chosen item, or one frame</dd></dl>
    </section>
  );
  const x = at.item, id = x.id, length = lengthOf(x), limit = isWords(x) ? undefined : media.get(x.source)?.seconds;
  const set = (patch: Parameters<typeof update>[2]) => change(p => update(p, id, patch), `${Object.keys(patch)[0]}-${id}`);
  return (
    <section className="ve-set" aria-label="Settings" key={id}>
      <h3>{isWords(x) ? "Text" : isClip(x) ? "Clip" : at.track.kind === "voice" ? "Voice" : "Music"}</h3>
      {isWords(x) && <>
        <label className="field"><span className="field-label">Words</span><textarea className="input" rows={3} maxLength={300} value={x.text} onChange={e => set({ text: e.target.value })} /></label>
        <Pick label="Style" value={x.look} options={LOOKS} onPick={look => set({ look })} />
        <Slide label="Size" value={x.size} min={0.02} max={0.3} step={0.005} said={percent(x.size)} onSet={size => set({ size })} />
        <div className="field" role="group" aria-label="Color"><span className="field-label">Color</span><div className="ve-colors">{TEXT_COLORS.map(c => <button key={c.value} type="button" aria-label={c.name} aria-pressed={x.color === c.value} style={{ background: c.value }} onClick={() => set({ color: c.value })} />)}</div></div>
      </>}
      <div className="ve-two">
        {at.track.kind !== "video" && <Seconds label="Starts at" value={x.start} min={0} onSet={s => change(p => move(p, id, s))} />}
        <Seconds label="Length" value={length} min={SHORTEST} onSet={s => change(p => trim(p, id, "end", s - length, limit))} />
      </div>
      {isClip(x) && <>
        <label className="field"><span className="field-label">Shows</span><select className="input" value={x.source} onChange={e => { const m = media.get(e.target.value); if (m) change(p => replace(p, id, m)); }}>
          {!media.has(x.source) && <option value={x.source}>Missing file</option>}
          {[...media.values()].filter(m => m.kind !== "audio" && (m.kind === "image" || m.seconds)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label className="field"><span className="field-label">Speed</span><select className="input" value={x.speed} onChange={e => set({ speed: Number(e.target.value) })}>{SPEEDS.map(s => <option key={s} value={s}>{s === 1 ? "Normal" : `${s} times`}</option>)}</select></label>
        <Pick label="In the frame" value={x.fit} options={[{ value: "cover", name: "Fill" }, { value: "contain", name: "Show all" }]} onPick={fit => set({ fit })} />
        {x.fit === "cover" && <>
          <Slide label="Nearer" value={x.zoom ?? 1} min={1} max={3} step={0.05} said={percent(x.zoom ?? 1)} onSet={zoom => set({ zoom })} />
          <Slide label="Left or right" value={x.x ?? 0.5} min={0} max={1} step={0.01} said={percent(x.x ?? 0.5)} onSet={n => set({ x: n })} />
          <Slide label="Up or down" value={x.y ?? 0.5} min={0} max={1} step={0.01} said={percent(x.y ?? 0.5)} onSet={n => set({ y: n })} />
          {media.get(x.source)?.kind === "image" && <Pick label="Slow move" value={x.move ?? "none"} options={[{ value: "none" as const, name: "None" }, ...MOTIONS]} onPick={m => set({ move: m === "none" ? undefined : m })} />}
        </>}
      </>}
      {!isWords(x) && <>
        {media.get(x.source)?.kind !== "image" && <Slide label="Volume" value={x.volume} min={0} max={1} step={0.05} said={percent(x.volume)} onSet={volume => set({ volume })} />}
        <Slide label="Fade in" value={x.fadeIn} min={0} max={3} step={0.1} said={secs(x.fadeIn)} onSet={fadeIn => set({ fadeIn })} />
        <Slide label="Fade out" value={x.fadeOut} min={0} max={3} step={0.1} said={secs(x.fadeOut)} onSet={fadeOut => set({ fadeOut })} />
      </>}
      {!isWords(x) && !isClip(x) && at.track.kind === "music" && <label className="ve-check"><input type="checkbox" checked={x.duck} onChange={e => set({ duck: e.target.checked })} /> Quieter while the voice speaks</label>}
    </section>
  );
}

function Pick<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: { value: T; name: string }[]; onPick: (v: T) => void }) {
  return <div className="field" role="group" aria-label={label}><span className="field-label">{label}</span><div className="seg">{options.map(o => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)}>{o.name}</button>)}</div></div>;
}
function Slide({ label, said, value, min, max, step, onSet }: { label: string; said: string; value: number; min: number; max: number; step: number; onSet: (n: number) => void }): ReactNode {
  const id = useId();
  return <div className="field"><label className="field-label ve-slide" htmlFor={id}>{label} <small>{said}</small></label><input id={id} type="range" value={value} min={min} max={max} step={step} aria-valuetext={said} onChange={e => onSet(Number(e.target.value))} /></div>;
}
/** Taken when the person is done typing, so a half typed number never moves anything. */
function Seconds({ label, value, min, onSet }: { label: string; value: number; min: number; onSet: (n: number) => void }) {
  const shown = String(Math.round(value * 100) / 100);
  const take = (el: HTMLInputElement) => { const n = Number(el.value); if (el.value && Number.isFinite(n) && el.value !== shown) onSet(Math.max(min, n)); el.value = shown; };
  return <label className="field"><span className="field-label">{label}</span><input key={shown} className="input" type="number" inputMode="decimal" min={min} step={0.1} defaultValue={shown} onBlur={e => take(e.target)} onKeyDown={e => { if (e.key === "Enter") take(e.currentTarget); }} /></label>;
}
