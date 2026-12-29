"use client";
/** Step 5: yes at a price, or no and what to change. */
import { useState, type CSSProperties } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { Avatar } from "../../../studio/lib";
import { Photo } from "../../../studio/_components/workspace/bits";
import { rejections, type Answers } from "../../decision";
import type { Who } from "../../choices";
import { colorOf, type VideoDraft } from "../../draft";
import { MADE, previewsMissing } from "../../previews";
import { promptInput, versionOf } from "../../prompt";
import { askDirections, dropDirections, reject, takeDirection, useDecisionWork } from "../../_hooks/useDecision";
import { usePromptWork } from "../../_hooks/usePromptWork";
import EndCard from "../previews/EndCard";
import Approve from "./Approve";
import RejectForm from "./RejectForm";

export default function DecisionStep({ draft, people, suggestions, peopleError, onAdded, onPreviews }: {
  draft: VideoDraft; people: Avatar[] | undefined; suggestions: string[]; peopleError: string | null; onAdded: (a: Avatar) => void; onPreviews: () => void;
}) {
  const { error, directions } = useDecisionWork(), { busy } = usePromptWork();
  const [no, setNo] = useState(false);
  const v = versionOf(draft);
  if (!v) return null;
  const input = people ? promptInput(draft, colorOf(draft), people) : null, missing = previewsMissing(draft, input);
  // The second no in a row gets something else instead of the same thing once more.
  const again = rejections(draft).length > 0, { shape } = draft.choices;
  // New pictures close this step, so the page goes to them by itself.
  const send = async (a: Answers, same: boolean, who: Who | null) => {
    if (!people) return;
    if (again && !same) await askDirections(a, people, who);
    else await reject(a, people, who);
  };

  return (
    <div className="pv dc">
      <span className="sr-only" role="status">{busy ? "Writing" : ""}</span>
      <ol className="dc-six" aria-label="Your previews" style={{ "--shape": shape.replace(":", " / ") } as CSSProperties}>
        {v.beats.map((b, i) => { const shot = draft.previews.shots[i]; return <li key={i} aria-label={`Image ${i + 1}, ${b.name}`}><div className="pv-img">{i === MADE ? <EndCard color={colorOf(draft)} words={b.caption} /> : shot && <Photo src={shot.url} alt={b.shows} width={320} />}</div>{i < MADE && draft.previews.fresh.includes(i + 1) && <span className="pv-flag is-new">New</span>}</li>; })}
      </ol>
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      {missing ? <div className="notice"><AlertCircle size={16} /><span><strong>{missing}.</strong> Go back to Previews first.</span><button type="button" className="btn btn-sm" onClick={onPreviews}>Open Previews</button></div>
        : directions ? (
          <section className="dc-ask" aria-labelledby="dc-ways">
            <h3 id="dc-ways">Three other ways to tell it</h3>
            <p>Two versions in a row were not right, so here is something different. Choosing one writes a new script and makes all five images again.</p>
            <div className="dc-ways">
              {directions.map(x => <button key={x.title} type="button" className="tile" disabled={!!busy || !people} onClick={() => { if (people) void takeDirection(x, people); }}><strong>{x.title}</strong><span>{x.what}</span></button>)}
            </div>
            <div className="dc-row">
              <button type="button" className="btn" disabled={!!busy} onClick={dropDirections}>Go back</button>
              {busy === "direction" && <span className="dc-wait"><Loader2 size={15} className="spin" /> Writing the new script. This takes up to a minute.</span>}
            </div>
          </section>
        ) : no ? <RejectForm key={draft.versionAt} draft={draft} again={again} busy={busy} people={people} suggestions={suggestions} peopleError={peopleError} onAdded={onAdded} onSend={send} onCancel={() => setNo(false)} />
        : <Approve draft={draft} onNo={() => setNo(true)} />}
    </div>
  );
}
