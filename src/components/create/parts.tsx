"use client";
/**
 * Small pieces for any page that makes something: Image Studio now, Video
 * Studio next. Everything in this folder takes plain values and callbacks, and
 * knows nothing about the page it is on.
 */
import { useState, type ReactNode } from "react";
import { ImageIcon, Info } from "lucide-react";
import { smallPhoto } from "./photos";

/** An info mark that explains the thing beside it, on hover and on keyboard focus. */
export function Tip({ text, side }: { text: string; side?: "bottom" | "right" }) {
  return <span className="tip" tabIndex={0} role="note" aria-label={text} data-tip={text} data-tip-side={side}><Info size={14} /></span>;
}

/** A photo in a tile: the small copy, then the original if that cannot be had, then an icon. Never a blank or broken picture. */
export function Photo({ src, alt, width }: { src: string; alt: string; /** How wide to ask for: about twice the tile. */ width: number }) {
  const [failed, setFailed] = useState<{ src: string; times: number }>({ src, times: 0 });
  const times = failed.src === src ? failed.times : 0, small = smallPhoto(src, width);
  if (times > 1 || (times === 1 && small === src)) return <span role="img" aria-label={alt || "Photo not available"}><ImageIcon size={20} /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={times ? src : small} alt={alt} decoding="async" onError={() => setFailed({ src, times: times + 1 })} />;
}

export function Field({ label, hint, tip, children }: { label: string; hint?: string; tip?: string; children: ReactNode }) {
  return (
    <div className="ic-field">
      <div className="ic-field-head"><span>{label}{tip && <Tip text={tip} />}</span>{hint && <small>{hint}</small>}</div>
      {children}
    </div>
  );
}

/** One choice out of a few, as chips. */
export function Choices({ options, value, onChange }: { options: { id: string; label: string; hint?: string }[]; value: string; onChange: (id: string) => void }) {
  return <div className="ic-chips">{options.map(o => <button key={o.id} type="button" className="chip" aria-pressed={value === o.id} title={o.hint} onClick={() => onChange(o.id)}>{o.label}</button>)}</div>;
}

/** A small outline in the shape the result will have. */
export function FormatShape({ aspect = 1 }: { aspect?: number }) {
  return <span className="ws-shape" aria-hidden="true"><i style={{ aspectRatio: String(aspect), ...(aspect >= 1 ? { width: 22 } : { height: 22 }) }} /></span>;
}
