"use client";
/** One video in the list. The title's link covers the whole card, and the menu sits above it, as in Image Studio. */
import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, Check, Clapperboard, Copy, MoreVertical, PenLine, Trash2 } from "lucide-react";
import { useDismiss } from "../../../studio/ScorePanel";
import { Photo } from "../../../studio/_components/workspace/bits";
import { ago } from "../../../studio/batches";
import { standing, videoName, type VideoCard } from "../../saved";
import { useSteps } from "../../_hooks/useSteps";

export default function VideoRow({ v, busy, onRename, onDuplicate, onArchive, onDelete }: {
  v: VideoCard; busy: boolean; onRename: (name: string) => void; onDuplicate: () => void; onArchive: () => void; onDelete: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const ref = useDismiss(menu, () => setMenu(false));
  const steps = useSteps(), at = standing(v), step = steps[at.step - 1] ?? steps[0]!, title = videoName(v), href = `/videos/${v.id}?step=${step.id}`;
  const act = (fn: () => void) => () => { setMenu(false); fn(); };
  const save = () => { if (name !== null && name.trim() !== v.name) onRename(name.trim()); setName(null); };
  return (
    <li className="bl-row" aria-busy={busy} aria-label={title}>
      <Link href={href} className="bl-thumbs" tabIndex={-1} aria-hidden="true"><span className="bl-thumb">{v.cover_url ? <Photo src={v.cover_url} alt="" width={180} /> : <Clapperboard size={20} />}</span></Link>
      <div className="bl-main">
        {name === null ? <h2><Link href={href}>{title}</Link></h2>
          : <input className="input" autoFocus value={name} maxLength={60} aria-label="Video name" placeholder={title} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") setName(null); }} />}
        {v.name && v.title && <p>{v.title}</p>}
        <small suppressHydrationWarning>{[v.created_by, `changed ${ago(v.updated_at)}`].filter(Boolean).join(", ")}</small>
      </div>
      <div className="bl-state"><span className={`badge${at.ready ? " badge-ok" : ""}`}>{at.ready ? <><Check size={13} /> {at.words}</> : `Step ${at.step} of ${steps.length}`}</span>{!at.ready && <span>{at.words}</span>}</div>
      <div className="bl-actions">
        <div className="ic-pop" ref={ref}>
          <button type="button" className="icon-btn" aria-label={`More for ${title}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(x => !x)}><MoreVertical size={18} /></button>
          {menu && (
            <div className="bl-menu" role="menu">
              <button type="button" role="menuitem" autoFocus onClick={act(() => setName(v.name))}><PenLine size={15} /> Rename</button>
              <button type="button" role="menuitem" onClick={act(onDuplicate)}><Copy size={15} /> Duplicate</button>
              <button type="button" role="menuitem" onClick={act(onArchive)}>{v.archived_at ? <><ArchiveRestore size={15} /> Restore</> : <><Archive size={15} /> Archive</>}</button>
              <button type="button" role="menuitem" className="is-bad" onClick={act(onDelete)}><Trash2 size={15} /> Delete</button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
