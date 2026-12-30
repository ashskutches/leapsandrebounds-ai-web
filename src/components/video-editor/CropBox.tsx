"use client";
/** The box on the picture that says what is kept. Every side is pulled on its own, by hand or with the arrows. */
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { WHOLE, pullCrop, setCrop, type Crop, type Side } from "./project";
import { useEditor } from "./state";

const SIDES: { side: Side; name: string }[] = [
  { side: "", name: "Move the crop" }, { side: "n", name: "Top side" }, { side: "e", name: "Right side" }, { side: "s", name: "Bottom side" }, { side: "w", name: "Left side" },
  { side: "nw", name: "Top left corner" }, { side: "ne", name: "Top right corner" }, { side: "se", name: "Bottom right corner" }, { side: "sw", name: "Bottom left corner" },
];
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export default function CropBox({ children }: { /** What is laid over the part that is kept. */ children: ReactNode }) {
  const { project, change } = useEditor(), crop = project.crop ?? WHOLE, box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ side: Side; from: Crop; step: string; x: number; y: number; w: number; h: number } | null>(null);
  const place: CSSProperties = { left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` };
  const down = (side: Side) => (e: PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { width: w, height: h } = box.current!.parentElement!.getBoundingClientRect();
    drag.current = { side, from: crop, step: `drag-${e.timeStamp}`, x: e.clientX, y: e.clientY, w, h };
  };
  const moveTo = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (d) change(p => setCrop(p, pullCrop(d.from, d.side, (e.clientX - d.x) / d.w, (e.clientY - d.y) / d.h)), d.step);
  };
  const end = () => { drag.current = null; };
  const keys = (side: Side) => (e: KeyboardEvent) => {
    const by = ARROWS[e.key], n = e.shiftKey ? 0.05 : 0.01;
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    change(p => setCrop(p, pullCrop(p.crop ?? WHOLE, side, by[0] * n, by[1] * n)), `crop-${side}`);
  };
  return <>
    <div className="ve-shade" aria-hidden="true"><div style={place} /></div>
    <div ref={box} className="ve-crop" role="group" aria-label="Crop" style={place}>
      <div className="ve-crop-in" inert>{children}</div>
      {SIDES.map(({ side, name }) => <button key={side} type="button" data-side={side} aria-label={name} onPointerDown={down(side)} onPointerMove={moveTo} onPointerUp={end} onPointerCancel={end} onKeyDown={keys(side)} />)}
    </div>
  </>;
}
