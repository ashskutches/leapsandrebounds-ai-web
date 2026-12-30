"use client";
/** On a scenario or a saved person: favourite it, rename it, or delete it after a question. Nothing looks saved before the server says so. */
import { useState } from "react";
import { AlertCircle, PenLine, Star, Trash2, Wand2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import { errorText } from "@/app/lib/api";

export default function TileActions({ name, max, favorite, onFavorite, onRename, onRemove, removing, onEdit }: {
  name: string; max: number; favorite: boolean; onFavorite: (to: boolean) => Promise<unknown>; onRename: (name: string) => Promise<unknown>; onRemove: () => Promise<unknown>;
  /** What deleting it does, before it is done. */ removing: string; /** Opens what changes more than its name. */ onEdit?: () => void;
}) {
  const [open, setOpen] = useState<"" | "name" | "delete" | "failed">("");
  const [text, setText] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (run: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await run(); setOpen(""); } catch (err) { setError(errorText(err, "That could not be saved. Try again.")); setOpen(o => o || "failed"); }
    setBusy(false);
  };
  const show = (what: "name" | "delete") => { setText(name); setError(null); setOpen(what); };
  const clean = text.trim(), save = () => { if (clean && clean !== name) void act(() => onRename(clean)); else if (clean) setOpen(""); };
  const cancel = <><span className="grow" /><button type="button" className="btn" onClick={() => setOpen("")} disabled={busy}>{open === "failed" ? "Close" : "Cancel"}</button></>;
  return (
    <>
      <span className="vs-acts">
        <button type="button" className={favorite ? "is-on" : undefined} aria-pressed={favorite} aria-label={`Favourite: ${name}`} data-tip={favorite ? "Remove from favourites" : "Add to favourites"} disabled={busy} onClick={() => void act(() => onFavorite(!favorite))}><Star size={14} /></button>
        {onEdit && <button type="button" aria-label={`Change ${name}`} data-tip="Change the scenario" onClick={onEdit}><Wand2 size={13} /></button>}
        <button type="button" aria-label={`Rename ${name}`} data-tip="Rename" onClick={() => show("name")}><PenLine size={13} /></button>
        <button type="button" className="is-del" aria-label={`Delete ${name}`} data-tip="Delete" onClick={() => show("delete")}><Trash2 size={13} /></button>
      </span>
      {open && (
        <Dialog label={open === "delete" ? `Delete ${name}?` : open === "name" ? `Rename ${name}` : "Not saved"} className="dlg-confirm" onClose={() => setOpen("")} footer={<>
          {cancel}
          {open === "delete" && <button type="button" className="btn btn-danger" onClick={() => void act(onRemove)} disabled={busy}><Trash2 size={16} /> Delete</button>}
          {open === "name" && <button type="button" className="btn btn-primary" onClick={save} disabled={busy || !clean}>Save name</button>}
        </>}>
          {open === "delete" && <p>{removing}</p>}
          {open === "name" && <label className="field"><span className="field-label">Name</span><input className="input" autoFocus value={text} maxLength={max} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter") save(); }} /></label>}
          {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
        </Dialog>
      )}
    </>
  );
}
