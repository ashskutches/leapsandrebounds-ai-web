"use client";
/** The six previews in order, with a slow move, the words on screen and the timing. No sound yet, and nothing is paid for. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { Photo } from "../../../studio/_components/workspace/bits";
import type { PreviewShot } from "../../previews";
import { times, type Beat } from "../../prompt";
import EndCard from "./EndCard";

/** How far a picture has moved, `p` from 0 to 1 through its time. A still camera gets a very slow zoom, so the picture is never dead. */
function move(camera: Beat["camera"], p: number): string {
  if (camera === "push_in") return `scale(${1 + p * 0.14})`;
  if (camera === "follow") return `scale(1.1) translateX(${(p - 0.5) * 5}%)`;
  return `scale(${1 + p * 0.04})`;
}

export default function Player({ beats, shots, color, shape, captions }: { beats: Beat[]; shots: (PreviewShot | null)[]; color: string; shape: string; captions: string }) {
  const at = times(beats), total = at.at(-1)!.to;
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    last.current = performance.now();
    const step = (t: number) => {
      const passed = (t - last.current) / 1000;
      last.current = t;
      setNow(x => Math.min(total, x + passed));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, total]);
  const ended = now >= total, going = playing && !ended;
  const i = Math.max(0, at.findIndex(x => now < x.to)), index = ended ? beats.length - 1 : i, b = beats[index]!, span = at[index]!;
  const p = Math.min(1, (now - span.from) / (span.to - span.from)), end = index === beats.length - 1;
  const words = b.caption.split(/\s+/).filter(Boolean), said = Math.min(words.length - 1, Math.floor(p * 1.25 * words.length));
  const [w, h] = shape.split(":").map(Number);
  const press = () => { if (ended) setNow(0); setPlaying(!going); };

  return (
    <div className="pv-play" style={{ "--shape": shape.replace(":", " / "), "--ratio": w! / h! } as CSSProperties}>
      <div className="pv-screen">
        {shots.map((s, n) => s && <div key={s.url} className="pv-layer" data-on={n === index || undefined} aria-hidden={n !== index}><div style={{ transform: n === index ? move(b.camera, p) : undefined }}><Photo src={s.url} alt="" width={900} /></div></div>)}
        <div className="pv-layer" data-on={end || undefined} aria-hidden={!end}><EndCard color={color} words={beats.at(-1)!.caption} /></div>
        {!end && b.caption && <p className={`pv-words is-${captions}`}>{captions === "word" ? words.map((w, n) => <span key={n} data-on={n <= said || undefined}>{w} </span>) : b.caption}</p>}
      </div>
      <div className="pv-side">
        <h3>Play the free preview</h3>
        <p>The six images play in order with the captions and timing. You can judge the story and the pace before any video is made. There is no sound yet.</p>
        <div className="pv-controls">
          <button type="button" className="btn btn-primary" onClick={press}>{going ? <><Pause size={16} /> Pause</> : ended ? <><RotateCcw size={16} /> Play again</> : <><Play size={16} /> Play preview</>}</button>
          <span>{now.toFixed(1)} of {total} s</span>
        </div>
        <input type="range" min={0} max={total} step={0.1} value={now} aria-label="Move through the preview" aria-valuetext={`${now.toFixed(1)} seconds, part ${index + 1}, ${b.name}`} onChange={e => { setPlaying(false); setNow(Number(e.target.value)); }} />
        <dl><dt>Part {index + 1}</dt><dd>{b.name}</dd>{b.says && <><dt>Spoken</dt><dd>{b.says}</dd></>}</dl>
      </div>
    </div>
  );
}
