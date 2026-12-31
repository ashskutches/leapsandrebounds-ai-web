"use client";
/** A new saved person, made from a description or from a photo. The same list as Image Studio's. */
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Sparkles, Upload } from "lucide-react";
import Dialog from "@/components/Dialog";
import { whileGenerating } from "@/components/LeaveWarning";
import { api, errorText, post, type Avatar } from "../../../studio/lib";

const MIN = 8;

export default function NewPersonDialog({ suggestions, onAdded, onClose }: { suggestions: string[]; onAdded: (a: Avatar) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<"" | "make" | "upload">("");
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  // Closed while one is being made: it is saved with the others, and nothing changes under the person's hands.
  const closed = useRef(false);
  useEffect(() => { closed.current = false; return () => { closed.current = true; }; }, []);

  const run = async (what: "make" | "upload", get: () => Promise<{ avatar: Avatar }>) => {
    setBusy(what); setError(null);
    try { const { avatar } = await get(); if (!closed.current) onAdded(avatar); }
    catch (err) { setError(errorText(err, "The person could not be added.")); setBusy(""); }
  };
  const make = () => run("make", () => whileGenerating("avatar", () => post("/admin/studio/avatars/generate", { description: text.trim(), ...(name.trim() ? { name: name.trim() } : {}) })));
  const upload = (file: File) => run("upload", () => {
    const form = new FormData();
    form.append("file", file); form.append("name", (name.trim() || file.name.replace(/\.[a-z0-9]+$/i, "")).slice(0, 40)); form.append("description", text.trim() || "the person in the reference image");
    return api("/admin/studio/avatars/upload", { method: "POST", body: form });
  });

  return (
    <Dialog label="New person" className="chs-new" onClose={onClose} unsaved={!busy && !!text.trim()} footer={close => <>
      <button type="button" className="btn" onClick={() => picker.current?.click()} disabled={busy !== ""}>{busy === "upload" ? <><Loader2 size={16} className="spin" /> Uploading</> : <><Upload size={16} /> Upload a photo</>}</button>
      <span className="grow" />
      <button type="button" className="btn" onClick={close}>Close</button>
      <button type="button" className="btn btn-primary" onClick={() => void make()} disabled={busy !== "" || text.trim().length < MIN}>{busy === "make" ? <><Loader2 size={16} className="spin" /> Making the person</> : <><Sparkles size={16} /> Create person</>}</button>
    </>}>
      <div className="field"><label className="field-label" htmlFor="np-name">Name</label><input id="np-name" className="input" value={name} maxLength={40} placeholder="e.g. Nora" onChange={e => setName(e.target.value)} /></div>
      <div className="field"><label className="field-label" htmlFor="np-text">What do they look like?</label>
        <textarea id="np-text" className="input" rows={3} maxLength={220} value={text} placeholder="e.g. a woman in her 50s with short grey hair" onChange={e => setText(e.target.value)} /></div>
      {suggestions.length > 0 && <div className="field"><span className="field-label">Or start from one of these</span><div className="ic-chips">{suggestions.map(x => <button key={x} type="button" className="chip" aria-pressed={text === x} onClick={() => setText(x)}>{x}</button>)}</div></div>}
      <p className="chs-note">Creating a person makes one paid picture. They are saved for the whole team and appear in Image Studio too. Only upload a photo of a real person who has agreed to it in writing.</p>
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      <span className="sr-only" role="status">{busy ? "Adding the person" : ""}</span>
      <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload a photo" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
    </Dialog>
  );
}
