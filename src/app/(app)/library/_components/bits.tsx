"use client";
/** Small pieces every library page uses. */
import { useState, type ReactNode } from "react";
import { AlertCircle, Check, Clapperboard, ImageIcon, MoreHorizontal, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { errorText } from "@/app/lib/api";
import { useDismiss } from "../../studio/ScorePanel";
import type { Source } from "../library";
import type { Said } from "../_hooks/useMedia";

export function Toast({ said, onClose }: { said: Said | null; onClose: () => void }) {
  return said && (
    <div className={`toast lib-toast${said.bad ? " is-bad" : ""}`} role={said.bad ? "alert" : "status"}>
      {said.bad ? <AlertCircle size={16} /> : <Check size={16} />} <span>{said.text}</span>
      {said.undo && <button type="button" className="link" onClick={() => { const { undo } = said; onClose(); undo?.(); }}>Undo</button>}
      {said.bad && <button type="button" className="lib-toast-x" onClick={onClose} aria-label="Dismiss"><X size={15} /></button>}
    </div>
  );
}

export const StudioTag = ({ source }: { source: Source }) => <span className="lib-from">{source === "image" ? <ImageIcon size={13} /> : <Clapperboard size={13} />}{source === "image" ? "Image Studio" : "Video Studio"}</span>;

export interface MenuItem { label: string; icon: ReactNode; onPick: () => void; bad?: boolean }
export function Menu({ label, items, busy }: { label: string; items: MenuItem[]; busy?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div className={`ic-pop lib-menu${open ? " is-open" : ""}`} ref={ref}>
      <button type="button" className="icon-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen(x => !x)}><MoreHorizontal size={18} /></button>
      {open && <div className="bl-menu" role="menu">{items.map((i, n) => <button key={i.label} type="button" role="menuitem" autoFocus={n === 0} className={i.bad ? "is-bad" : undefined} onClick={() => { setOpen(false); i.onPick(); }}>{i.icon} {i.label}</button>)}</div>}
    </div>
  );
}

/** One name. An empty one goes back to the name it had by itself. */
export function NameDialog({ what, now, fallback, onSave, onClose }: { what: string; now: string; fallback: string; onSave: (name: string) => Promise<void>; onClose: () => void }) {
  const [text, setText] = useState(now), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (text.trim() === now) { onClose(); return; }
    setBusy(true); setError(null);
    try { await onSave(text.trim()); onClose(); } catch (err) { setError(errorText(err, "The name could not be saved. Try again.")); setBusy(false); }
  };
  return (
    <Dialog label={`Rename this ${what}`} className="dlg-confirm" onClose={onClose} footer={<><span className="grow" /><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>{busy ? "Saving" : "Save name"}</button></>}>
      <label className="field"><span className="field-label">Name</span><input className="input" autoFocus value={text} maxLength={60} placeholder={fallback} onFocus={e => e.target.select()} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !busy) void save(); }} /></label>
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
    </Dialog>
  );
}
