"use client";
/** Studio pictures from before batches existed. They are not grouped: nothing recorded which belonged together. */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { INITIAL_STATE, api, errorText, post } from "../../lib";
import { ago, newId, toBrief } from "../../batches";
import { PhotoViewer } from "../workspace/stage";

interface Earlier { id: string; url: string; prompt: string; created_at: string; size: string | null }
const FORMAT: Record<string, Partial<typeof INITIAL_STATE>> = {
  "1792x1024": { contentType: "blog_header", placement: "blog_header", layout: "text_left" }, "1024x1792": { contentType: "story", placement: "story_reel" },
};

export default function EarlierImages() {
  const router = useRouter();
  const [images, setImages] = useState<Earlier[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Earlier | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (from: string | null) => {
    setBusy("more");
    try {
      const out = await api<{ images: Earlier[]; next_cursor: string | null }>(`/admin/studio/earlier-images${from ? `?cursor=${from}` : ""}`);
      setImages(prev => [...(from ? prev ?? [] : []), ...out.images]); setCursor(out.next_cursor); setError(null);
    } catch (err) { setError(errorText(err, "Earlier images could not be loaded.")); }
    setBusy(null);
  }, []);
  useEffect(() => { const t = setTimeout(() => void load(null), 0); return () => clearTimeout(t); }, [load]);

  const start = async (e: Earlier) => {
    setBusy(e.id);
    const id = newId();
    try {
      await post("/admin/studio/batches", { id, brief: toBrief({ ...INITIAL_STATE, ...FORMAT[e.size ?? ""], scene: e.prompt, sceneEdited: true }, false) });
      router.push(`/studio/${id}`);
    } catch (err) { setError(errorText(err, "A batch could not be started from that picture.")); setBusy(null); }
  };

  return (
    <section aria-label="Earlier images">
      <p className="ic-note bl-lead">Pictures made before batches existed. You can look at them, or start a new batch from the prompt one was made with.</p>
      {error && <div className="notice notice-bad" role="alert"><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => void load(images ? cursor : null)}><RefreshCw size={15} /> Try again</button></div>}
      {!images && !error && <div className="bl-grid" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton" style={{ aspectRatio: "1" }} />)}</div>}
      {images?.length === 0 && <div className="empty">No earlier images.</div>}
      {images && images.length > 0 && (
        <ul className="bl-grid">
          {images.map(e => (
            <li key={e.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <button type="button" className="bl-shot" onClick={() => setOpen(e)} aria-label={`View full size, made ${ago(e.created_at)}`}><img src={e.url} alt="" loading="lazy" /></button>
              <small suppressHydrationWarning title={e.prompt}>{ago(e.created_at)}</small>
              <button type="button" className="btn btn-sm" onClick={() => void start(e)} disabled={busy !== null}>{busy === e.id ? "Starting" : "Start a batch from this"}</button>
            </li>
          ))}
        </ul>
      )}
      {cursor && <div className="bl-more"><button type="button" className="btn" onClick={() => void load(cursor)} disabled={busy !== null}>{busy === "more" ? "Loading" : "Show more"}</button></div>}
      {open && <PhotoViewer url={open.url} alt="Earlier studio picture" onClose={() => setOpen(null)} />}
    </section>
  );
}
