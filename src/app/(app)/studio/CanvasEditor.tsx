"use client";
/**
 * CanvasEditor: the picture with text and avatars laid over it.
 *
 * Layers are plain positioned elements, placed in fractions of the picture, so
 * the same numbers drive the on-screen canvas and the full-size export
 * (renderComposite in lib.ts). Select a layer to change it; drag it to move it;
 * drag its right edge to make it wider or narrower.
 *
 * History is owned here: every finished change (a drag that ends, a field that
 * changes) is one undo step, and typing in a text box is folded into a single
 * step until the box loses focus.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowUpToLine, Copy, ImagePlus, Redo2, Trash2, Type, Undo2,
} from "lucide-react";
import { BRAND_COLORS, FONTS, fontFamily, uid, type Avatar, type Layer } from "./lib";
import { shadeCss } from "./contrast";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Render one layer. Shared by the editor and the read-only preview. */
export function LayerView({ layer, height }: { layer: Layer; height: number }) {
  if (layer.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={layer.src} alt={layer.label ?? ""} draggable={false} className={`cv-img${layer.round ? " is-round" : ""}`} />;
  }
  const px = (layer.size ?? 0.05) * height;
  return (
    <div className="cv-text" style={{
      fontFamily: fontFamily(layer.font), fontSize: px, fontWeight: layer.weight ?? 700, color: layer.color ?? "#fff",
      textAlign: layer.align ?? "left", lineHeight: 1.2,
      ...(layer.fill ? { background: layer.fill, padding: `${px * 0.55}px ${px * 0.9}px`, borderRadius: px * 1.4 } : {}),
      ...(layer.shade && !layer.fill ? { background: shadeCss(layer.color ?? "#ffffff", layer.shade), borderRadius: px * 0.3, boxShadow: `0 0 ${px * 0.5}px ${px * 0.3}px ${shadeCss(layer.color ?? "#ffffff", layer.shade)}` } : {}),
      ...(layer.shadow && !layer.fill ? { textShadow: `0 ${px * 0.04}px ${px * 0.35}px rgba(0,0,0,0.45)` } : {}),
    }}>{layer.text}</div>
  );
}

/** The picture with its layers, not editable. Used in the preview and the review modal. */
export function Composite({ background, layers, aspect }: { background: string; layers: Layer[]; aspect: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el); setH(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="cv-stage" style={{ aspectRatio: String(aspect) }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={background} alt="" className="cv-bg" draggable={false} />
      {h > 0 && layers.map(l => (
        <div key={l.id} className="cv-layer is-static" style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%`, width: `${l.w * 100}%` }}>
          <LayerView layer={l} height={h} />
        </div>
      ))}
    </div>
  );
}

export default function CanvasEditor({ background, aspect, layers, onChange, avatars, defaultFont }: {
  background: string;
  aspect: number;
  layers: Layer[];
  onChange: (layers: Layer[]) => void;
  avatars: Avatar[];
  defaultFont: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [live, setLive] = useState<Layer[] | null>(null); // layers mid-drag, before they are committed
  const [past, setPast] = useState<Layer[][]>([]);
  const [future, setFuture] = useState<Layer[][]>([]);
  const [avatarMenu, setAvatarMenu] = useState(false);
  const typing = useRef(false); // true while a text field is being typed into: one undo step for the whole edit

  const shown = live ?? layers;
  const sel = shown.find(l => l.id === selected) ?? null;

  useEffect(() => {
    const el = stage.current; if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el); setH(el.clientHeight);
    return () => ro.disconnect();
  }, []);

  /** Apply a change as one undo step. */
  const commit = useCallback((next: Layer[], opts: { merge?: boolean } = {}) => {
    if (!opts.merge) { setPast(p => [...p.slice(-49), layers]); setFuture([]); }
    onChange(next);
  }, [layers, onChange]);

  // Plain reads of `past` and `future`, not updater functions: an updater runs
  // twice in development, and one that calls onChange would undo two steps.
  const undo = useCallback(() => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast(past.slice(0, -1));
    setFuture([layers, ...future].slice(0, 50));
    onChange(prev);
  }, [past, future, layers, onChange]);

  const redo = useCallback(() => {
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1));
    setPast([...past.slice(-49), layers]);
    onChange(next);
  }, [past, future, layers, onChange]);

  const patch = (id: string, change: Partial<Layer>, opts: { merge?: boolean } = {}) =>
    commit(layers.map(l => (l.id === id ? { ...l, ...change } : l)), opts);

  const remove = useCallback((id: string) => { commit(layers.filter(l => l.id !== id)); setSelected(null); }, [commit, layers]);

  // ── Keyboard: undo, redo, delete, nudge ────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inField = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (inField) return; // let the field undo its own typing
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y" && !inField) { e.preventDefault(); redo(); return; }
      if (inField || !selected) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(selected); return; }
      if (e.key === "Escape") { setSelected(null); return; }
      const step = e.shiftKey ? 0.02 : 0.005;
      const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const d = move[e.key];
      if (d) {
        e.preventDefault();
        const l = layers.find(x => x.id === selected);
        if (l) patch(selected, { x: clamp(l.x + d[0], -0.1, 0.98), y: clamp(l.y + d[1], -0.1, 0.98) });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, layers, undo, redo, remove]);

  // ── Drag to move, drag the handle to resize ────────────────────────────────
  const startDrag = (e: React.PointerEvent, id: string, mode: "move" | "resize") => {
    e.preventDefault(); e.stopPropagation();
    setSelected(id);
    const el = stage.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    const start = layers.find(l => l.id === id); if (!start) return;
    const sx = e.clientX, sy = e.clientY;
    let latest: Layer[] | null = null;
    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / rect.width, dy = (ev.clientY - sy) / rect.height;
      latest = layers.map(l => {
        if (l.id !== id) return l;
        if (mode === "resize") return { ...l, w: clamp(start.w + dx, 0.06, 1.2) };
        return { ...l, x: clamp(start.x + dx, -0.2, 0.98), y: clamp(start.y + dy, -0.2, 0.98) };
      });
      setLive(latest);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setLive(null);
      if (latest) commit(latest);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // ── Adding ─────────────────────────────────────────────────────────────────
  const addText = (preset: "headline" | "body" | "button") => {
    const base: Layer = { id: uid(), kind: "text", x: 0.1, y: 0.42, w: 0.8, font: defaultFont, align: "center", color: "#ffffff", shadow: true };
    const layer: Layer =
      preset === "headline" ? { ...base, text: "Your headline", size: 0.075, weight: 800 }
      : preset === "body" ? { ...base, text: "A short line of supporting text.", size: 0.034, weight: 500 }
      : { ...base, x: 0.32, w: 0.36, text: "Shop now", size: 0.032, weight: 800, color: "#1a1a1c", fill: "#e98d20", shadow: false };
    commit([...layers, layer]);
    setSelected(layer.id);
  };
  const addAvatar = (a: Avatar) => {
    const layer: Layer = { id: uid(), kind: "image", x: 0.06, y: 0.06, w: 0.18, src: a.image_url, round: true, label: a.name };
    commit([...layers, layer]);
    setSelected(layer.id);
    setAvatarMenu(false);
  };

  return (
    <div className="cv">
      <div className="cv-main">
        <div className="cv-bar">
          <button type="button" className="btn btn-sm" onClick={() => addText("headline")}><Type size={16} /> Headline</button>
          <button type="button" className="btn btn-sm" onClick={() => addText("body")}><Type size={16} /> Text</button>
          <button type="button" className="btn btn-sm" onClick={() => addText("button")}>Button</button>
          <div className="cv-pop">
            <button type="button" className="btn btn-sm" onClick={() => setAvatarMenu(v => !v)} aria-expanded={avatarMenu} disabled={avatars.length === 0}
              title={avatars.length === 0 ? "No avatars yet. Add one in step 2." : "Add an avatar picture"}>
              <ImagePlus size={16} /> Avatar
            </button>
            {avatarMenu && (
              <div className="cv-menu">
                {avatars.map(a => (
                  <button key={a.id} type="button" onClick={() => addAvatar(a)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.image_url} alt="" />{a.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="grow" />
          <button type="button" className="btn btn-sm" onClick={undo} disabled={!past.length} title="Undo (Cmd or Ctrl + Z)" aria-label="Undo"><Undo2 size={16} /></button>
          <button type="button" className="btn btn-sm" onClick={redo} disabled={!future.length} title="Redo (Shift + Cmd or Ctrl + Z)" aria-label="Redo"><Redo2 size={16} /></button>
        </div>

        <div ref={stage} className="cv-stage is-editing" style={{ aspectRatio: String(aspect) }} onPointerDown={() => setSelected(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={background} alt="" className="cv-bg" draggable={false} />
          {h > 0 && shown.map(l => (
            <div key={l.id} className={`cv-layer${l.id === selected ? " is-selected" : ""}`}
              style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%`, width: `${l.w * 100}%` }}
              onPointerDown={e => startDrag(e, l.id, "move")}
              role="button" tabIndex={0} aria-label={l.kind === "text" ? `Text: ${l.text}` : `Picture: ${l.label ?? "image"}`}
              onFocus={() => setSelected(l.id)}>
              <LayerView layer={l} height={h} />
              {l.id === selected && <span className="cv-handle" onPointerDown={e => startDrag(e, l.id, "resize")} aria-hidden />}
            </div>
          ))}
        </div>
        <p className="cv-tip">Click a layer to select it. Drag to move, drag the orange handle to resize, arrow keys to nudge, Delete to remove.</p>
      </div>

      {/* ── Inspector ─────────────────────────────────────────────────────── */}
      <aside className="cv-side">
        {!sel && (
          <div className="cv-empty">
            <strong>Nothing selected</strong>
            <p>Select a layer on the picture to change its words, font, size or colour. Use the buttons above to add more.</p>
            {layers.length > 0 && (
              <ul>
                {layers.map(l => (
                  <li key={l.id}><button type="button" onClick={() => setSelected(l.id)}>{l.kind === "text" ? (l.text ?? "").slice(0, 34) || "Empty text" : `Picture: ${l.label ?? "image"}`}</button></li>
                ))}
              </ul>
            )}
          </div>
        )}

        {sel?.kind === "text" && (
          <>
            <label className="cv-field">Words
              <textarea className="input" rows={3} value={sel.text ?? ""}
                onFocus={() => { typing.current = false; }}
                onChange={e => { patch(sel.id, { text: e.target.value }, { merge: typing.current }); typing.current = true; }}
                onBlur={() => { typing.current = false; }} />
            </label>
            <label className="cv-field">Font
              <select className="input" value={sel.font ?? "montserrat"} onChange={e => patch(sel.id, { font: e.target.value })}>
                {FONTS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </label>
            <label className="cv-field">Size
              <input type="range" min={0.015} max={0.2} step={0.002} value={sel.size ?? 0.05}
                onPointerDown={() => { typing.current = false; }}
                onChange={e => { patch(sel.id, { size: Number(e.target.value) }, { merge: typing.current }); typing.current = true; }}
                onPointerUp={() => { typing.current = false; }} />
            </label>
            <div className="cv-field">Colour
              <div className="cv-swatches">
                {BRAND_COLORS.map(c => (
                  <button key={c.id} type="button" title={c.name} aria-label={c.name} aria-pressed={sel.color === c.hex}
                    className={sel.color === c.hex ? "is-on" : ""} style={{ background: c.hex }} onClick={() => patch(sel.id, { color: c.hex })} />
                ))}
                <input type="color" value={sel.color ?? "#ffffff"} onChange={e => { patch(sel.id, { color: e.target.value }, { merge: typing.current }); typing.current = true; }}
                  onBlur={() => { typing.current = false; }} aria-label="Custom colour" />
              </div>
            </div>
            <div className="cv-field">Style
              <div className="row">
                <button type="button" className="chip" aria-pressed={(sel.weight ?? 700) >= 700} onClick={() => patch(sel.id, { weight: (sel.weight ?? 700) >= 700 ? 500 : 800 })} aria-label="Bold"><b>B</b></button>
                {(["left", "center", "right"] as const).map(a => (
                  <button key={a} type="button" className={(sel.align ?? "left") === a ? "is-on" : ""} onClick={() => patch(sel.id, { align: a })} aria-label={`Align ${a}`}>
                    {a === "left" ? <AlignLeft size={16} /> : a === "center" ? <AlignCenter size={16} /> : <AlignRight size={16} />}
                  </button>
                ))}
                <button type="button" className="chip" aria-pressed={sel.shadow} onClick={() => patch(sel.id, { shadow: !sel.shadow })} title="Soft shadow, for text over a busy photo">Shadow</button>
                <button type="button" className="chip" aria-pressed={!!sel.shade} onClick={() => patch(sel.id, { shade: sel.shade ? 0 : 0.5 })} title="A soft shade behind the words">Shade</button>
              </div>
            </div>
            <div className="cv-field">Button background
              <div className="cv-swatches">
                <button type="button" className={!sel.fill ? "is-on cv-none" : "cv-none"} onClick={() => patch(sel.id, { fill: "" })} aria-label="No background" title="None" />
                {BRAND_COLORS.map(c => (
                  <button key={c.id} type="button" title={c.name} aria-label={`${c.name} background`} aria-pressed={sel.fill === c.hex}
                    className={sel.fill === c.hex ? "is-on" : ""} style={{ background: c.hex }} onClick={() => patch(sel.id, { fill: c.hex })} />
                ))}
              </div>
            </div>
          </>
        )}

        {sel?.kind === "image" && (
          <>
            <label className="cv-field">Size
              <input type="range" min={0.06} max={0.6} step={0.005} value={sel.w}
                onPointerDown={() => { typing.current = false; }}
                onChange={e => { patch(sel.id, { w: Number(e.target.value) }, { merge: typing.current }); typing.current = true; }}
                onPointerUp={() => { typing.current = false; }} />
            </label>
            <div className="cv-field">Shape
              <div className="row">
                <button type="button" className="chip" aria-pressed={sel.round} onClick={() => patch(sel.id, { round: true })}>Circle</button>
                <button type="button" className="chip" aria-pressed={!sel.round} onClick={() => patch(sel.id, { round: false })}>Original</button>
              </div>
            </div>
          </>
        )}

        {sel && (
          <div className="cv-actions">
            <button type="button" className="btn btn-sm" onClick={() => { const copy = { ...sel, id: uid(), x: clamp(sel.x + 0.03, 0, 0.9), y: clamp(sel.y + 0.03, 0, 0.9) }; commit([...layers, copy]); setSelected(copy.id); }}><Copy size={16} /> Duplicate</button>
            <button type="button" className="btn btn-sm" onClick={() => commit([...layers.filter(l => l.id !== sel.id), sel])}><ArrowUpToLine size={16} /> To front</button>
            <button type="button" className="btn btn-sm" onClick={() => remove(sel.id)}><Trash2 size={16} /> Delete</button>
          </div>
        )}
      </aside>
    </div>
  );
}
