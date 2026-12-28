"use client";
/** Start from a picture: its place, light and mood are read into words, which the person can change. */
import { useState } from "react";
import { ImagePlus } from "lucide-react";
import type { VideoDraft } from "../../draft";
import { changeDraft } from "../../_hooks/useVideoDraft";
import PictureDialog from "./PictureDialog";
import Way from "./Way";

export default function PictureStart({ draft, batches }: { draft: VideoDraft; batches: boolean | undefined }) {
  const [open, setOpen] = useState(false);
  const p = draft.picture;
  return (
    <Way title="Start from a picture" on={draft.start === "picture"} onUse={p?.note.trim() ? () => changeDraft({ start: "picture" }) : undefined}>
      {p ? (
        <div className="scn-picture">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.thumb} alt="The picture you chose" />
          <textarea className="input" rows={4} maxLength={400} value={p.note} aria-label="What the video takes from the picture" onChange={e => changeDraft({ picture: { ...p, note: e.target.value }, start: "picture" })} />
        </div>
      ) : <p>Use one from Image Studio, or upload your own. The video takes its place, light and mood.</p>}
      <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}><ImagePlus size={15} /> {p ? "Change picture" : "Choose a picture"}</button>
      {open && <PictureDialog batches={batches} onClose={() => setOpen(false)} onUse={picture => { changeDraft({ picture, start: "picture" }); setOpen(false); }} />}
    </Way>
  );
}
