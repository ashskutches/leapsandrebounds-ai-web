"use client";
/** One collection: up to three of its pictures, its name, and what is in it. */
import Link from "next/link";
import { Archive, Clapperboard, Download, ExternalLink, ImageIcon, PenLine, RotateCcw, Star, Trash2 } from "lucide-react";
import { Photo } from "../../studio/_components/workspace/bits";
import { ago } from "../../studio/batches";
import { counted, type Source } from "../library";
import { Menu, StudioTag } from "./bits";

export default function Card({ href, name, source, covers, pictures, videos, line, archived, favorite, busy, deleted, on }: {
  href: string; name: string; source: Source; covers: string[]; pictures: number; videos: number; /** Who made it and when. */ line?: string; archived?: boolean; favorite?: boolean; busy?: boolean;
  /** When it was deleted, and by whom. */ deleted?: { at: string; by: string | null };
  /** Missing for the fixed collection of earlier images, which can only be opened. */
  on?: { star: () => void; rename: () => void; save: () => void; studio: () => void; remove: () => void; restore: () => void; purge: () => void };
}) {
  return (
    <li className="lib-card" aria-busy={busy}>
      <Link href={href} className={`lib-covers has-${Math.min(3, covers.length)}`} tabIndex={-1} aria-hidden="true">
        {covers.length ? covers.slice(0, 3).map(u => <span key={u}><Photo src={u} alt="" width={420} /></span>) : <span>{source === "video" ? <Clapperboard size={26} /> : <ImageIcon size={26} />}</span>}
      </Link>
      {on && !deleted && <button type="button" className={`lib-star${favorite ? " is-on" : ""}`} aria-pressed={!!favorite} aria-label={`Favourite: ${name}`} data-tip={favorite ? "Remove from favourites" : "Add to favourites"} onClick={on.star}><Star size={16} /></button>}
      <div className="lib-cap">
        <div>
          <h2><Link href={href} title={name}>{name}</Link></h2>
          <small suppressHydrationWarning>{counted(pictures, videos)}{deleted ? `, deleted ${ago(deleted.at)}${deleted.by ? ` by ${deleted.by}` : ""}` : line ? `, ${line}` : ""}</small>
          <span className="lib-tags"><StudioTag source={source} />{archived && <span className="lib-from"><Archive size={13} />Archived</span>}</span>
        </div>
        {on && <Menu label={`More for ${name}`} busy={busy} items={deleted ? [
          { label: "Restore", icon: <RotateCcw size={15} />, onPick: on.restore }, { label: "Delete forever", icon: <Trash2 size={15} />, onPick: on.purge, bad: true },
        ] : [
          { label: `Open in ${source === "image" ? "Image" : "Video"} Studio`, icon: <ExternalLink size={15} />, onPick: on.studio },
          { label: "Rename", icon: <PenLine size={15} />, onPick: on.rename },
          { label: "Download all", icon: <Download size={15} />, onPick: on.save },
          { label: "Delete", icon: <Trash2 size={15} />, onPick: on.remove, bad: true },
        ]} />}
      </div>
    </li>
  );
}
