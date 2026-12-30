"use client";
/** What the video looks and sounds like at this moment. Words can be moved and resized right on it. */
import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { AlertCircle, Clapperboard } from "lucide-react";
import { useClock } from "./clock";
import CropBox from "./CropBox";
import { measureWords } from "./files";
import { FPS, WHOLE, clipsOf, endOf, fadeAt, frameOf, inFile, isOn, linesOf, pictureStyle, soundsOf, update, volumeAt, wordsOf, wordsSaid, type Words } from "./project";
import { useEditor } from "./state";

/** Clips this near are opened before they are needed, so a cut does not wait. */
const AHEAD = 4, BEHIND = 0.5;

export default function Stage() {
  const { project, media, total, clock, choose, guide, cropping } = useEditor(), { time, playing } = useClock(clock);
  const els = useRef(new Map<string, HTMLMediaElement>()), onScreen = useRef<HTMLMediaElement | null>(null);
  // A file that opens, or reaches a moment, after the time stopped changing still has to be put where the time is.
  const [, follow] = useReducer((n: number) => n + 1, 0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const at = Math.max(0, Math.min(time, total - 1 / FPS)), clips = clipsOf(project), sounds = soundsOf(project);
  const near = clips.filter(c => c.start < at + AHEAD && endOf(c) > at - BEHIND), now = clips.find(c => isOn(c, at));
  // While it is cropped the whole frame is shown, and otherwise only what is kept.
  const { w, h } = frameOf(project, cropping), kept = frameOf(project), c = (!cropping && project.crop) || WHOLE;
  const picture: CSSProperties = { left: `${-c.x / c.w * 100}%`, top: `${-c.y / c.h * 100}%`, width: `${100 / c.w}%`, height: `${100 / c.h}%` };
  const hold = (id: string) => (el: HTMLMediaElement | null) => { if (el) els.current.set(id, el); else els.current.delete(id); };
  const url = (source: string) => media.get(source)?.url;
  const failed = now && (broken.has(now.source) || !media.has(now.source));

  // The clock leads and the files follow it. One is moved only when it is clearly somewhere else.
  useEffect(() => {
    onScreen.current = null;
    for (const x of [...clips, ...sounds]) {
      const el = els.current.get(x.id);
      if (!el) continue;
      const on = isOn(x, at), want = inFile(x, at), rate = "speed" in x ? x.speed : 1;
      if (el.playbackRate !== rate) el.playbackRate = rate;
      el.volume = volumeAt(project, x, at);
      if (on && "speed" in x) onScreen.current = el;
      if (!el.seeking && el.readyState >= 1 && Math.abs(el.currentTime - want) > (on && playing ? 0.25 : 0.02) && !(el.ended && want >= el.duration - 0.05)) el.currentTime = want;
      if (on && playing) { if (el.paused && !el.ended) void el.play().catch(() => undefined); } else if (!el.paused) el.pause();
    }
  });
  useEffect(() => {
    if (!playing) return;
    let id = 0, last = performance.now();
    const step = (t: number) => {
      const el = onScreen.current, passed = Math.min(0.1, (t - last) / 1000);
      last = t;
      // A clip that is still loading holds the clock, so the words and the music never run ahead of it.
      if (!el || el.error || el.ended || el.readyState >= 3) clock.tick(passed);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    // A hidden tab stops the clock but not the sound.
    const hidden = () => { if (document.hidden) clock.pause(); };
    document.addEventListener("visibilitychange", hidden);
    return () => { cancelAnimationFrame(id); document.removeEventListener("visibilitychange", hidden); };
  }, [playing, clock]);

  const over = <>
    {wordsOf(project).filter(x => isOn(x, at)).map(x => <OnScreen key={x.id} words={x} said={x.look === "word" ? wordsSaid(x, at) : null} />)}
    {guide && <Guide tall={kept.w / kept.h < 0.6} />}
  </>;
  return (
    <div className="ve-stage" onPointerDown={e => { if (e.target === e.currentTarget) choose(null); }}>
      <div className="ve-frame" style={{ "--shape": `${w} / ${h}`, "--ratio": w / h } as CSSProperties} data-cropping={cropping || undefined}>
        <div className="ve-picture" style={picture}>{near.map(c => {
          const src = url(c.source), style: CSSProperties = { objectFit: c.fit, opacity: c === now ? fadeAt(c, at) : 0, ...pictureStyle(c, at) };
          if (!src) return null;
          // eslint-disable-next-line @next/next/no-img-element -- the file as it is, from any address
          return media.get(c.source)!.kind === "image" ? <img key={c.id} src={src} alt="" style={style} draggable={false} />
            : <video key={c.id} ref={hold(c.id)} src={src} style={style} playsInline preload="auto" tabIndex={-1} aria-hidden="true" onLoadedMetadata={follow} onSeeked={follow} onError={() => setBroken(b => new Set(b).add(c.source))} />;
        })}</div>
        {sounds.map(s => url(s.source) && <audio key={s.id} ref={hold(s.id)} src={url(s.source)} preload="auto" />)}
        {cropping ? <CropBox>{over}</CropBox> : over}
        {failed && <p className="ve-stage-note"><AlertCircle size={18} /> This clip could not be opened.</p>}
        {!total && <p className="ve-stage-note"><Clapperboard size={22} /> Add a video or an image to begin.</p>}
      </div>
    </div>
  );
}

/** Roughly where the apps lay their own buttons and texts over a video. Nothing important should be there. */
function Guide({ tall }: { tall: boolean }) {
  return <div className="ve-guide" data-tall={tall} aria-hidden="true"><i /><i /><i /></div>;
}
function OnScreen({ words, said }: { words: Words; /** How many words are lit, when they light up one by one. */ said: number | null }) {
  const { project, chosen, choose, change, clock } = useEditor(), on = chosen === words.id;
  // Measured again once the font is there: before that, another one would be measured.
  const [ready, setReady] = useState(() => typeof document !== "undefined" && document.fonts.check("700 16px Montserrat"));
  useEffect(() => { let gone = false; void Promise.all([document.fonts.load("700 16px Montserrat"), document.fonts.load("800 16px Montserrat")]).then(() => { if (!gone) setReady(true); }, () => undefined); return () => { gone = true; }; }, []);
  const { text, look, size } = words, { w, h } = frameOf(project);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `ready` stands for the font
  const lines = useMemo(() => linesOf({ text, look, size }, { w, h }, measureWords(look === "bold")), [text, look, size, w, h, ready]);
  const drag = useRef<{ from: Words; step: string; x: number; y: number; resize: boolean; box: DOMRect } | null>(null);
  const down = (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    clock.pause(); choose(words.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { from: words, step: `drag-${e.timeStamp}`, x: e.clientX, y: e.clientY, resize: (e.target as HTMLElement).dataset.resize !== undefined, box: e.currentTarget.parentElement!.getBoundingClientRect() };
  };
  const moveTo = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.resize) {
      const cx = d.box.x + d.from.x * d.box.width, cy = d.box.y + d.from.y * d.box.height, was = Math.hypot(d.x - cx, d.y - cy) || 1;
      change(p => update(p, words.id, { size: Math.min(0.3, Math.max(0.02, d.from.size * Math.hypot(e.clientX - cx, e.clientY - cy) / was)) }), d.step);
    } else if (Math.hypot(dx, dy) > 3) change(p => update(p, words.id, spot(d.from.x + dx / d.box.width, d.from.y + dy / d.box.height)), d.step);
  };
  const end = () => { drag.current = null; };
  return (
    <button type="button" className={`ve-words is-${words.look}`} aria-pressed={on} aria-label={`Text: ${words.text}`} style={{ left: `${words.x * 100}%`, top: `${words.y * 100}%`, fontSize: `${words.size * 100}cqmin`, color: words.color }}
      onPointerDown={down} onPointerMove={moveTo} onPointerUp={end} onPointerCancel={end} onClick={() => choose(words.id)}
      onKeyDown={e => {
        const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
        if (!by) return;
        e.preventDefault(); e.stopPropagation();
        change(p => update(p, words.id, { x: keep(words.x + by[0] * 0.01), y: keep(words.y + by[1] * 0.01) }), `nudge-${words.id}`);
      }}>
      {lines.map((row, i) => { const before = lines.slice(0, i).reduce((n, l) => n + l.length, 0); return <span key={i} className="ve-line">{said === null ? row.join(" ") || " " : row.map((w, k) => <span key={k} style={{ opacity: before + k < said ? 1 : 0.45 }}>{k ? " " : ""}{w}</span>)}{/* Read as one text, and not seen: a break at the end of a line adds none. */ i < lines.length - 1 ? "\n" : ""}</span>; })}{on && <span className="ve-grip" data-resize="" />}
    </button>
  );
}
const keep = (n: number) => Math.min(0.98, Math.max(0.02, n));
/** The middle of the frame holds on a little. */
const spot = (x: number, y: number) => ({ x: Math.abs(x - 0.5) < 0.015 ? 0.5 : keep(x), y: Math.abs(y - 0.5) < 0.015 ? 0.5 : keep(y) });
