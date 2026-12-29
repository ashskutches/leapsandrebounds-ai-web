"use client";
/** On a scenario or a saved person: favourite it, or open a small window to rename or remove it. Nothing looks saved before the server says so. */
import { useState } from "react";
import { AlertCircle, PenLine, Star, Trash2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import { errorText } from "@/app/lib/api";

export default function TileActions({ name, max, favorite, onFavorite, onRename, onRemove, removing }: {
  name: string; max: number; favorite: boolean; onFavorite: (to: boolean) => Promise<unknown>; onRename: (name: string) => Promise<unknown>; onRemove: () => Promise<unknown>;
  /** What removing it does, before it is done. */ removing: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(name);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (run: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await run(); setOpen(false); } catch (err) { setError(errorText(err, "That could not be saved. Try again.")); setOpen(true); }
    setBusy(false);
  };
  const show = () => { setText(name); setSure(false); setError(null); setOpen(true); };
  const clean = text.trim(), save = () => { if (clean && clean !== name) void act(() => onRename(clean)); else if (clean) setOpen(false); };
  return (
    <>
      <button type="button" className={`vs-fav${favorite ? " is-on" : ""}`} aria-pressed={favorite} aria-label={`Favourite: ${name}`} data-tip={favorite ? "Remove from favourites" : "Add to favourites"} disabled={busy} onClick={() => void act(() => onFavorite(!favorite))}><Star size={15} /></button>
      <button type="button" className="vs-edit" aria-label={`Rename or remove ${name}`} data-tip="Rename or remove" onClick={show}><PenLine size={14} /></button>
      {open && (
        <Dialog label={sure ? `Remove ${name}?` : `Edit ${name}`} className="dlg-confirm" onClose={() => setOpen(false)} footer={sure ? <>
          <span className="grow" />
          <button type="button" className="btn" onClick={() => setSure(false)} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-danger" onClick={() => void act(onRemove)} disabled={busy}>Remove</button>
        </> : <>
          <button type="button" className="btn" onClick={() => setSure(true)} disabled={busy}><Trash2 size={16} /> Remove</button>
          <span className="grow" />
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy || !clean}>Save name</button>
        </>}>
          {sure ? <p>{removing}</p> : <label className="field"><span className="field-label">Name</span><input className="input" autoFocus value={text} maxLength={max} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter") save(); }} /></label>}
          {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
        </Dialog>
      )}
    </>
  );
}
