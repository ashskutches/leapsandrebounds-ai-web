"use client";
/** The tracks. Drag an item to move it, drag its edge to trim it, press the ruler to go to a time. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useClock } from "./clock";
import { Filmstrip, Waveform } from "./Pictures";
import { clock as said, endOf, find, isClip, isWords, lengthOf, move, shift, snap, trim, type Item, type Project, type Track } from "./project";
import { useEditor } from "./state";

const LABEL = 72, ROOM = 48, NEAR_PX = 8, NAMES = { video: "Video", text: "Text", voice: "Voice", music: "Music" }, TALL = { video: 56, text: 34, voice: 40, music: 40 };
const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60];
interface Drag { id: string; mode: "move" | "start" | "end"; from: Project; step: string; x: number; moved: boolean }

export default function Timeline({ zoom }: { /** 1 fits the whole video in the width. */ zoom: number }) {
  const { project, media, total, clock, chosen, choose, change } = useEditor(), { time, playing } = useClock(clock);
  const scroll = useRef<HTMLDivElement>(null), drag = useRef<Drag | null>(null);
  const [width, setWidth] = useState(800), [held, setHeld] = useState<number | null>(null);
  useEffect(() => { const el = scroll.current!, o = new ResizeObserver(() => setWidth(el.clientWidth)); o.observe(el); return () => o.disconnect(); }, []);
  const end = Math.max(total, ...project.tracks.flatMap(t => (t.items as Item[]).map(endOf)));
  // Kept as it is during a drag, so the item stays under the pointer while the length changes.
  const scale = held ?? Math.max(4, (width - LABEL - ROOM) / Math.max(end, 5)) * zoom;
  const step = STEPS.find(s => s * scale >= 56) ?? 120, long = Math.max(end + 2, (width - LABEL) / scale);

  useEffect(() => {
    const el = scroll.current!, x = time * scale;
    if (playing && (x > el.scrollLeft + el.clientWidth - LABEL - 40 || x < el.scrollLeft)) el.scrollLeft = x - 40;
  }, [time, playing, scale]);

  const place = (e: PointerEvent) => e.clientX + scroll.current!.scrollLeft;
  const down = (e: PointerEvent<HTMLElement>, id: string) => {
    if (e.button) return;
    choose(id);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, mode: ((e.target as HTMLElement).dataset.edge as "start" | "end" | undefined) ?? "move", from: project, step: `drag-${e.timeStamp}`, x: place(e), moved: false };
  };
  const moving = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current, at = d && find(d.from, d.id), el = scroll.current!;
    if (!d || !at) return;
    if (!d.moved) { if (Math.abs(place(e) - d.x) < 4) return; d.moved = true; setHeld(scale); clock.pause(); }
    const box = el.getBoundingClientRect();
    if (e.clientX > box.right - 24) el.scrollLeft += 12; else if (e.clientX < box.left + LABEL + 24) el.scrollLeft -= 12;
    const x = at.item, a = x.start, b = endOf(x), onVideo = at.track.kind === "video";
    let by = (place(e) - d.x) / scale;
    // To the edges of the others and to the playhead. A clip has no time of its own, so it does not hold on.
    if (!onVideo || d.mode === "end") by += snap(d.mode === "move" ? [a + by, b + by] : [(d.mode === "start" ? a : b) + by], [0, time, ...d.from.tracks.flatMap(t => (t.items as Item[]).filter(o => o.id !== d.id).flatMap(o => [o.start, endOf(o)]))], NEAR_PX / scale);
    const seconds = isWords(x) ? undefined : media.get(x.source)?.seconds;
    change(() => (d.mode !== "move" ? trim(d.from, d.id, d.mode, by, seconds) : move(d.from, d.id, onVideo ? a + by + lengthOf(x) / 2 : a + by)), d.step);
  };
  const up = () => { drag.current = null; setHeld(null); };
  const seek = (e: PointerEvent<HTMLElement>) => { clock.seek((e.clientX - e.currentTarget.getBoundingClientRect().left) / scale); };
  const keys = (e: KeyboardEvent, id: string, track: Track) => {
    const by = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    change(p => (track.kind === "video" ? shift(p, id, by) : move(p, id, find(p, id)!.item.start + by * (e.shiftKey ? 1 : 0.1))), `nudge-${id}`);
  };

  return (
    <div className="ve-tl" ref={scroll}>
      <div className="ve-tl-in" style={{ width: LABEL + long * scale }}>
        <div className="ve-ruler"><span className="ve-label" />
          <div className="ve-ticks" role="slider" tabIndex={0} aria-label="Time" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.round(time * 10) / 10} aria-valuetext={`${said(time)} of ${said(total)}`}
            onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); clock.pause(); seek(e); }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e); }}>
            {Array.from({ length: Math.floor(long / step) + 1 }, (_, i) => <i key={i} style={{ left: i * step * scale }}>{step < 1 ? (i * step).toFixed(1) : `${Math.floor(i * step / 60)}:${String(i * step % 60).padStart(2, "0")}`}</i>)}
          </div>
        </div>
        {project.tracks.map(t => (
          <div key={t.id} className="ve-row" data-kind={t.kind} role="group" aria-label={`${NAMES[t.kind]} track`}>
            <span className="ve-label">{NAMES[t.kind]}</span>
            <div className="ve-lane" style={{ height: TALL[t.kind] }} onPointerDown={e => { if (e.target === e.currentTarget) choose(null); }}>
              {(t.items as Item[]).map(x => {
                const m = isWords(x) ? null : media.get(x.source), wide = Math.max(6, lengthOf(x) * scale - 2), name = isWords(x) ? x.text : m?.name ?? "Missing file";
                return (
                  <button type="button" key={x.id} className="ve-item" data-missing={(!isWords(x) && !m) || undefined} data-past={x.start >= total || undefined} aria-pressed={chosen === x.id} aria-label={`${name}, ${said(x.start)} to ${said(endOf(x))}`} style={{ left: x.start * scale, width: wide }}
                    onPointerDown={e => down(e, x.id)} onPointerMove={moving} onPointerUp={up} onPointerCancel={up} onClick={() => choose(x.id)} onKeyDown={e => keys(e, x.id, t)}>
                    {m && isClip(x) && <Filmstrip clip={x} media={m} width={wide} height={TALL.video - 4} />}
                    {m && !isClip(x) && !isWords(x) && <Waveform sound={x} media={m} width={wide} height={TALL.music - 4} />}
                    <span className="ve-name">{name}</span>
                    <span className="ve-edge" data-edge="start" /><span className="ve-edge" data-edge="end" />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div className="ve-head" style={{ left: LABEL + time * scale }} aria-hidden="true" />
      </div>
    </div>
  );
}
