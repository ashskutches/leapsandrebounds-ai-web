"use client";
/** Choosing the rebounder, its colour, and who or what is with it. */
import { useRef, useState } from "react";
import { Loader2, Sparkles, Upload, UserRound } from "lucide-react";
import { Field, Photo } from "./parts";

export interface PickItem { id: string; name: string; note: string; photo: string | null }
export interface PersonItem { id: string; name: string; description: string; image_url: string }

export function RebounderPicker({ items, value, onChange }: { items: PickItem[]; value: string | null; /** Null when the chosen one is pressed again. */ onChange: (id: string | null) => void }) {
  return (
    <Field label="Rebounder" tip="The image model is shown these photos and told to keep the rebounder exactly as it is: legs, frame, mat and wordmark.">
      <div className="ic-cards">
        {items.map(x => (
          <button key={x.id} type="button" className="ic-card" aria-pressed={value === x.id} onClick={() => onChange(value === x.id ? null : x.id)}>
            <span>{x.photo && <Photo src={x.photo} alt="" width={360} />}</span><strong>{x.name}</strong><small>{x.note}</small>
          </button>
        ))}
      </div>
    </Field>
  );
}

export function BungeePicker({ colours, value, onChange }: { colours: readonly { id: string; hex: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <Field label="Bungee colour" tip="Changes the bungees and the mat ring. The frame stays as it is.">
      <div className="ws-colors" role="group" aria-label="Bungee colour">
        {colours.map(c => <button key={c.id} type="button" aria-pressed={value === c.id} onClick={() => onChange(value === c.id ? "" : c.id)}><i style={{ background: c.hex }} />{c.id}</button>)}
      </div>
    </Field>
  );
}

export function ReferencePhotos({ photos, onOpen }: { photos: { id: string; url: string; view: string }[]; onOpen: (url: string) => void }) {
  return (
    <details className="sc-more">
      <summary>See the {photos.length} photos the image model copies</summary>
      <div className="ws-refs-grid">
        {photos.map(i => { const view = i.view.replace(/_/g, " "); return <button key={i.id} type="button" onClick={() => onOpen(i.url)} title={view}><Photo src={i.url} alt={view} width={200} /><small>{view}</small></button>; })}
      </div>
    </details>
  );
}

export function PersonPicker({ people, value, onChange, onCreate, onUpload, busy }: {
  people: PersonItem[]; /** Empty is anyone. Null when nobody is in the picture. */ value: string | null; onChange: (id: string) => void;
  /** Resolves true once the person is made. */ onCreate: (description: string) => Promise<boolean>; onUpload: (file: File, description: string) => void; busy: boolean;
}) {
  const [text, setText] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const create = async () => { if (text.trim() && !busy && await onCreate(text)) setText(""); };
  return (
    <Field label="Person" tip="A saved person keeps the same face every time. With Anyone, a new person is made each time.">
      <div className="ic-avatars">
        <button type="button" className="ic-avatar" aria-pressed={value === ""} onClick={() => onChange("")}><span><UserRound size={20} /></span><small>Anyone</small></button>
        {people.map(a => (
          <button key={a.id} type="button" className="ic-avatar" aria-pressed={a.id === value} title={a.description} onClick={() => onChange(a.id)}><Photo src={a.image_url} alt={a.description} width={160} /><small>{a.name}</small></button>
        ))}
      </div>
      <details className="sc-more">
        <summary>Add a new person</summary>
        <div className="ws-new">
          <input className="input" value={text} maxLength={220} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void create(); }} placeholder="e.g. a woman in her 50s with short grey hair" aria-label="Describe a new person" />
          <div className="ic-inline">
            <button type="button" className="btn btn-sm" onClick={() => void create()} disabled={!text.trim() || busy}>{busy ? <><Loader2 size={15} className="spin" /> Making</> : <><Sparkles size={15} /> Create person</>}</button>
            <button type="button" className="btn btn-sm" onClick={() => file.current?.click()} disabled={busy}><Upload size={15} /> Upload a photo</button>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) onUpload(f, text.trim()); e.target.value = ""; }} />
          </div>
        </div>
      </details>
    </Field>
  );
}

/** Ends a subject that is not a person, so the image model adds no one. */
export const NO_PEOPLE = "No people in the photograph.";
const SUBJECTS = [
  { label: "A dog", text: "A friendly golden retriever sits on the floor beside the rebounder, looking at the camera." },
  { label: "A cat", text: "A tabby cat sits on the mat of the rebounder, looking at the camera." },
  { label: "A puppy", text: "A small brown puppy lies on the floor beside the rebounder, looking up." },
  { label: "A rabbit", text: "A white rabbit sits on the floor beside the rebounder." },
  { label: "A child's toys", text: "A few children's toys lie on the floor near the rebounder." },
].map(x => ({ label: x.label, text: `${x.text} ${NO_PEOPLE}` }));
export const isOtherSubject = (text: string | undefined) => !!text?.endsWith(NO_PEOPLE);

/** A pet or an object in place of a person. `value` is the whole sentence, or empty. */
export function SubjectPicker({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  return (
    <Field label="A pet or something else" hint="Instead of a person" tip="Pick one or describe it in your own words. The rebounder itself never changes.">
      <div className="ic-chips">{SUBJECTS.map(o => <button key={o.label} type="button" className="chip" aria-pressed={value === o.text} onClick={() => onChange(value === o.text ? "" : o.text)}>{o.label}</button>)}</div>
      <input className="input" maxLength={200} aria-label="Describe what is in the picture instead of a person" placeholder="e.g. a tabby cat curled up on the mat"
        value={isOtherSubject(value) ? value.slice(0, -NO_PEOPLE.length - 1) : ""} onChange={e => onChange(e.target.value.trim() ? `${e.target.value} ${NO_PEOPLE}` : "")} />
    </Field>
  );
}
