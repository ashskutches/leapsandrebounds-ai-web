"use client";
/** Start from the person's own words. The words become a picture first, and the picture is what goes on to the next steps. */
import { useState } from "react";
import { AlertCircle, Bookmark, Check, ImagePlus, Loader2, RefreshCw } from "lucide-react";
import { errorText } from "@/app/lib/api";
import type { Avatar } from "../../../studio/lib";
import { PhotoViewer } from "../../../studio/_components/workspace/stage";
import { whoName } from "../../choices";
import { OWN_MAX, colorOf, ownMatches, ownPicture, typeOwn, backToOwn, type VideoDraft } from "../../draft";
import { makeOwnPicture, useOwnPictureWork } from "../../_hooks/useOwnPicture";
import { shortName } from "../../scenarios";
import type { Scenarios } from "../../_hooks/useScenarios";
import { changeDraft } from "../../_hooks/useVideoDraft";
import ProductCheck from "./ProductCheck";
import Way from "./Way";

export default function OwnStart({ draft, people, scenarios }: { draft: VideoDraft; people: Avatar[] | undefined; scenarios: Scenarios }) {
  const work = useOwnPictureWork(), { error } = work, busy = work.busy || !!draft.ownJob;
  const [zoom, setZoom] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const keep = async () => {
    if (!picture) return;
    setSaving(true); setProblem(null);
    try { await scenarios.add(shortName(picture.idea), picture); } catch (err) { setProblem(errorText(err, "The scenario could not be saved. Try again.")); }
    setSaving(false);
  };
  const typed = draft.own.trim() !== "", picture = ownPicture(draft), matches = ownMatches(draft);
  return (
    <Way title="Describe your own" on={draft.start === "own"} wide={busy || !!picture} onUse={typed ? () => changeDraft({ start: "own" }) : undefined}>
      <div className={busy || picture ? "scn-own" : "scn-own-text"}>
        <div className="scn-own-text">
          <textarea className="input" rows={3} maxLength={OWN_MAX} value={draft.own} onChange={e => changeDraft(d => typeOwn(d, e.target.value))} aria-label="Describe your own scenario"
            placeholder="e.g. a mum takes ten minutes for herself while the kids do homework" />
          <div className="ic-inline">
            <button type="button" className={`btn btn-sm${matches ? "" : " btn-primary"}`} disabled={!typed || busy || !people} onClick={() => void makeOwnPicture()}>
              {busy ? <><Loader2 size={15} className="spin" /> Making the picture</> : matches ? <><RefreshCw size={15} /> Make another</> : <><ImagePlus size={15} /> {picture ? "Make the new picture" : "Create picture"}</>}
            </button>
            {picture && matches && !busy && (scenarios.shown.some(t => t.own?.url === picture.url) ? <span className="badge"><Check size={13} /> In your scenarios</span>
              : <button type="button" className="btn btn-sm" disabled={saving} onClick={() => void keep()}>{saving ? <Loader2 size={15} className="spin" /> : <Bookmark size={15} />} Save to scenarios</button>)}
          </div>
          <p className="scn-own-note">{busy ? "This takes a minute or two. You can carry on, or close the page and come back."
            : picture && !matches && typed ? "You changed the text, so the picture no longer matches it."
            : `The rebounder is copied from your real product photos. It starts with ${colorOf(draft)} bungees and ${people ? whoName(draft.choices.who, people).replace(/^(Anyone|A |No )/, m => m.toLowerCase()) : "a saved person"}. You can change both in the next step.`}</p>
          {(error || problem) && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error || problem}</span></div>}
          {draft.ownPictures.length > 1 && (
            <div className="scn-own-past" role="group" aria-label="Pictures made so far">
              {draft.ownPictures.map((p, i) => (
                <button key={p.url} type="button" aria-pressed={p.url === draft.ownUrl} aria-label={`Picture ${draft.ownPictures.length - i}: ${p.idea}`} title={p.idea} disabled={busy} onClick={() => changeDraft(d => backToOwn(d, p))}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="sr-only" role="status">{busy ? "Making the picture" : picture && matches ? "The picture is ready" : ""}</span>
        {busy ? <div className="skeleton scn-own-shot" aria-busy="true" /> : picture && (
          <figure className={`scn-own-shot${matches ? "" : " is-old"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <button type="button" onClick={() => setZoom(true)} aria-label="See the picture full size"><img src={picture.url} alt={picture.idea} /></button>
            <figcaption><ProductCheck picture={picture} /></figcaption>
          </figure>
        )}
      </div>
      {zoom && picture && <PhotoViewer url={picture.url} alt={picture.idea} onClose={() => setZoom(false)} />}
    </Way>
  );
}
