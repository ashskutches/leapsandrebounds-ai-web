"use client";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Upload } from "lucide-react";
import Dialog from "@/components/Dialog";
import { api, errorText } from "@/app/lib/api";
import type { BatchList } from "../../../studio/batches";
import { shrink } from "../../../studio/_hooks/useResearch";
import type { StartPicture } from "../../draft";

interface Shot { id: string; url: string }
type Earlier = { images: Shot[]; next_cursor: string | null };
const earlier = (cursor: string | null) => api<Earlier>(`/admin/studio/earlier-images${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);

/** The team's newest pictures. With batches off, only the last few in the library can be listed. */
async function newest(batches: boolean): Promise<Earlier> {
  if (!batches) {
    const { recent } = await api<{ recent: { id: string; image_url: string }[] }>("/admin/studio/summary");
    return { images: recent.map(r => ({ id: r.id, url: r.image_url })), next_cursor: null };
  }
  const [list, old] = await Promise.all([api<BatchList>("/admin/studio/batches?sort=newest"), earlier(null)]);
  const made = list.batches.flatMap(b => b.thumbnails.flatMap(t => (t.url ? [{ id: t.id, url: t.url }] : [])));
  return { images: [...made, ...old.images], next_cursor: old.next_cursor };
}

/** The picture's style in words, and a small copy to show beside them. The picture itself is not kept on the server. */
async function read(file: Blob): Promise<StartPicture> {
  let big: string, thumb: string;
  try { [big, thumb] = await Promise.all([shrink(file, 1024), shrink(file, 320)]); }
  catch { throw new Error("That file could not be opened as a picture. Use a JPEG, PNG or WebP."); }
  const form = new FormData();
  form.append("file", await (await fetch(big)).blob(), "picture.jpg");
  const { note } = await api<{ note: string }>("/admin/studio/inspiration", { method: "POST", body: form });
  if (!note?.trim()) throw new Error("Nothing could be read from that picture. Try another one.");
  return { thumb, note: note.trim().slice(0, 400) };
}

export default function PictureDialog({ batches, onUse, onClose }: { batches: boolean | undefined; onUse: (p: StartPicture) => void; onClose: () => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [shots, setShots] = useState<Shot[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  // Closing while a picture is being read must not choose it afterwards.
  const closed = useRef(false);
  useEffect(() => { closed.current = false; return () => { closed.current = true; }; }, []);

  useEffect(() => {
    if (batches === undefined) return;
    let dead = false;
    newest(batches).then(out => { if (!dead) { setShots(out.images); setCursor(out.next_cursor); } }, err => { if (!dead) setListError(errorText(err, "Your pictures could not be loaded.")); });
    return () => { dead = true; };
  }, [batches]);

  const more = async () => {
    setBusy("more"); setListError(null);
    try { const out = await earlier(cursor); setShots(x => [...(x ?? []), ...out.images]); setCursor(out.next_cursor); }
    catch (err) { setListError(errorText(err, "More pictures could not be loaded.")); }
    setBusy("");
  };
  const use = async (id: string, get: () => Promise<Blob>) => {
    setBusy(id); setError(null);
    try { const p = await read(await get()); if (!closed.current) onUse(p); }
    catch (err) { setError(errorText(err, "That picture could not be read.")); setBusy(""); }
  };
  // Fetched again rather than from the page's own copy, which the browser does not let a script read.
  const download = async (url: string) => {
    const res = await fetch(url, { cache: "reload" }).catch(() => null);
    if (!res?.ok) throw new Error("That picture could not be opened. Download it from Image Studio and upload it here.");
    return res.blob();
  };

  return (
    <Dialog label="Start from a picture" className="scn-pick" onClose={onClose}>
      <p className="scn-pick-lead">The video takes the place, light and mood of the picture. The rebounder always comes from your real product photos.</p>
      <button type="button" className="btn btn-primary" onClick={() => picker.current?.click()} disabled={busy !== ""}>
        {busy === "upload" ? <><Loader2 size={16} className="spin" /> Reading the picture</> : <><Upload size={16} /> Upload a picture</>}
      </button>
      <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload a picture" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void use("upload", async () => f); }} />
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      <span className="sr-only" role="status">{busy && busy !== "more" ? "Reading the picture" : ""}</span>
      <h4>From Image Studio</h4>
      {listError && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{listError}</span></div>}
      {!shots && !listError && <div className="bl-grid" aria-busy="true">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton" style={{ aspectRatio: "1" }} />)}</div>}
      {shots?.length === 0 && <div className="empty">No pictures yet. Ones made in Image Studio appear here.</div>}
      {shots && shots.length > 0 && (
        <ul className="bl-grid">
          {shots.map((s, i) => (
            <li key={s.id}>
              <button type="button" className="bl-shot scn-shot" aria-label={`Use picture ${i + 1}`} disabled={busy !== ""} onClick={() => void use(s.id, () => download(s.url))}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.url} alt="" loading="lazy" />
                {busy === s.id && <span><Loader2 size={22} className="spin" /></span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {cursor && <div className="bl-more"><button type="button" className="btn" onClick={() => void more()} disabled={busy !== ""}>{busy === "more" ? "Loading" : "Show more"}</button></div>}
    </Dialog>
  );
}
