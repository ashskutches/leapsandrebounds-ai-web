"use client";
/** The first tile of the scenarios: a plus that asks for the person's own words, and shows that their picture is being made. */
import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import Dialog from "@/components/Dialog";
import type { Avatar } from "../../../studio/lib";
import { OWN_AT_ONCE, OWN_MAX, ownMatches, typeOwn, type Replaced, type VideoDraft } from "../../draft";
import { makeOwnPicture } from "../../_hooks/useOwnPicture";
import { changeDraft } from "../../_hooks/useVideoDraft";

export default function NewScenario({ draft, people }: { draft: VideoDraft; people: Avatar[] | undefined }) {
  const [open, setOpen] = useState(false), full = draft.ownJob.length >= OWN_AT_ONCE;
  return (
    <>
      <button type="button" className="scn-scene scn-new" disabled={full} onClick={() => setOpen(true)}>
        <i><Plus size={30} /></i>
        <span><strong>Create your own</strong><small>{full ? "Wait for one to finish" : "Describe a place"}</small></span>
      </button>
      {/* Each one that is on its way has a tile of its own, so the next can be started beside it. */}
      {draft.ownJob.map(j => <div key={j.id} className="scn-scene scn-new is-making" aria-busy="true"><i><Sparkles size={26} /></i><span><strong>Making it</strong><small>{j.idea}</small></span></div>)}
      {open && <ScenarioDialog draft={draft} people={people} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The words of a scenario. `from` is the one that is being changed: a saved one gets the new words and picture, a ready-made one stays and the change is a new one. */
export function ScenarioDialog({ draft, people, from, onClose }: { draft: VideoDraft; people: Avatar[] | undefined; from?: { title: string; words: string; /** When it is a saved one. */ saved?: Replaced }; onClose: () => void }) {
  // Words that never became a picture are still here, so a try that failed is not typed again.
  const [before] = useState(() => from?.words ?? (ownMatches(draft) ? "" : draft.own));
  const [text, setText] = useState(before);
  const generate = () => { changeDraft(d => typeOwn(d, text)); void makeOwnPicture(text, from?.saved); onClose(); };
  return (
    <Dialog label={from ? `Change ${from.title}` : "Create your own background"} className="scn-write" onClose={onClose} unsaved={!!text.trim() && text !== before} footer={close => <>
      <span className="grow" />
      <button type="button" className="btn" onClick={close}>Cancel</button>
      <button type="button" className="btn btn-primary" disabled={!text.trim() || !people || (!!from && text.trim() === before.trim())} onClick={generate}><Sparkles size={16} /> {from ? "Make the new picture" : "Generate"}</button>
    </>}>
      <div className="field"><label className="field-label" htmlFor="scn-idea">Describe the place</label>
        <textarea id="scn-idea" className="input" rows={5} autoFocus maxLength={OWN_MAX} value={text} onChange={e => setText(e.target.value)} placeholder="e.g. a bright doctor's office with a window and two chairs" /><p className="chs-note">Only the place. People and the rebounder come in from your script.</p></div>
      {from && <p className="chs-note">{from.saved ? "The new words and picture take the place of the old ones for the whole team." : "The ready-made scenario stays, and your change is saved as a new one."}</p>}
    </Dialog>
  );
}
