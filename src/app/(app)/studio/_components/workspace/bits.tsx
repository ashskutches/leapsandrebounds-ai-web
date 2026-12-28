"use client";
/** Small pieces the studio's sections share. */
import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

/** A new image cannot be made with no rebounder chosen. */
export const NEEDS_REBOUNDER = "Pick a rebounder first.";
/** A small copy icon beside one field: copies just that field, and shows a tick when it has. */
export function CopyIcon({ text, what }: { text: string; what: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="ic-copy-one" aria-label={`Copy the ${what}`} data-tip={done ? "Copied" : `Copy the ${what}`} disabled={!text}
      onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* clipboard blocked */ } }}>
      {done ? <Check size={15} /> : <Copy size={15} />}
    </button>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="link" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* clipboard blocked */ } }}>
      {done ? <Check size={16} /> : <Copy size={16} />} {done ? "Copied" : label}
    </button>
  );
}

/** A small diagram of where a layout puts text. */
export function LayoutSketch({ box }: { box: { x: number; y: number; w: number } | null }) {
  return (
    <span className="ic-sketch">
      <i className="ic-sketch-subject" style={box && box.w < 0.5 ? (box.x < 0.3 ? { left: "56%" } : { left: "12%" }) : box && box.y > 0.6 ? { top: "14%" } : box && box.y < 0.2 ? { top: "44%" } : {}} />
      {box && <i className="ic-sketch-text" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%` }} />}
    </span>
  );
}

/** The page's outline while its lists load for the first time. Later visits come from the cache and skip it. */
export function StudioSkeleton() {
  return (
    <div className="ic-wrap" aria-busy="true" aria-label="Loading Image Studio">
      <header className="page-head"><div><h1>Image Studio</h1><p>Getting your products, people and options ready.</p></div></header>
      <div className="skeleton" style={{ height: 112, marginBottom: 32, borderRadius: 20 }} />
      <div className="skeleton" style={{ height: 26, width: 260, marginBottom: 20 }} />
      <div className="ic-tiles is-small">{Array.from({ length: 7 }, (_, i) => <div key={i} className="skeleton" style={{ height: 128 }} />)}</div>
      <div className="skeleton" style={{ height: 46, marginTop: 32 }} />
    </div>
  );
}

/** Seconds since something started, for a wait long enough that people wonder whether it is stuck. */
export function Elapsed({ running }: { running: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const t = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => { clearInterval(t); setSeconds(0); };
  }, [running]);
  return <>{seconds}s</>;
}
