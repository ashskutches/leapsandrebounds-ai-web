"use client";
/** Three quick questions after a no. Any of them can be skipped. */
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { INSTEAD, NOTE_MAX, WRONG, type Answers } from "../../decision";
import type { VideoDraft } from "../../draft";
import { MADE, NUMBERS } from "../../previews";
import { versionOf } from "../../prompt";

const flip = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);

export default function RejectForm({ draft, again, busy, onSend, onCancel }: {
  draft: VideoDraft; /** They said no to the version before this one too. */ again: boolean; busy: string; onSend: (a: Answers, same: boolean) => Promise<void>; onCancel: () => void;
}) {
  const [wrong, setWrong] = useState<string[]>([]), [instead, setInstead] = useState<string[]>([]), [note, setNote] = useState("");
  const [images, setImages] = useState<number[]>(() => draft.previews.marks.filter(n => n <= MADE));
  const beats = versionOf(draft)!.beats, n = images.length || MADE, working = !!busy;
  const answers: Answers = { wrong, instead, note: note.trim(), images: [...images].sort((a, b) => a - b) };
  const chips = (label: string, items: readonly { id: string; label: string }[], on: string[], set: (v: string[]) => void) => (
    <div className="chs-field" role="group" aria-label={label}><h4>{label}</h4>
      <div className="ic-chips">{items.map(x => <button key={x.id} type="button" className="chip" aria-pressed={on.includes(x.id)} disabled={working} onClick={() => set(flip(on, x.id))}>{x.label}</button>)}</div></div>
  );
  return (
    <section className="dc-ask" aria-labelledby="dc-no">
      <h3 id="dc-no">Tell us what to change</h3>
      <p>Three quick questions. Skip any you like.</p>
      {chips("1. What is not right?", WRONG, wrong, setWrong)}
      {chips("2. Which images?", NUMBERS.map(k => ({ id: String(k), label: `${k}. ${beats[k - 1]!.name}` })), images.map(String), v => setImages(v.map(Number)))}
      <p className="dc-hint">{images.length ? `Only ${n === 1 ? "this image is" : `these ${n} images are`} made again. The others stay.` : "None chosen, so all five are made again."} {draft.previews.marks.includes(MADE + 1) && "You marked the end card. It is drawn from your own words, so change those in Choices or Prompt."}</p>
      {chips("3. What would you like instead?", INSTEAD, instead, setInstead)}
      <label className="field"><span className="field-label">Or say it in your own words</span>
        <textarea className="input" rows={2} maxLength={NOTE_MAX} value={note} disabled={working} onChange={e => setNote(e.target.value)} placeholder="For example: she should look relaxed, not posed" /></label>
      <div className="dc-row">
        <button type="button" className="btn btn-primary" disabled={working} onClick={() => void onSend(answers, false)}>{again ? "Show me three other ways" : `Make ${n} new ${n === 1 ? "preview" : "previews"}`}</button>
        {again && <button type="button" className="btn" disabled={working} onClick={() => void onSend(answers, true)}>Just make these changes</button>}
        <button type="button" className="btn" disabled={working} onClick={onCancel}>Cancel</button>
        {working && <span className="dc-wait"><Loader2 size={15} className="spin" /> {busy === "directions" ? "Looking for other ways to tell it." : "Changing the prompt and script first."} This takes up to a minute.</span>}
      </div>
    </section>
  );
}
