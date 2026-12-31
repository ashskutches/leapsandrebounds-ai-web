"use client";
/** Every thumbnail of this video by its newest version, to go from one to another. */
import { AlertCircle, Loader2 } from "lucide-react";
import { TYPES, type Thumbnail } from "../../thumbnails";

export default function ThumbnailStrip({ all, at, onOpen }: { all: Thumbnail[]; /** The first version of the one that is open. */ at?: string; onOpen: (id: string) => void }) {
  if (all.length < (at ? 2 : 1)) return null;
  return (
    <div className="th-had"><span className="field-label">Your thumbnails</span><div>{all.map((t, i) => (
      <button key={t.root} type="button" style={t.w ? { aspectRatio: t.w / t.h, width: "auto" } : undefined} aria-pressed={at ? t.root === at : undefined} aria-label={`Thumbnail ${i + 1}: ${t.headline?.text || TYPES.find(x => x.id === t.type)!.label}${t.w ? `, ${t.w} by ${t.h}` : ""}`} onClick={() => onOpen(t.id)}>
        {t.url
          // eslint-disable-next-line @next/next/no-img-element -- a private link that changes
          ? <img src={t.url} alt="" /> : t.status === "failed" ? <AlertCircle size={16} /> : <Loader2 size={16} className="spin" />}
      </button>))}</div></div>
  );
}
