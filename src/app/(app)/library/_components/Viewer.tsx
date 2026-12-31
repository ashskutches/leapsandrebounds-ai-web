"use client";
/** One picture or video, full screen, with the ones around it a key away. */
import { useEffect, useEffectEvent, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Copy, Download, ExternalLink, PenLine, RotateCcw, Sparkles, Star, Trash2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import { ago } from "../../studio/batches";
import { mediaName, studioHref, type Media } from "../library";
import type { MediaActions } from "../_hooks/useMedia";

export default function Viewer({ items, at, onAt, onClose, media, as, deleted, onRename, onPurge, onStart }: {
  items: Media[]; at: string; onAt: (ref: string) => void; onClose: () => void; media: MediaActions; as: string; deleted: boolean;
  onRename: (m: Media) => void; onPurge: (m: Media) => void; onStart?: (m: Media) => void;
}) {
  const i = Math.max(0, items.findIndex(x => x.ref === at)), m = items[i]!, name = mediaName(m);
  const [copied, setCopied] = useState<string | null>(null);
  const from = useRef<number | null>(null);
  const go = (by: number) => { const next = items[i + by]; if (next) onAt(next.ref); };
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    // Not while a name is typed above this, and not when a video is being moved through.
    if (e.target instanceof Element && e.target.closest("input, textarea, video, .modal")) return;
    if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1);
  });
  useEffect(() => { const f = (e: KeyboardEvent) => onKey(e); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);
  /** When this one leaves the list, the one beside it takes its place. */
  const leave = (run: () => Promise<unknown>) => { const next = items[i + 1] ?? items[i - 1]; void run().then(() => { if (next) onAt(next.ref); }); };

  return (
    <Dialog variant="lightbox" label={name} onClose={onClose}>
      <div className="lib-view">
        <div className="lib-stage" onPointerDown={e => { from.current = e.pointerType === "touch" ? e.clientX : null; }}
          onPointerUp={e => { const d = from.current === null ? 0 : e.clientX - from.current; from.current = null; if (Math.abs(d) > 60) go(d < 0 ? 1 : -1); }}>
          {m.kind === "video" ? <video key={m.ref} src={m.url ?? undefined} poster={m.thumb_url ?? undefined} controls playsInline />
            // eslint-disable-next-line @next/next/no-img-element
            : <img key={m.ref} src={m.url ?? ""} alt={name} draggable={false} />}
          {i > 0 && <button type="button" className="icon-btn lib-prev" onClick={() => go(-1)} aria-label="Previous"><ChevronLeft size={24} /></button>}
          {i < items.length - 1 && <button type="button" className="icon-btn lib-next" onClick={() => go(1)} aria-label="Next"><ChevronRight size={24} /></button>}
        </div>
        <aside className="lib-side" aria-label="About it">
          <div><h2>{name}</h2><p suppressHydrationWarning>{[m.made_by, ago(m.made_at)].filter(Boolean).join(", ")}</p><p>{i + 1} of {items.length}</p></div>
          <div className="lib-do">
            {deleted ? <button type="button" className="btn" disabled={media.busy} onClick={() => leave(() => media.restore([m.ref]))}><RotateCcw size={16} /> Restore</button> : <>
              <button type="button" className="btn" aria-pressed={m.favorite} onClick={() => void media.star([m], !m.favorite)}><Star size={16} className={m.favorite ? "is-on" : undefined} /> {m.favorite ? "Favourite" : "Add to favourites"}</button>
              <button type="button" className="btn" onClick={() => onRename(m)}><PenLine size={16} /> Rename</button>
              <button type="button" className="btn" disabled={media.busy} onClick={() => void media.save([m], as)}><Download size={16} /> Download</button>
              {m.collection && <Link className="btn" href={studioHref(m.source, m.collection, m.section)}><ExternalLink size={16} /> Open in {m.source === "image" ? "Image" : "Video"} Studio</Link>}
              {onStart && <button type="button" className="btn" onClick={() => onStart(m)}><Sparkles size={16} /> Start a batch from this</button>}
            </>}
            {deleted ? <button type="button" className="btn lib-del" onClick={() => onPurge(m)}><Trash2 size={16} /> Delete forever</button>
              : m.in_use ? <p className="lib-used">The video uses this now, so it cannot be deleted on its own.</p>
              : <button type="button" className="btn lib-del" disabled={media.busy} onClick={() => leave(() => media.remove([m]))}><Trash2 size={16} /> Delete</button>}
          </div>
          {m.score !== null && <p className="lib-check"><strong>Product check</strong> {m.score} of 100{m.passed === false ? ", did not pass" : m.passed ? ", passed" : ""}</p>}
          {m.prompt && <div className="lib-prompt"><div><strong>{m.kind === "video" ? "What was asked for" : m.section === "thumbnail" ? "Improvement" : "Prompt"}</strong><button type="button" className="link" onClick={() => void navigator.clipboard.writeText(m.prompt!).then(() => setCopied(m.ref), () => undefined)}>{copied === m.ref ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}</button></div><p>{m.prompt}</p></div>}
        </aside>
      </div>
    </Dialog>
  );
}
