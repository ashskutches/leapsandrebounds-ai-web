"use client";
/** One batch in the list. */
import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, Copy, ImageIcon, Loader2, MoreHorizontal, PenLine, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { CONTENT_TYPES, INITIAL_STATE, defaultName } from "../../lib";
import { useDismiss } from "../../ScorePanel";
import { ago, imageWorking, isWorking, statusMeta, timeLeft, type BatchRow as Row } from "../../batches";
import StatusBadge from "./StatusBadge";

/** The name a row goes by: its own, or the one the workspace would choose. */
export const rowName = (b: Row) => b.name || defaultName({ ...INITIAL_STATE, mode: b.mode, idea: b.description, contentType: b.content_type ?? "" }, new Date(b.created_at));

export default function BatchRow({ b, onRename, onDuplicate, onArchive, onDelete, onRetry, busy }: {
  b: Row; onRename: (name: string) => void; onDuplicate: () => void; onArchive: () => void; onDelete: () => void; onRetry: () => void; busy: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const ref = useDismiss(menu, () => setMenu(false));
  const meta = statusMeta(b.status), title = rowName(b), href = `/studio/${b.id}`;
  const attention = meta.label === "Needs attention";
  const count = b.total ? `${b.ready} of ${b.total} ready${b.failed ? `, ${b.failed} failed` : ""}` : "";
  const act = (fn: () => void) => () => { setMenu(false); fn(); };
  const save = () => { if (name !== null && name.trim() !== b.name) onRename(name.trim()); setName(null); };

  return (
    <li className="bl-row" aria-busy={busy}>
      <div className="bl-pics">
        <Link href={href} className="bl-thumbs" tabIndex={-1} aria-hidden="true">
          {b.thumbnails.length === 0 && <span className="bl-thumb"><ImageIcon size={20} /></span>}
          {b.thumbnails.map(t => (
            <span key={t.id} className={`bl-thumb${imageWorking(t.status) ? " is-working" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {t.url ? <img src={t.url} alt="" loading="lazy" /> : <Loader2 size={16} className="spin" />}
            </span>
          ))}
        </Link>
        {/* A larger look at the pictures, on hover or keyboard focus of the row's pictures. */}
        {b.thumbnails.some(t => t.url) && (
          <div className="bl-peek" role="img" aria-label={`Preview of ${title}`}>
            {b.thumbnails.filter(t => t.url).slice(0, 3).map(t => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={t.id} src={t.url!} alt="" loading="lazy" />
            ))}
          </div>
        )}
      </div>
      <div className="bl-main">
        {name === null
          ? <h2><Link href={href}>{title}</Link></h2>
          : <input className="input" autoFocus value={name} maxLength={60} aria-label="Batch name" placeholder={title} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") setName(null); }} />}
        {b.description && b.description !== title && <p>{b.description}</p>}
        <p className="bl-tags"><span>{b.scenario.join(", ")}</span>{b.research_used && <span className="tag"><Sparkles size={12} /> Research used</span>}</p>
        <small suppressHydrationWarning>{[CONTENT_TYPES.find(c => c.id === b.content_type)?.label, b.color, b.created_by, ago(b.created_at)].filter(Boolean).join(", ")}</small>
      </div>
      <div className="bl-state">
        <StatusBadge status={b.status} />
        {count && <span>{count}</span>}
        {isWorking(b.status) && b.seconds_left !== null && <span>{timeLeft(b.seconds_left)}</span>}
      </div>
      <div className="bl-actions">
        {attention && !b.archived_at
          ? <button type="button" className="btn btn-sm" onClick={onRetry} disabled={busy}><RefreshCw size={15} /> Retry failed</button>
          : <Link href={href} className="btn btn-sm" aria-label={`${meta.action}: ${title}`}>{meta.action}</Link>}
        <div className="ic-pop" ref={ref}>
          <button type="button" className="icon-btn" aria-label={`More for ${title}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(v => !v)}><MoreHorizontal size={18} /></button>
          {menu && (
            <div className="bl-menu" role="menu">
              <button type="button" role="menuitem" autoFocus onClick={act(() => setName(b.name))}><PenLine size={15} /> Rename</button>
              <button type="button" role="menuitem" onClick={act(onDuplicate)}><Copy size={15} /> Duplicate</button>
              <button type="button" role="menuitem" onClick={act(onArchive)}>{b.archived_at ? <><ArchiveRestore size={15} /> Restore</> : <><Archive size={15} /> Archive</>}</button>
              <button type="button" role="menuitem" className="is-bad" onClick={act(onDelete)}><Trash2 size={15} /> Delete</button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
