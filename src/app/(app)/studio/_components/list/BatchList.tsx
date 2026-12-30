"use client";
/** Every batch the team has made: find one, carry on with it, or start another. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, ImagePlus, Images, Plus, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import Dialog, { Confirm } from "@/components/Dialog";
import { CONTENT_TYPES, del, errorText, patch, post } from "../../lib";
import type { Batch, BatchRow as Row } from "../../batches";
import { announceWork } from "../../_hooks/useBatch";
import { useBatchList } from "../../_hooks/useBatchList";
import BatchRow, { rowName } from "./BatchRow";
import EarlierImages from "./EarlierImages";
import ImportDrafts from "./ImportDrafts";

const TABS = [["", "All", "all"], ["draft", "Drafts", "draft"], ["in_progress", "In progress", "in_progress"], ["completed", "Completed", "completed"], ["attention", "Needs attention", "attention"]] as const;

export default function BatchList({ library }: { /** Deleted batches can be put back, and earlier images are in the library. */ library: boolean }) {
  const router = useRouter();
  const l = useBatchList();
  const moved = library && l.filters.view === "earlier";
  useEffect(() => { if (moved) router.replace("/library/image/earlier"); }, [moved, router]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);
  const [sheet, setSheet] = useState(false);
  const say = (text: string, undo?: () => void) => { const t = { text, undo }; setToast(t); setTimeout(() => setToast(x => (x === t ? null : x)), undo ? 7000 : 2600); };
  const act = async (b: Row, run: () => Promise<unknown>, fallback: string) => {
    setBusy(b.id); setError(null);
    try { await run(); } catch (err) { setError(errorText(err, fallback)); }
    setBusy(null);
  };
  const { filters: f, list } = l;
  const archivedView = f.view === "archived", earlier = f.view === "earlier";

  const archive = (b: Row, archived: boolean) => act(b, async () => {
    await patch(`/admin/studio/batches/${b.id}`, { archived });
    await l.reload();
    say(archived ? "Batch archived" : "Batch restored", archived ? () => { setToast(null); void archive(b, false); } : undefined);
  }, "That could not be changed");

  const filters = (
    <>
      <select className="input" aria-label="Format" value={f.format} onChange={e => l.set({ format: e.target.value })}><option value="">Any format</option>{CONTENT_TYPES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
      <select className="input" aria-label="Made by" value={f.by} onChange={e => l.set({ by: e.target.value })}><option value="">Made by anyone</option>{l.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <select className="input" aria-label="Order" value={f.sort} onChange={e => l.set({ sort: e.target.value })}><option value="">Newest first</option><option value="oldest">Oldest first</option></select>
    </>
  );
  const view = (
    <select className="input" aria-label="Show" value={f.view} onChange={e => l.set({ view: e.target.value, status: "" })}><option value="">Current batches</option><option value="archived">Archived</option>{!library && <option value="earlier">Earlier images</option>}</select>
  );

  return (
    <div className="bl">
      <header className="page-head">
        <div><h1>Image Studio</h1><p>Every batch your team has made.</p></div>
        <div className="lib-ways">{library && <Link href="/library?from=image" className="btn"><Images size={16} /> Library</Link>}<Link href="/studio/new" className="btn btn-new"><Plus size={16} /> New batch</Link></div>
      </header>
      <ImportDrafts onDone={n => { say(`${n} draft${n === 1 ? "" : "s"} imported`); void l.reload(); }} />

      <div className="bl-bar">
        {!earlier && <label className="bl-search"><Search size={16} /><input className="input" type="search" value={f.search} maxLength={100} onChange={e => l.set({ search: e.target.value })} placeholder="Search batches" aria-label="Search batches" /></label>}
        {!earlier && <div className="bl-selects">{filters}</div>}
        <div className="bl-view">{view}</div>
        {!earlier && <button type="button" className="btn bl-filter" onClick={() => setSheet(true)}><SlidersHorizontal size={16} /> Filters</button>}
      </div>

      {earlier ? <EarlierImages /> : <>
        <div className="bl-tabs" role="group" aria-label="Status">
          {TABS.map(([id, label, key]) => (
            <button key={id} type="button" className="chip" aria-pressed={f.status === id} onClick={() => l.set({ status: id })}>{label}{list && <b>{list.counts[key]}</b>}</button>
          ))}
        </div>
        {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X size={16} /></button></div>}
        {l.error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{l.error}</span><button type="button" className="btn btn-sm" onClick={() => void l.reload()}><RefreshCw size={15} /> Try again</button></div>}

        {!list && !l.error && <ul className="bl-list" aria-busy="true" aria-label="Loading batches">{[0, 1, 2, 3].map(i => <li key={i} className="skeleton" style={{ height: 116 }} />)}</ul>}
        {list && list.batches.length === 0 && (l.filtered
          ? <div className="empty bl-empty"><strong>No batches match</strong><p>Try fewer words, or clear the filters.</p><button type="button" className="btn" onClick={l.clear}>Clear filters</button></div>
          : archivedView ? <div className="empty bl-empty"><strong>Nothing is archived</strong><p>Archive a batch to clear it out of the way without losing it.</p></div>
          : <div className="empty bl-empty"><ImagePlus size={26} /><strong>No batches found</strong><p>A batch keeps everything you try for one post together: the idea, the pictures and the words. It is saved for the whole team.</p><Link href="/studio/new" className="btn btn-new"><Plus size={16} /> New batch</Link></div>)}
        {list && list.batches.length > 0 && (
          <ul className="bl-list" aria-busy={l.loading}>
            {list.batches.map(b => (
              <BatchRow key={b.id} b={b} busy={busy === b.id}
                onRename={name => void act(b, async () => { await patch(`/admin/studio/batches/${b.id}`, { name }); l.setRow(b.id, { name }); }, "It could not be renamed")}
                onDuplicate={() => void act(b, async () => { const out = await post<{ batch: Batch }>(`/admin/studio/batches/${b.id}/duplicate`, {}); router.push(`/studio/${out.batch.id}`); }, "It could not be duplicated")}
                onArchive={() => void archive(b, !b.archived_at)} onDelete={() => setRemoving(b)}
                onRetry={() => void act(b, async () => { await post(`/admin/studio/batches/${b.id}/retry`, {}); announceWork(); await l.reload(); }, "Those images could not be started again")} />
            ))}
          </ul>
        )}
        {list?.next_cursor && <div className="bl-more"><button type="button" className="btn" onClick={() => void l.more()} disabled={l.loadingMore}>{l.loadingMore ? "Loading" : "Show more"}</button></div>}
      </>}

      {removing && <Confirm title="Delete this batch?" action="Delete batch" busy={busy === removing.id} onClose={() => setRemoving(null)}
        body={library ? `"${rowName(removing)}" leaves Image Studio and the library for everyone, with its pictures. You can restore it from Recently deleted in the library.`
          : `"${rowName(removing)}" will be removed for everyone, with its settings and words. This cannot be undone. The pictures stay in the image library.`}
        onConfirm={() => void act(removing, async () => { await del(`/admin/studio/batches/${removing.id}`); await l.reload(); say("Batch deleted", library ? () => { setToast(null); void act(removing, async () => { await post(`/admin/studio/library/image/${removing.id}/restore`, {}); await l.reload(); }, "It could not be restored"); } : undefined); }, "It could not be deleted").then(() => setRemoving(null))} />}
      {sheet && <Dialog label="Filters" className="bl-sheet" onClose={() => setSheet(false)} footer={<><button type="button" className="btn" onClick={l.clear}>Clear filters</button><span className="grow" /><button type="button" className="btn btn-primary" onClick={() => setSheet(false)}>Show {list?.counts.all ?? ""} batches</button></>}><div className="bl-sheet-body">{filters}{view}</div></Dialog>}
      {toast && <div className="toast" role="status"><Check size={16} /> {toast.text}{toast.undo && <button type="button" className="link" onClick={toast.undo}>Undo</button>}</div>}
    </div>
  );
}
