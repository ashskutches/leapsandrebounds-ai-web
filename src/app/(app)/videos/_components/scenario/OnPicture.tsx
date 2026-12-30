"use client";
/** On a scenario that was made from somebody's words: what the product check found, and the picture full size. */
import { useState } from "react";
import { Maximize2 } from "lucide-react";
import { PhotoViewer } from "../../../studio/_components/workspace/stage";
import type { OwnPicture } from "../../draft";

export default function OnPicture({ name, picture }: { name: string; picture: OwnPicture }) {
  const [zoom, setZoom] = useState(false);
  const { score, passed, issue } = picture;
  return (
    <div className="scn-on">
      {score === null ? <span className="badge">Not checked</span>
        : <span className={`badge ${passed ? "badge-ok" : "badge-warn"}`} tabIndex={0} data-tip={passed ? "The rebounder against its photos, out of 100" : issue ?? "The rebounder may not be exact. Look at it closely."}>Product check {Math.round(score)}</span>}
      <button type="button" aria-label={`See ${name} full size`} data-tip="See it full size" onClick={() => setZoom(true)}><Maximize2 size={13} /></button>
      {zoom && <PhotoViewer url={picture.url} alt={picture.idea} onClose={() => setZoom(false)} />}
    </div>
  );
}
