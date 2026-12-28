"use client";
import { LOOK_MAX, captionMax, countWords, editBeat, editLook, spokenMax, times, type Beat, type Version } from "../../prompt";
import { changeDraft } from "../../_hooks/useVideoDraft";

const CAMERA = { still: "Still camera", push_in: "Slow push in", follow: "Camera follows" };

function Words({ id, label, value, max, spokenIn, disabled, onChange }: { id: string; label: string; value: string; max: number; spokenIn: string; disabled: boolean; onChange: (v: string) => void }) {
  const n = countWords(value), over = n > max;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}<small className={over ? "is-over" : ""}>{over ? `${n} words, ${max} ${spokenIn}` : `${n} of ${max} words`}</small></label>
      <input id={id} className="input" value={value} maxLength={160} disabled={disabled} aria-invalid={over || undefined} onChange={e => onChange(e.target.value)} />
    </div>
  );
}

/** The six parts, in the order of the video. The last one is the end card: its words come from the offer and call to action in step 2. */
export default function Script({ version, spoken, disabled }: { version: Version; spoken: boolean; disabled: boolean }) {
  const at = times(version.beats);
  const set = (i: number, change: Partial<Pick<Beat, "shows" | "caption" | "says">>) => changeDraft(d => editBeat(d, i, change));
  return <>
    <div className="field pr-look">
      <label className="field-label" htmlFor="pr-look">The same in every image</label>
      <input id="pr-look" className="input" value={version.look ?? ""} maxLength={LOOK_MAX} disabled={disabled} placeholder="Clothes, shoes and things in the room" onChange={e => changeDraft(d => editLook(d, e.target.value))} />
    </div>
    <ol className="pr-script">
      {version.beats.map((b, i) => {
        const last = i === version.beats.length - 1, id = `pr-${i}`;
        return (
          <li key={i} aria-label={`Part ${i + 1}, ${b.name}`}>
            <header><span className="vs-n">{i + 1}</span><strong>{b.name}</strong><small>{at[i]!.from} to {at[i]!.to} s</small></header>
            {last ? <div className="field"><span className="field-label">On screen</span><p>{b.caption}</p><small className="field-hint">With the rebounder, the logo and the web address. Change the words in step 2.</small></div>
              : <>
                <div className="field"><label className="field-label" htmlFor={`${id}-shows`}>What we see<small>{CAMERA[b.camera]}</small></label><textarea id={`${id}-shows`} className="input" rows={3} maxLength={400} value={b.shows} disabled={disabled} onChange={e => set(i, { shows: e.target.value })} /></div>
                <Words id={`${id}-caption`} label="On screen" value={b.caption} max={captionMax(b.seconds)} spokenIn="can be read" disabled={disabled} onChange={caption => set(i, { caption })} />
              </>}
            {spoken && <Words id={`${id}-says`} label="Spoken" value={b.says} max={spokenMax(b.seconds)} spokenIn="fit" disabled={disabled} onChange={says => set(i, { says })} />}
          </li>
        );
      })}
    </ol>
  </>;
}
