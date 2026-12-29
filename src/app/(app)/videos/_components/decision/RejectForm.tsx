"use client";
/** Three quick questions after a no. Any of them can be skipped. */
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { INSTEAD, NOTE_MAX, WRONG, type Answers } from "../../decision";
import type { Avatar } from "../../../studio/lib";
import { missing, whoKey, type Who } from "../../choices";
import type { VideoDraft } from "../../draft";
import { MADE, NUMBERS, toggleMark } from "../../previews";
import { versionOf } from "../../prompt";
import { changeDraft } from "../../_hooks/useVideoDraft";
import WhoPicker from "../choices/WhoPicker";

const flip = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);

export default function RejectForm({ draft, again, busy, people, suggestions, peopleError, onAdded, onSend, onCancel }: {
  draft: VideoDraft; /** They said no to the version before this one too. */ again: boolean; busy: string; people: Avatar[] | undefined; suggestions: string[]; peopleError: string | null; onAdded: (a: Avatar) => void;
  /** `who` is somebody else to put in it, or null. */ onSend: (a: Answers, same: boolean, who: Who | null) => Promise<void>; onCancel: () => void;
}) {
  const [wrong, setWrong] = useState<string[]>([]), [instead, setInstead] = useState<string[]>([]), [note, setNote] = useState("");
  // The marks on the images above and the choice here are the same thing.
  const images = draft.previews.marks.filter(n => n <= MADE);
  const [picked, setPicked] = useState<Who>(draft.choices.who);
  const beats = versionOf(draft)!.beats, working = !!busy, other = instead.includes("other");
  const n = other ? MADE : images.length || MADE;
  // Pressing "A different person" is not enough: it has to be somebody else, and an animal needs a name.
  const same = other && (missing({ ...draft.choices, who: picked }) !== null || whoKey(picked, people ?? []) === whoKey(draft.choices.who, people ?? []));
  const answers: Answers = { wrong, instead, note: note.trim(), images: other ? [] : [...images].sort((a, b) => a - b) };
  const send = (as: boolean) => void onSend(answers, as, other ? picked : null);
  const chips = (label: string, items: readonly { id: string; label: string }[], on: string[], set: (v: string[]) => void, off = false) => (
    <div className="chs-field" role="group" aria-label={label}><h4>{label}</h4>
      <div className="ic-chips">{items.map(x => <button key={x.id} type="button" className="chip" aria-pressed={on.includes(x.id)} disabled={working || off} onClick={() => set(flip(on, x.id))}>{x.label}</button>)}</div></div>
  );
  return (
    <section className="dc-ask" aria-labelledby="dc-no">
      <h3 id="dc-no">Tell us what to change</h3>
      <p>Three quick questions. Skip any you like.</p>
      {chips("1. What is not right?", WRONG, wrong, setWrong)}
      {chips("2. Which images?", NUMBERS.map(k => ({ id: String(k), label: `${k}. ${beats[k - 1]!.name}` })), other ? [] : images.map(String), v => { const now = v.map(Number), n = NUMBERS.find(k => now.includes(k) !== images.includes(k)); if (n) changeDraft(d => toggleMark(d, n)); }, other)}
      <p className="dc-hint">{other ? "Somebody else has to be in every image, so all five are made again." : images.length ? `Only ${n === 1 ? "this image is" : `these ${n} images are`} made again. The others stay.` : "None chosen, so all five are made again."} {draft.previews.marks.includes(MADE + 1) && "You marked the end card. It is drawn from your own words, so change those in Choices or Prompt."}</p>
      {chips("3. What would you like instead?", INSTEAD, instead, setInstead)}
      {other && <fieldset className="dc-who" disabled={working}><WhoPicker who={picked} people={people} suggestions={suggestions} error={peopleError} onChange={setPicked} onAdded={onAdded} /></fieldset>}
      <label className="field"><span className="field-label">Or say it in your own words</span>
        <textarea className="input" rows={2} maxLength={NOTE_MAX} value={note} disabled={working} onChange={e => setNote(e.target.value)} placeholder="For example: she should look relaxed, not posed" /></label>
      <div className="dc-row">
        <button type="button" className="btn btn-primary" disabled={working || same} onClick={() => send(false)}>{again ? "Show me three other ways" : `Make ${n} new ${n === 1 ? "preview" : "previews"}`}</button>
        {again && <button type="button" className="btn" disabled={working || same} onClick={() => send(true)}>Just make these changes</button>}
        <button type="button" className="btn" disabled={working} onClick={onCancel}>Cancel</button>
        {same && !working && <span className="dc-wait">Choose who should be in it instead.</span>}
        {working && <span className="dc-wait"><Loader2 size={15} className="spin" /> {busy === "directions" ? "Looking for other ways to tell it." : "Changing the prompt and script first."} This takes up to a minute.</span>}
      </div>
    </section>
  );
}
