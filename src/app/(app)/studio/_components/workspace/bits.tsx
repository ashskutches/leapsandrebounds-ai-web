"use client";
/** Small pieces the studio's sections share. */
import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy, ImageIcon } from "lucide-react";
import { Tip } from "../../ScorePanel";
import { smallPhoto } from "../../photos";

/** A photo in a tile: the small copy, then the original if that cannot be had, then an icon. Never a blank or broken picture. */
export function Photo({ src, alt, width }: { src: string; alt: string; /** How wide to ask for: about twice the tile. */ width: number }) {
  const [failed, setFailed] = useState<{ src: string; times: number }>({ src, times: 0 });
  const times = failed.src === src ? failed.times : 0, small = smallPhoto(src, width);
  if (times > 1 || (times === 1 && small === src)) return <span role="img" aria-label={alt || "Photo not available"}><ImageIcon size={20} /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={times ? src : small} alt={alt} decoding="async" onError={() => setFailed({ src, times: times + 1 })} />;
}

/** A new image cannot be made with no rebounder chosen. */
export const NEEDS_REBOUNDER = "Pick a rebounder under Product & scene first.";
export const SCENE_QUESTIONS = ["setting", "person", "light"];
/** Ends a subject that is not a person, so the image model adds no one. */
export const NO_PEOPLE = "No people in the photograph.";
export const OTHER_SUBJECTS = [
  { label: "A dog", text: `A friendly golden retriever sits on the floor beside the rebounder, looking at the camera. ${NO_PEOPLE}` },
  { label: "A cat", text: `A tabby cat sits on the mat of the rebounder, looking at the camera. ${NO_PEOPLE}` },
  { label: "A child's toys", text: `A few children's toys lie on the floor near the rebounder. ${NO_PEOPLE}` },
];

export function Field({ label, hint, tip, children }: { label: string; hint?: string; tip?: string; children: ReactNode }) {
  return (
    <div className="ic-field">
      <div className="ic-field-head"><span>{label}{tip && <Tip text={tip} />}</span>{hint && <small>{hint}</small>}</div>
      {children}
    </div>
  );
}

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
