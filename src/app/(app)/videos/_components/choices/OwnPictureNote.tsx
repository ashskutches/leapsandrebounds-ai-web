"use client";
/** In step 2, the background that was made for this video. */
import { ownPicture, type VideoDraft } from "../../draft";

export default function OwnPictureNote({ draft }: { draft: VideoDraft }) {
  const picture = draft.start === "own" ? ownPicture(draft) : undefined;
  if (!picture) return null;
  return (
    <div className="chs-own">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={picture.url} alt={picture.idea} />
      <div><strong>Your background</strong><p>Its place, light and mood are carried forward. The people and the rebounder are the ones you choose here.</p></div>
    </div>
  );
}
