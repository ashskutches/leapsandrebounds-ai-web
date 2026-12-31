"use client";
/** Everything the team made in both studios, by collection: find one, open it, or look at the starred and the deleted. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckSquare, GalleryThumbnails, Images, RefreshCw, Search, Star, Trash2 } from "lucide-react";
import { api, errorText } from "@/app/lib/api";
import { ago } from "../../studio/batches";
import { EARLIER, collectionHref, counted, studioHref, type CollectionCard, type CollectionPage, type MarkAction, type Media } from "../library";
import { collectionName } from "../names";
import { applied, useMedia, useSaid } from "../_hooks/useMedia";
import { Toast } from "./bits";
import Card from "./Card";
import CollectionDialogs, { patchCollection, purgeCollection, readCollection, removeCollection, restoreCollection, type Asking } from "./CollectionDialogs";
import MediaGrid from "./MediaGrid";

type Tab = "" | "thumbnails" | "favourites" | "deleted";
interface Filters { from: "" | "image" | "video"; tab: Tab; q: string; sort: "" | "oldest" }
const fromAddress = (thumbnails: boolean): Filters => {
  const p = new URLSearchParams(window.location.search), from = p.get("from"), tab = p.get("tab");
  return { from: from === "image" || from === "video" ? from : "", tab: tab === "favourites" || (tab === "thumbnails" && thumbnails && from !== "image") || tab === "deleted" ? tab : "", q: p.get("q") ?? "", sort: p.get("sort") === "oldest" ? "oldest" : "" };
};
const FROM = [["", "All"], ["image", "Image Studio"], ["video", "Video Studio"]] as const;
const TABS = [["", "Collections", Images], ["thumbnails", "Thumbnails", GalleryThumbnails], ["favourites", "Favourites", Star], ["deleted", "Recently deleted", Trash2]] as const;

export default function LibraryHome({ videos, thumbnails }: { /** Videos are kept on the server, so there can be some. */ videos: boolean; /** Video Studio makes thumbnails. */ thumbnails: boolean }) {
  const router = useRouter();
  const [f, setF] = useState<Filters>(() => fromAddress(thumbnails));
  const [list, setList] = useState<CollectionPage | null>(null);
  const [items, setItems] = useState<Media[]>([]);
  const [capped, setCapped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking & { c: CollectionCard } | null>(null);
  const [picking, setPicking] = useState(false);
  const { said, say } = useSaid();
  const asked = useRef(0);
  const { tab } = f, set = (p: Partial<Filters>) => { setF(x => ({ ...x, ...p })); setPicking(false); };

  const load = useCallback(async (f: Filters, cursor?: string) => {
    const n = ++asked.current, source = f.from || "all";
    const q = new URLSearchParams({ source, ...(f.q.trim() ? { search: f.q.trim() } : {}), ...(f.sort ? { sort: f.sort } : {}), ...(f.tab === "favourites" ? { favorite: "1" } : {}), ...(f.tab === "deleted" ? { deleted: "1" } : {}), ...(cursor ? { cursor } : {}) });
    try {
      if (f.tab === "thumbnails") {
        const p = await api<{ items: Media[]; next_cursor: string | null }>(`/admin/studio/library/thumbnails?${new URLSearchParams([...q].filter(([k]) => k !== "source"))}`, { cache: "no-store" });
        if (n !== asked.current) return;
        setItems(x => (cursor ? [...x, ...p.items.filter(i => !x.some(o => o.ref === i.ref))] : p.items)); setCapped(false);
        setList({ collections: [], earlier: null, next_cursor: p.next_cursor }); setError(null);
        return;
      }
      const [page, marked] = await Promise.all([
        api<CollectionPage>(`/admin/studio/library?${q}`, { cache: "no-store" }),
        f.tab && !cursor ? api<{ items: Media[]; more: boolean }>(`/admin/studio/library/items?what=${f.tab === "deleted" ? "deleted" : "favorite"}&source=${source}`, { cache: "no-store" }) : null,
      ]);
      // An answer to an older question is not shown over a newer one.
      if (n !== asked.current) return;
      setList(x => (cursor && x ? { ...page, earlier: x.earlier, collections: [...x.collections, ...page.collections.filter(c => !x.collections.some(o => o.id === c.id))] } : page));
      if (!cursor) { setItems(marked?.items ?? []); setCapped(!!marked?.more); }
      setError(null);
    } catch (err) { if (n === asked.current) setError(errorText(err, "The library could not be loaded.")); }
  }, []);
  const first = useRef(true), shown = useRef("");
  useEffect(() => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v.trim()));
    window.history.replaceState(null, "", `/library${p.size ? `?${p}` : ""}`);
    const typed = !first.current && shown.current !== f.q;
    first.current = false; shown.current = f.q;
    const t = setTimeout(() => { if (!typed) setList(null); void load(f); }, typed ? 300 : 0);
    return () => clearTimeout(t);
  }, [f, load]);

  const change = useCallback((refs: string[], action: MarkAction, name?: string) => {
    setItems(x => applied(x, refs, action, name, tab === "deleted" ? ["restore", "purge"] : tab === "thumbnails" ? ["delete"] : ["unfavorite", "delete"]));
    // Undo, or a star that could not be taken away: it belongs in this list again.
    if ((tab === "favourites" && (action === "restore" || action === "favorite")) || (tab === "deleted" && action === "delete")
      // Without its newest version, the one before it stands for a thumbnail.
      || (tab === "thumbnails" && (action === "delete" || action === "restore"))) void load(f);
  }, [tab, load, f]);
  const media = useMedia({ change, say });

  const act = async (c: CollectionCard, run: () => Promise<unknown>, fallback: string) => {
    setBusy(c.id);
    try { await run(); } catch (err) { say({ text: errorText(err, fallback), bad: true }); }
    setBusy(null);
  };
  const row = (id: string, p: Partial<CollectionCard> | null) => setList(l => l && { ...l, collections: p ? l.collections.map(c => (c.id === id ? { ...c, ...p } : c)) : l.collections.filter(c => c.id !== id) });
  const star = (c: CollectionCard) => act(c, async () => { await patchCollection(c, { favorite: !c.favorite }); row(c.id, tab === "favourites" && c.favorite ? null : { favorite: !c.favorite }); }, "That could not be saved.");
  const restore = (c: CollectionCard) => act(c, async () => { await restoreCollection(c); await load(f); say({ text: "Restored" }); }, "It could not be restored.");
  const words = f.q.trim().toLowerCase(), found = useMemo(() => (words && tab !== "thumbnails" ? items.filter(i => `${i.name ?? ""} ${i.collection_name ?? ""} ${i.prompt ?? ""}`.toLowerCase().includes(words)) : items), [items, words, tab]);
  const collections = list?.collections ?? [], nothing = !!list && !collections.length && !list.earlier && !found.length;

  return (
    <div className="bl lib">
      <header className="page-head"><div><h1>Library</h1><p>Everything your team has made in the studios.</p></div></header>
      <div className="bl-bar">
        {videos && <div className="seg" role="group" aria-label="Made in">{FROM.map(([id, label]) => <button key={id} type="button" aria-pressed={f.from === id} onClick={() => set({ from: id, ...(id === "image" && tab === "thumbnails" ? { tab: "" } : {}) })}>{label}</button>)}</div>}
        <label className="bl-search"><Search size={16} /><input className="input" type="search" value={f.q} maxLength={100} onChange={e => set({ q: e.target.value })} placeholder="Search the library" aria-label="Search the library" /></label>
        <select className="input lib-sort" aria-label="Order" value={f.sort} onChange={e => set({ sort: e.target.value as Filters["sort"] })}><option value="">Newest first</option><option value="oldest">Oldest first</option></select>
      </div>
      <div className="bl-tabs" role="group" aria-label="Show">{TABS.filter(([id]) => id !== "thumbnails" || (thumbnails && f.from !== "image")).map(([id, label, Icon]) => <button key={id} type="button" className="chip" aria-pressed={tab === id} onClick={() => set({ tab: id })}><Icon size={15} /> {label}</button>)}</div>

      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => void load(f)}><RefreshCw size={15} /> Try again</button></div>}
      {!list && !error && <ul className="lib-cards" aria-busy="true" aria-label="Loading the library">{Array.from({ length: 8 }, (_, i) => <li key={i} className="skeleton" style={{ aspectRatio: "1 / 1.1" }} />)}</ul>}

      {nothing && (words ? <div className="empty bl-empty"><strong>Nothing matches</strong><p>Try fewer words.</p><button type="button" className="btn" onClick={() => set({ q: "" })}>Clear the search</button></div>
        : tab === "thumbnails" ? <div className="empty bl-empty"><GalleryThumbnails size={26} /><strong>No thumbnails yet</strong><p>Make one in the last step of a finished video.</p><Link href="/videos" className="btn">Open Video Studio</Link></div>
        : tab === "favourites" ? <div className="empty bl-empty"><Star size={26} /><strong>No favourites yet</strong><p>Press the star on a picture or a collection to keep it here for the whole team.</p></div>
        : tab === "deleted" ? <div className="empty bl-empty"><Trash2 size={26} /><strong>Nothing was deleted</strong><p>What you delete waits here until you restore it or delete it forever.</p></div>
        : <div className="empty bl-empty"><Images size={26} /><strong>Nothing here yet</strong><p>Pictures and videos show up here as soon as they are made.</p><Link href={f.from === "video" ? "/videos/new" : "/studio/new"} className="btn btn-new">{f.from === "video" ? "New video" : "New batch"}</Link></div>)}

      {list && tab && found.length > 0 && <>
        <div className="lib-line"><h2>{tab === "thumbnails" ? "Thumbnails" : "Pictures and videos"} <small>{found.length}{tab === "thumbnails" && list.next_cursor ? " so far" : ""}</small></h2>{!picking && <button type="button" className="btn btn-sm" onClick={() => setPicking(true)}><CheckSquare size={15} /> Select</button>}</div>
        <MediaGrid key={tab} parts={[{ id: "marked", title: "", items: found }]} media={media} as={tab || "library"} where deleted={tab === "deleted"} picking={picking} onPicking={setPicking} />
        {capped && <p className="ic-note">Only the newest {items.length} are shown.</p>}
      </>}
      {list && tab && collections.length > 0 && <div className="lib-line"><h2>Collections</h2></div>}
      {list && (collections.length > 0 || list.earlier) && (
        <ul className="lib-cards" aria-label="Collections">
          {collections.map(c => (
            <Card key={c.id} href={collectionHref(c.source, c.id)} name={collectionName(c)} source={c.source} covers={c.covers} pictures={c.pictures} videos={c.videos} archived={!!c.archived_at} favorite={c.favorite} busy={busy === c.id}
              line={[c.created_by, ago(c.created_at)].filter(Boolean).join(", ")} {...(c.deleted_at ? { deleted: { at: c.deleted_at, by: c.deleted_by } } : {})}
              on={{
                star: () => void star(c), rename: () => setAsking({ what: "name", c }), remove: () => setAsking({ what: "delete", c }), purge: () => setAsking({ what: "purge", c }), restore: () => void restore(c),
                studio: () => router.push(studioHref(c.source, c.id)),
                save: () => void act(c, async () => { await media.save((await readCollection<{ items: Media[] }>(c.source, c.id)).items, collectionName(c)); }, "It could not be downloaded."),
              }} />
          ))}
          {list.earlier && !list.next_cursor && <Card href="/library/image/earlier" name={EARLIER} source="image" covers={list.earlier.covers} pictures={list.earlier.pictures} videos={0} line="not in any collection" />}
        </ul>
      )}
      {list?.next_cursor && <div className="bl-more"><button type="button" className="btn" disabled={busy !== null} onClick={() => { setBusy("more"); void load(f, list.next_cursor!).then(() => setBusy(null)); }}>{busy === "more" ? "Loading" : "Show more"}</button></div>}

      {asking && <CollectionDialogs asking={asking} inside={counted(asking.c.pictures, asking.c.videos)} busy={busy === asking.c.id} onClose={() => setAsking(null)}
        onRename={async name => { await patchCollection(asking.c, { name }); row(asking.c.id, { name }); }}
        onDelete={() => void act(asking.c, async () => { await removeCollection(asking.c); row(asking.c.id, null); say({ text: "Collection deleted", undo: () => void restore(asking.c) }); }, "It could not be deleted.").then(() => setAsking(null))}
        onPurge={() => void act(asking.c, async () => { await purgeCollection(asking.c); row(asking.c.id, null); say({ text: "Deleted forever" }); }, "It could not be deleted.").then(() => setAsking(null))} />}
      <Toast said={said} onClose={() => say(null)} />
    </div>
  );
}
