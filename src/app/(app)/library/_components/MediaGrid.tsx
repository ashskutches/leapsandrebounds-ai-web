"use client";
/** Pictures and videos as tiles, with everything that can be done to one or to several, and the full-screen view. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckSquare, Clapperboard, Download, ExternalLink, FolderOpen, PenLine, Play, RotateCcw, Sparkles, Star, Trash2, X } from "lucide-react";
import { Confirm } from "@/components/Dialog";
import { Photo } from "../../studio/_components/workspace/bits";
import { ago } from "../../studio/batches";
import { collectionHref, mediaName, studioHref, type Media, type Section } from "../library";
import type { MediaActions } from "../_hooks/useMedia";
import { Menu, NameDialog, StudioTag, type MenuItem } from "./bits";
import Viewer from "./Viewer";

export default function MediaGrid({ parts, media, as, deleted = false, where = false, picking, onPicking, onStart }: {
  parts: Section[]; media: MediaActions;
  /** The name of a download of several. */ as: string;
  /** In Recently deleted: put back, or delete forever. */ deleted?: boolean;
  /** Say which collection each one is in. */ where?: boolean;
  picking: boolean; onPicking: (on: boolean) => void;
  /** For earlier images: start a batch from one. */ onStart?: (m: Media) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [naming, setNaming] = useState<Media | null>(null);
  const [purging, setPurging] = useState<Media[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const all = parts.flatMap(p => p.items), chosen = picking ? all.filter(i => picked.has(i.ref)) : [];
  const done = () => { onPicking(false); setPicked(new Set()); };
  const toggle = (ref: string) => setPicked(p => { const n = new Set(p); if (!n.delete(ref)) n.add(ref); return n; });

  const menuOf = (m: Media): MenuItem[] => [
    ...(deleted ? [{ label: "Restore", icon: <RotateCcw size={15} />, onPick: () => void media.restore([m.ref]) }] : [
      { label: "Rename", icon: <PenLine size={15} />, onPick: () => setNaming(m) },
      { label: "Download", icon: <Download size={15} />, onPick: () => void media.save([m], as) },
      ...(onStart ? [{ label: "Start a batch from this", icon: <Sparkles size={15} />, onPick: () => onStart(m) }] : []),
      ...(where ? [{ label: "Show its collection", icon: <FolderOpen size={15} />, onPick: () => router.push(collectionHref(m.source, m.collection)) }] : []),
      ...(m.collection ? [{ label: `Open in ${m.source === "image" ? "Image" : "Video"} Studio`, icon: <ExternalLink size={15} />, onPick: () => router.push(studioHref(m.source, m.collection!, m.section)) }] : []),
    ]),
    { label: deleted ? "Delete forever" : "Delete", icon: <Trash2 size={15} />, bad: true, onPick: () => (deleted ? setPurging([m]) : void media.remove([m])) },
  ];

  return (
    <>
      {parts.map(part => (
        <section key={part.id} className="lib-part" aria-label={part.title}>
          {part.title && <h2>{part.title} <small>{part.items.length}</small></h2>}
          <ul className="lib-grid">
            {part.items.map(m => {
              const name = mediaName(m), on = picked.has(m.ref);
              return (
                <li key={m.ref} className={`lib-tile${picking ? " is-picking" : ""}${on && picking ? " is-on" : ""}`}>
                  <div className="lib-pic">
                    <button type="button" className="lib-open" aria-label={picking ? `Select ${name}` : `Open ${name}`} aria-pressed={picking ? on : undefined} onClick={() => (picking ? toggle(m.ref) : setOpen(m.ref))}>
                      {m.kind === "picture" ? <Photo src={m.thumb_url ?? m.url ?? ""} alt="" width={480} /> : <>{m.thumb_url ? <Photo src={m.thumb_url} alt="" width={480} /> : <Clapperboard size={26} />}<i><Play size={18} /></i></>}
                      {picking && <b>{on && <Check size={15} />}</b>}
                    </button>
                    {!picking && !deleted && <button type="button" className={`lib-star${m.favorite ? " is-on" : ""}`} aria-pressed={m.favorite} aria-label={`Favourite: ${name}`} data-tip={m.favorite ? "Remove from favourites" : "Add to favourites"} onClick={() => void media.star([m], !m.favorite)}><Star size={16} /></button>}
                  </div>
                  <div className="lib-cap">
                    <div><strong title={name}>{name}</strong>
                      <small suppressHydrationWarning>{where ? m.collection_name || (m.source === "image" ? "A batch" : "A video") : ago(m.made_at)}{deleted && m.deleted_at ? `, deleted ${ago(m.deleted_at)}${m.deleted_by ? ` by ${m.deleted_by}` : ""}` : ""}</small>
                      {where && <StudioTag source={m.source} />}
                    </div>
                    {!picking && <Menu label={`More for ${name}`} items={menuOf(m)} busy={media.busy} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {picking && (
        <div className="lib-bar" role="toolbar" aria-label="With the selected">
          <strong role="status">{chosen.length} selected</strong>
          <button type="button" className="btn btn-sm" onClick={() => setPicked(chosen.length === all.length ? new Set() : new Set(all.map(i => i.ref)))}><CheckSquare size={15} /> {chosen.length === all.length ? "Select none" : "Select all"}</button>
          <span className="grow" />
          {deleted ? <button type="button" className="btn btn-sm" disabled={!chosen.length || media.busy} onClick={() => void media.restore(chosen.map(i => i.ref)).then(done)}><RotateCcw size={15} /> Restore</button> : <>
            <button type="button" className="btn btn-sm" disabled={!chosen.length} onClick={() => void media.star(chosen, !chosen.every(i => i.favorite))}><Star size={15} /> {chosen.length > 0 && chosen.every(i => i.favorite) ? "Unfavourite" : "Favourite"}</button>
            <button type="button" className="btn btn-sm" disabled={!chosen.length || media.busy} onClick={() => void media.save(chosen, as)}><Download size={15} /> Download</button>
          </>}
          <button type="button" className="btn btn-sm lib-del" disabled={!chosen.length || media.busy} onClick={() => (deleted ? setPurging(chosen) : void media.remove(chosen).then(done))}><Trash2 size={15} /> {deleted ? "Delete forever" : "Delete"}</button>
          <button type="button" className="icon-btn" onClick={done} aria-label="Stop selecting"><X size={18} /></button>
        </div>
      )}

      {open && all.some(i => i.ref === open) && <Viewer items={all} at={open} onAt={setOpen} onClose={() => setOpen(null)} media={media} as={as} deleted={deleted} onRename={setNaming} onPurge={m => setPurging([m])} {...(onStart ? { onStart } : {})} />}
      {naming && <NameDialog what={naming.kind} now={naming.name ?? ""} fallback={mediaName({ ...naming, name: null })} onClose={() => setNaming(null)} onSave={name => media.rename(naming, name)} />}
      {purging && <Confirm title={purging.length === 1 ? `Delete this ${purging[0]!.kind} forever?` : `Delete ${purging.length} forever?`} action="Delete forever" busy={media.busy} onClose={() => setPurging(null)}
        body={`${purging.length === 1 ? "It" : "They"} will not be shown in the library or in ${purging.every(p => p.source === "video") ? "the video" : purging.some(p => p.source === "video") || purging.some(p => p.section === "earlier") ? "the studios" : "the batch"} again. This cannot be undone.`}
        onConfirm={() => void media.purge(purging).then(() => { setPurging(null); done(); })} />}
    </>
  );
}
