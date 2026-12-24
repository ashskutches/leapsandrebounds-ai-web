"use client";
/** Below the prompt: what research adds to the picture, and where the two disagree. */
import { X } from "lucide-react";
import type { AppliedResearch, Cover } from "../../batches";
import { TEXT_MAX } from "../../research";

export interface Conflict { field: Cover; yours: string; research: string; can_use_research: boolean; using: "yours" | "research" }
export interface Merge { conflicts: Conflict[]; replaced: Cover[]; used: string[] }
export const COVER_NAME: Record<Cover, string> = { setting: "the place", light: "the light", person: "who is in the picture", mood: "the mood", other: "a detail" };
const bare = (t: string) => t.trim().replace(/[.!?]+$/, "");

export function Conflicts({ list, onChoose }: { list: Conflict[]; onChoose: (field: Cover, research: boolean) => void }) {
  return (
    <>
      {list.map(c => (
        <div key={c.field} className="rs-conflict" role="group" aria-label={`Disagreement about ${COVER_NAME[c.field]}`}>
          <p>Your prompt and the research disagree about {COVER_NAME[c.field]}.</p>
          <dl><dt>Yours</dt><dd>{bare(c.yours)}</dd><dt>Research</dt><dd>{bare(c.research)}</dd></dl>
          {c.can_use_research
            ? <div className="ic-inline">
                <button type="button" className="chip" aria-pressed={c.using === "yours"} onClick={() => onChoose(c.field, false)}>Keep mine</button>
                <button type="button" className="chip" aria-pressed={c.using === "research"} onClick={() => onChoose(c.field, true)}>Use research</button>
              </div>
            : <small>You wrote or picked this yourself, so yours is used. Change it above to follow the research.</small>}
        </div>
      ))}
    </>
  );
}

export default function ResearchField({ value, merge, onChange, onView, onRemove }: {
  value: AppliedResearch; merge: Merge | null; onChange: (r: AppliedResearch) => void; onView: () => void; onRemove: () => void;
}) {
  const choose = (field: Cover, research: boolean) => onChange({ ...value, overrides: research ? [...new Set([...value.overrides, field])] : value.overrides.filter(x => x !== field) });
  return (
    <section className="rs-field" aria-label="Research direction">
      <header>
        <strong>Research direction</strong>
        <button type="button" className="chip" role="switch" aria-checked={value.enabled} aria-label="Use the research direction" onClick={() => onChange({ ...value, enabled: !value.enabled })}>{value.enabled ? "On" : "Off"}</button>
        <span className="grow" />
        <button type="button" className="link" onClick={onView}>View research</button>
        <button type="button" className="link" onClick={onRemove}><X size={14} /> Remove</button>
      </header>
      {value.idea && <small>{value.idea}</small>}
      <textarea id="ws-research" className="input" rows={5} maxLength={TEXT_MAX} value={value.text} disabled={!value.enabled} aria-label="Research direction for the picture" onChange={e => onChange({ ...value, text: e.target.value })} />
      <small className="rs-count">{value.text.length} of {TEXT_MAX}</small>
      {value.enabled && merge && merge.conflicts.length > 0 && <Conflicts list={merge.conflicts} onChoose={choose} />}
      {value.enabled && merge && merge.replaced.length > 0 && <small>Research now decides {merge.replaced.map(c => COVER_NAME[c]).join(" and ")}, because you had left {merge.replaced.length === 1 ? "that" : "those"} as it was.</small>}
    </section>
  );
}
