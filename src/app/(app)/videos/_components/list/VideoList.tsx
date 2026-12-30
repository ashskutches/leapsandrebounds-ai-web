"use client";
/** Every video the team has started: find one, carry on with it, or start another. */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Clapperboard, Images, Plus, RefreshCw, Search, X } from "lucide-react";
import { Confirm } from "@/components/Dialog";
import { api, errorText, post } from "@/app/lib/api";
import { changeCard, deleteVideo, duplicateVideo, localVideo, moveLocalVideo, sendUnsent } from "../../_hooks/useVideoDraft";
import { describe, videoName, type VideoCard, type VideoPage } from "../../saved";
import VideoRow from "./VideoRow";

export default function VideoList({ library }: { /** Deleted videos can be put back. */ library: boolean }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [list, setList] = useState<VideoPage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<VideoCard | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  /** The one made in this browser before videos were saved. */
  const [here, setHere] = useState<string | null>(null);
  const asked = useRef(0);

  const load = useCallback(async (cursor?: string) => {
    const n = ++asked.current;
    const q = new URLSearchParams({ ...(search.trim() ? { search: search.trim() } : {}), ...(archived ? { archived: "1" } : {}), ...(cursor ? { cursor } : {}) });
    try {
      const out = await api<VideoPage>(`/admin/studio/videos?${q}`, { cache: "no-store" });
      // An answer to an older question is not shown over a newer one.
      if (n !== asked.current) return;
      setList(x => (cursor && x ? { ...out, videos: [...x.videos, ...out.videos.filter(v => !x.videos.some(o => o.id === v.id))] } : out)); setLoadError(null);
    } catch (err) { if (n === asked.current) setLoadError(errorText(err, "The videos could not be loaded.")); }
  }, [search, archived]);
  useEffect(() => { const t = setTimeout(() => void load(), search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);
  const first = useRef(load);
  useEffect(() => {
    const t = setTimeout(() => {
      const d = localVideo();
      setHere(d ? videoName({ name: "", title: describe(d).title }) : null);
      void sendUnsent().then(n => { if (n) void first.current(); });
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const say = (text: string, undo?: () => void) => { const t = { text, ...(undo ? { undo } : {}) }; setToast(t); setTimeout(() => setToast(x => (x === t ? null : x)), undo ? 7000 : 2600); };
  const act = async (id: string, run: () => Promise<unknown>, fallback: string) => {
    setBusy(id); setError(null);
    try { await run(); } catch (err) { setError(errorText(err, fallback)); }
    setBusy(null);
  };
  const archive = (v: VideoCard, to: boolean): Promise<void> => act(v.id, async () => {
    await changeCard(v.id, { archived: to }); await load();
    say(to ? "Video archived" : "Video restored", to ? () => { setToast(null); void archive(v, false); } : undefined);
  }, "That could not be changed");
  const move = () => act("here", async () => { const id = await moveLocalVideo(); setHere(null); router.push(`/videos/${id}`); }, "It could not be saved");

  return (
    <div className="bl vl">
      <header className="page-head">
        <div><h1>Video Studio</h1><p>Every video your team has started.</p></div>
        <div className="lib-ways">{library && <Link href="/library?from=video" className="btn"><Images size={16} /> Library</Link>}<Link href="/videos/new" className="btn btn-new"><Plus size={16} /> New video</Link></div>
      </header>
      {here && (
        <div className="notice notice-brand bl-import"><Clapperboard size={16} />
          <span><strong>A video is only in this browser:</strong> {here}. Save it so your team can see it and you can open it anywhere.</span>
          <button type="button" className="btn btn-sm" onClick={() => void move()} disabled={busy !== null}>{busy === "here" ? "Saving" : "Save it"}</button>
        </div>
      )}
      <div className="bl-bar">
        <label className="bl-search"><Search size={16} /><input className="input" type="search" value={search} maxLength={100} onChange={e => setSearch(e.target.value)} placeholder="Search videos" aria-label="Search videos" /></label>
        <div className="bl-view"><select className="input" aria-label="Show" value={archived ? "archived" : ""} onChange={e => { setList(null); setArchived(e.target.value === "archived"); }}><option value="">Current videos</option><option value="archived">Archived</option></select></div>
      </div>
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X size={16} /></button></div>}
      {loadError && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{loadError}</span><button type="button" className="btn btn-sm" onClick={() => void load()}><RefreshCw size={15} /> Try again</button></div>}

      {!list && !loadError && <ul className="bl-list" aria-busy="true" aria-label="Loading videos">{[0, 1, 2].map(i => <li key={i} className="skeleton" style={{ height: 116 }} />)}</ul>}
      {list && list.videos.length === 0 && (search.trim()
        ? <div className="empty bl-empty"><strong>No videos match</strong><p>Try fewer words.</p><button type="button" className="btn" onClick={() => setSearch("")}>Clear the search</button></div>
        : archived ? <div className="empty bl-empty"><strong>Nothing is archived</strong><p>Archive a video to clear it out of the way without losing it.</p></div>
        : <div className="empty bl-empty"><Clapperboard size={26} /><strong>No videos yet</strong><p>A video keeps its scenario, choices, script and previews together, saved as you go for the whole team.</p><Link href="/videos/new" className="btn btn-new"><Plus size={16} /> New video</Link></div>)}
      {list && list.videos.length > 0 && (
        <ul className="bl-list" aria-label="Videos">
          {list.videos.map(v => (
            <VideoRow key={v.id} v={v} busy={busy === v.id}
              onRename={name => void act(v.id, async () => { await changeCard(v.id, { name }); setList(x => x && { ...x, videos: x.videos.map(o => (o.id === v.id ? { ...o, name } : o)) }); }, "It could not be renamed")}
              onDuplicate={() => void act(v.id, async () => { await duplicateVideo(v.id); await load(); say("Video duplicated"); }, "It could not be duplicated")}
              onArchive={() => void archive(v, !v.archived_at)} onDelete={() => setRemoving(v)} />
          ))}
        </ul>
      )}
      {list?.next_cursor && <div className="bl-more"><button type="button" className="btn" onClick={() => void act("more", () => load(list.next_cursor!), "More could not be loaded")} disabled={busy !== null}>{busy === "more" ? "Loading" : "Show more"}</button></div>}

      {removing && <Confirm title="Delete this video?" action="Delete video" busy={busy === removing.id} onClose={() => setRemoving(null)}
        body={library ? `"${videoName(removing)}" leaves Video Studio and the library for everyone, with its pictures and clips. You can restore it from Recently deleted in the library.`
          : `"${videoName(removing)}" will be removed for everyone, with its script and choices. This cannot be undone. The pictures stay in the image library.`}
        onConfirm={() => void act(removing.id, async () => { await deleteVideo(removing.id); await load(); say("Video deleted", library ? () => { setToast(null); void act(removing.id, async () => { await post(`/admin/studio/library/video/${removing.id}/restore`, {}); await load(); }, "It could not be restored"); } : undefined); }, "It could not be deleted").then(() => setRemoving(null))} />}
      {toast && <div className="toast" role="status"><Check size={16} /> {toast.text}{toast.undo && <button type="button" className="link" onClick={toast.undo}>Undo</button>}</div>}
    </div>
  );
}
