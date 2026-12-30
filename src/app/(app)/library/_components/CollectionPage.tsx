"use client";
/** One collection: a batch, a video, or the earlier images no batch or video claims. */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckSquare, Download, ExternalLink, PenLine, RefreshCw, RotateCcw, Star, Trash2 } from "lucide-react";
import { ApiError, api, errorText, post } from "@/app/lib/api";
import { INITIAL_STATE } from "../../studio/lib";
import { ago, newId, toBrief } from "../../studio/batches";
import { EARLIER, STUDIO, counted, sections, studioHref, type Collection, type MarkAction, type Media, type Source } from "../library";
import { collectionName } from "../names";
import { applied, useMedia, useSaid } from "../_hooks/useMedia";
import { StudioTag, Toast } from "./bits";
import CollectionDialogs, { patchCollection, purgeCollection, readCollection, removeCollection, restoreCollection, type Asking } from "./CollectionDialogs";
import MediaGrid from "./MediaGrid";

/** The format an earlier image was made in, by its size. */
const FORMAT: Record<string, Partial<typeof INITIAL_STATE>> = {
  "1792x1024": { contentType: "blog_header", placement: "blog_header", layout: "text_left" }, "1024x1792": { contentType: "story", placement: "story_reel" },
};
const SHOW = [["", "All"], ["favourites", "Favourites"], ["picture", "Pictures"], ["video", "Videos"]] as const;

export default function CollectionPage({ source, id }: { source: Source; id: string }) {
  const router = useRouter(), earlier = id === "earlier";
  const [c, setC] = useState<Collection | null>(null);
  const [items, setItems] = useState<Media[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; gone: boolean } | null>(null);
  const [show, setShow] = useState<typeof SHOW[number][0]>("");
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [busy, setBusy] = useState(false);
  const { said, say } = useSaid();

  const load = useCallback(async (from?: string) => {
    try {
      if (earlier) {
        const out = await api<{ items: Media[]; next_cursor: string | null }>(`/admin/studio/library/earlier${from ? `?cursor=${from}` : ""}`, { cache: "no-store" });
        setItems(x => (from && x ? [...x, ...out.items.filter(i => !x.some(o => o.ref === i.ref))] : out.items)); setCursor(out.next_cursor);
      } else { const out = await readCollection<{ collection: Collection; items: Media[] }>(source, id); setC(out.collection); setItems(out.items); }
      setError(null);
    } catch (err) { setError({ text: errorText(err, "This collection could not be loaded."), gone: err instanceof ApiError && err.status === 404 }); }
  }, [earlier, source, id]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const change = useCallback((refs: string[], action: MarkAction, name?: string) => {
    if (action === "restore") void load(); else setItems(x => x && applied(x, refs, action, name, ["delete"]));
  }, [load]);
  const media = useMedia({ change, say });
  const act = async (run: () => Promise<unknown>, fallback: string) => {
    setBusy(true);
    try { await run(); } catch (err) { say({ text: errorText(err, fallback), bad: true }); }
    setBusy(false);
  };
  const start = (m: Media) => void act(async () => {
    const batch = newId();
    await post("/admin/studio/batches", { id: batch, brief: toBrief({ ...INITIAL_STATE, ...FORMAT[m.size ?? ""], scene: m.prompt ?? "", sceneEdited: true }, false) });
    router.push(`/studio/${batch}`);
  }, "A batch could not be started from that picture.");

  if (error?.gone) return <div className="bw-gone"><strong>This collection is not here any more</strong><p>It may have been deleted forever.</p><Link href="/library" className="btn">Back to the library</Link></div>;
  const name = earlier ? EARLIER : c ? collectionName(c) : "", all = items ?? [], pictures = all.filter(i => i.kind === "picture").length, clips = all.length - pictures;
  const seen = all.filter(i => (show === "favourites" ? i.favorite : show ? i.kind === show : true)), parts = sections(source, seen), gone = !!c?.deleted_at;
  const ways = SHOW.filter(([w]) => clips > 0 || (w !== "picture" && w !== "video"));

  return (
    <div className="bl lib">
      <Link href="/library" className="link bw-back"><ArrowLeft size={15} /> Library</Link>
      <header className="page-head lib-head">
        {!items || (!earlier && !c) ? <div className="skeleton" style={{ height: 62, width: 320 }} /> : (
          <div>
            <h1>{name}{c && !gone && <>
              <button type="button" className="icon-btn" aria-label="Rename the collection" data-tip="Rename" onClick={() => setAsking({ what: "name", c })}><PenLine size={17} /></button>
              <button type="button" className={`icon-btn${c.favorite ? " is-star" : ""}`} aria-label="Favourite: the collection" aria-pressed={c.favorite} data-tip={c.favorite ? "Remove from favourites" : "Add to favourites"} disabled={busy}
                onClick={() => void act(async () => { await patchCollection(c, { favorite: !c.favorite }); setC({ ...c, favorite: !c.favorite }); }, "That could not be saved.")}><Star size={18} /></button>
            </>}</h1>
            <p className="lib-tags"><StudioTag source={source} /><span suppressHydrationWarning>{[counted(pictures, clips) + (cursor ? " so far" : ""), c?.created_by, c && ago(c.created_at), c?.archived_at && "archived"].filter(Boolean).join(", ")}</span></p>
            {earlier && <p>Pictures that no batch and no video claims, such as those made before batches existed.</p>}
          </div>
        )}
        {c && !gone && <div className="lib-ways">
          <Link href={studioHref(source, id)} className="btn"><ExternalLink size={16} /> Open in {STUDIO[source]}</Link>
          <button type="button" className="btn" disabled={media.busy || !all.length} onClick={() => void media.save(all, name)}><Download size={16} /> Download all</button>
          <button type="button" className="btn lib-del" onClick={() => setAsking({ what: "delete", c })}><Trash2 size={16} /> Delete</button>
        </div>}
      </header>
      {c && gone && <div className="notice lib-gone"><Trash2 size={16} /><span>This collection is in Recently deleted.</span>
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void act(async () => { await restoreCollection(c); await load(); say({ text: "Restored" }); }, "It could not be restored.")}><RotateCcw size={15} /> Restore</button>
        <button type="button" className="btn btn-sm lib-del" disabled={busy} onClick={() => setAsking({ what: "purge", c })}>Delete forever</button></div>}
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error.text}</span><button type="button" className="btn btn-sm" onClick={() => void load()}><RefreshCw size={15} /> Try again</button></div>}

      {all.length > 0 && !gone && <div className="lib-line">
        <div className="bl-tabs" role="group" aria-label="Show">{ways.map(([w, label]) => <button key={w} type="button" className="chip" aria-pressed={show === w} onClick={() => setShow(w)}>{label}</button>)}</div>
        {!picking && seen.length > 0 && <button type="button" className="btn btn-sm" onClick={() => setPicking(true)}><CheckSquare size={15} /> Select</button>}
      </div>}
      {!items && !error && <ul className="lib-grid" aria-busy="true" aria-label="Loading the pictures">{Array.from({ length: 8 }, (_, i) => <li key={i} className="skeleton" style={{ aspectRatio: "1" }} />)}</ul>}
      {items && !seen.length && <div className="empty bl-empty"><strong>{show === "favourites" ? "No favourites in this collection" : "No pictures here"}</strong><p>{show === "favourites" ? "Press the star on a picture to keep it here." : "Deleted pictures wait in Recently deleted."}</p></div>}
      {gone ? <ul className="lib-grid lib-still">{all.map(m => <li key={m.ref} className="lib-tile"><div className="lib-pic"><span className="lib-open">{(m.thumb_url ?? (m.kind === "picture" ? m.url : null)) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={m.thumb_url ?? m.url ?? ""} alt="" loading="lazy" />)}</span></div></li>)}</ul>
        : <MediaGrid parts={earlier ? parts.map(p => ({ ...p, title: "" })) : parts} media={media} as={name} picking={picking} onPicking={setPicking} {...(earlier ? { onStart: start } : {})} />}
      {cursor && <div className="bl-more"><button type="button" className="btn" disabled={busy} onClick={() => void act(() => load(cursor), "More could not be loaded.")}>{busy ? "Loading" : "Show more"}</button></div>}

      {asking && c && <CollectionDialogs asking={asking} inside={counted(pictures, clips)} busy={busy} onClose={() => setAsking(null)}
        onRename={async n => { await patchCollection(c, { name: n }); setC({ ...c, name: n }); }}
        onDelete={() => void act(async () => { await removeCollection(c); await load(); say({ text: "Collection deleted", undo: () => void act(async () => { await restoreCollection(c); await load(); }, "It could not be restored.") }); }, "It could not be deleted.").then(() => setAsking(null))}
        onPurge={() => void act(async () => { await purgeCollection(c); router.push("/library?tab=deleted"); }, "It could not be deleted.").then(() => setAsking(null))} />}
      <Toast said={said} onClose={() => say(null)} />
    </div>
  );
}
