"use client";
/** The first tile of the scenarios: a plus that asks for the person's own words, and shows that their picture is being made. */
import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import Dialog from "@/components/Dialog";
import type { Avatar } from "../../../studio/lib";
import { OWN_MAX, ownMatches, typeOwn, type VideoDraft } from "../../draft";
import { makeOwnPicture } from "../../_hooks/useOwnPicture";
import { changeDraft } from "../../_hooks/useVideoDraft";

export default function NewScenario({ draft, people, busy }: { draft: VideoDraft; people: Avatar[] | undefined; busy: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* The same button while it works, so the focus has somewhere to come back to when the dialog closes. */}
      <button type="button" className={`scn-scene scn-new${busy ? " is-making" : ""}`} aria-disabled={busy} aria-busy={busy} onClick={() => { if (!busy) setOpen(true); }}>
        <i>{busy ? <Sparkles size={26} /> : <Plus size={30} />}</i>
        <span><strong>{busy ? "Making your picture" : "Create your own"}</strong><small>{busy ? "It takes a minute or two" : "Describe a scenario"}</small></span>
      </button>
      {open && <NewScenarioDialog draft={draft} people={people} onClose={() => setOpen(false)} />}
    </>
  );
}

function NewScenarioDialog({ draft, people, onClose }: { draft: VideoDraft; people: Avatar[] | undefined; onClose: () => void }) {
  // Words that never became a picture are still here, so a try that failed is not typed again.
  const [before] = useState(() => (ownMatches(draft) ? "" : draft.own));
  const [text, setText] = useState(before);
  const generate = () => { changeDraft(d => typeOwn(d, text)); void makeOwnPicture(); onClose(); };
  return (
    <Dialog label="Create your own scenario" className="scn-write" onClose={onClose} unsaved={!!text.trim() && text !== before} footer={close => <>
      <span className="grow" />
      <button type="button" className="btn" onClick={close}>Cancel</button>
      <button type="button" className="btn btn-primary" disabled={!text.trim() || !people} onClick={generate}><Sparkles size={16} /> Generate</button>
    </>}>
      <div className="field"><label className="field-label" htmlFor="scn-idea">Describe your scenario</label>
        <textarea id="scn-idea" className="input" rows={5} autoFocus maxLength={OWN_MAX} value={text} onChange={e => setText(e.target.value)} placeholder="e.g. a mum takes ten minutes for herself while the kids do homework" /></div>
    </Dialog>
  );
}
