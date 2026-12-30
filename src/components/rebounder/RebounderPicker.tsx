"use client";
/**
 * The rebounder in 3D: dragged to any angle, in the colour and size that are chosen, with a switch
 * for keeping that angle or leaving it free. Used by Image Studio and Video Studio.
 */
import { useEffect, useRef, useState } from "react";
import { Lock, LockOpen, Rotate3d } from "lucide-react";
import { ANGLES, angleName, sameAngle, viewOf, type RebounderSize, type View } from "./angle";
import type { Viewer } from "./viewer";

export default function RebounderPicker({ color, size, view, onView, onSize, kept, free, photo }: {
  color: string; size: RebounderSize; view: View; onView: (v: View) => void; onSize: (s: RebounderSize) => void;
  /** What keeping the angle means here, and what leaving it free means. */ kept: string; free: string;
  /** Shown where 3D cannot be drawn. */ photo: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), viewer = useRef<Viewer | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "none">("loading");
  /** While it is held, the angle is only here. Letting go hands it on. */
  const [held, setHeld] = useState<View | null>(null), hold = useRef<{ x: number; y: number; from: View; now: View } | null>(null);
  const latest = useRef({ color, size, view });
  useEffect(() => { latest.current = { color, size, view }; }, [color, size, view]);

  useEffect(() => {
    let dead = false, mine: Viewer | null = null;
    void (async () => {
      try {
        const { Viewer: Open } = await import("./viewer"), now = latest.current;
        if (dead || !canvas.current) return;
        mine = await Open.open(canvas.current, { size: now.size, color: now.color, angle: now.view });
        if (dead) { mine.dispose(); return; }
        viewer.current = mine; mine.set(latest.current); mine.turnTo(latest.current.view, false); setState("ready");
      } catch { if (!dead) setState("none"); }
    })();
    return () => { dead = true; viewer.current = null; mine?.dispose(); };
  }, []);
  useEffect(() => { viewer.current?.set({ size, color }); }, [size, color]);
  const { turn, tilt } = view;
  // A view from elsewhere, such as a button or another draft, is turned to. The one just let go of is there already.
  useEffect(() => { const v = viewer.current; if (v && !hold.current && !sameAngle(viewOf({ ...v.angle }), { turn, tilt })) v.turnTo({ turn, tilt }, true); }, [turn, tilt]);

  const shown = held ?? view;
  const move = (v: View) => { setHeld(v); viewer.current?.turnTo(v, false); };
  const end = () => { const h = hold.current; hold.current = null; setHeld(null); if (h && !sameAngle(h.now, h.from)) onView(h.now); };
  const step = (a: number, b: number) => onView(viewOf({ ...view, turn: view.turn + a, tilt: view.tilt + b }));
  return (
    <div className="r3">
      <div className="r3-stage" data-held={held ? true : undefined}>
        {state === "none"
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt={`The rebounder with ${color} bungees`} />
          : <canvas ref={canvas} role="slider" tabIndex={0} aria-label="Angle of the rebounder. Drag it, or use the arrow keys" aria-valuemin={-179} aria-valuemax={180} aria-valuenow={shown.turn} aria-valuetext={`${angleName(shown)}, turned ${shown.turn} degrees, seen from ${shown.tilt} degrees up`}
              onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); hold.current = { x: e.clientX, y: e.clientY, from: view, now: view }; move(view); }}
              onPointerMove={e => { const h = hold.current; if (!h) return; h.now = viewOf({ ...h.from, turn: h.from.turn - (e.clientX - h.x) * 0.5, tilt: h.from.tilt + (e.clientY - h.y) * 0.35 }); move(h.now); }}
              onPointerUp={end} onPointerCancel={end}
              onKeyDown={e => { const by = e.shiftKey ? 15 : 3, go = ({ ArrowLeft: [by, 0], ArrowRight: [-by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] } as const)[e.key as "ArrowUp"]; if (go) { e.preventDefault(); step(go[0], go[1]); } }} />}
        {state === "loading" && <div className="skeleton" aria-busy="true" />}
        {state === "ready" && <span className="r3-tip" aria-hidden="true"><Rotate3d size={14} /> {held ? `${shown.turn}°, ${shown.tilt}° up` : "Drag to turn"}</span>}
        <div className="r3-size" role="group" aria-label="Rebounder size">
          {(["40", "48"] as const).map(s => <button key={s} type="button" aria-pressed={size === s} onClick={() => onSize(s)}>{s} inch</button>)}
        </div>
      </div>
      {state !== "none" && <>
        <div className="ic-chips r3-angles" role="group" aria-label="Angles">
          {ANGLES.map(a => <button key={a.id} type="button" className="chip" aria-pressed={sameAngle(a, view)} onClick={() => onView({ ...view, turn: a.turn, tilt: a.tilt })}>{a.label}</button>)}
        </div>
        <div className="r3-lock">
          <button type="button" role="switch" aria-checked={view.lock} aria-label="Lock this angle" onClick={() => onView({ ...view, lock: !view.lock })}><i /></button>
          <p><strong>{view.lock ? <><Lock size={14} /> Angle locked</> : <><LockOpen size={14} /> Free form</>}</strong> {view.lock ? kept : free}</p>
        </div>
      </>}
    </div>
  );
}
