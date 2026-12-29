"use client";
/** In step 2, the picture made from the person's own scenario, and whether it still shows what is chosen. */
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import type { Avatar } from "../../../studio/lib";
import { missing, whoKey, whoName } from "../../choices";
import { colorOf, ownPicture, type VideoDraft } from "../../draft";
import { makeOwnPicture, useOwnPictureWork } from "../../_hooks/useOwnPicture";

export default function OwnPictureNote({ draft, people }: { draft: VideoDraft; people: Avatar[] | undefined }) {
  const work = useOwnPictureWork(), { error } = work, busy = work.busy || !!draft.ownJob;
  const picture = draft.start === "own" ? ownPicture(draft) : undefined;
  if (!picture) return null;
  const color = colorOf(draft), { who } = draft.choices;
  const differs = !!people && !missing(draft.choices) && (picture.color !== color || picture.who !== whoKey(who, people));
  return (
    <div className={`chs-own${differs && !busy ? " is-old" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={picture.url} alt={picture.idea} />
      <div>
        <strong>Your scenario picture</strong>
        <p role="status">{busy ? "Making it again. This takes a minute or two, and you can close the page."
          : differs ? `It shows ${picture.color} and ${picture.whoName}. You have now chosen ${color} and ${whoName(who, people)}. You can update it, or leave it: only its place, light and mood are carried forward.`
          : "Its place, light and mood are carried forward to the next steps."}</p>
        {error && !busy && <p className="chs-own-error" role="alert"><AlertCircle size={14} /> {error}</p>}
      </div>
      {(differs || busy) && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void makeOwnPicture()}>{busy ? <><Loader2 size={15} className="spin" /> Updating</> : <><RefreshCw size={15} /> Update it</>}</button>}
    </div>
  );
}
