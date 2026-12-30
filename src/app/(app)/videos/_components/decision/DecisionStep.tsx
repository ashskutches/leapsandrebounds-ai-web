"use client";
/** Under the previews: yes with a model, or no and what to change. */
import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { Avatar } from "../../../studio/lib";
import { rejections, type Answers } from "../../decision";
import type { Who } from "../../choices";
import type { VideoDraft } from "../../draft";
import { versionOf } from "../../prompt";
import { askDirections, dropDirections, reject, takeDirection, useDecisionWork } from "../../_hooks/useDecision";
import { usePromptWork } from "../../_hooks/usePromptWork";
import Approve from "./Approve";
import RejectForm from "./RejectForm";

export default function DecisionStep({ draft, people, suggestions, peopleError, onAdded, onSent }: {
  draft: VideoDraft; people: Avatar[] | undefined; suggestions: string[]; peopleError: string | null; onAdded: (a: Avatar) => void; /** New pictures are on their way. */ onSent: () => void;
}) {
  const { error, directions } = useDecisionWork(), { busy } = usePromptWork();
  const [no, setNo] = useState(false);
  if (!versionOf(draft)) return null;
  // The second no in a row gets something else instead of the same thing once more.
  const again = rejections(draft).length > 0;
  const send = async (a: Answers, same: boolean, who: Who | null) => {
    if (!people) return;
    if (again && !same) await askDirections(a, people, who);
    else if (await reject(a, people, who)) onSent();
  };

  return (
    <div className="dc">
      <span className="sr-only" role="status">{busy ? "Writing" : ""}</span>
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      {directions ? (
          <section className="dc-ask" aria-labelledby="dc-ways">
            <h3 id="dc-ways">Three other ways to tell it</h3>
            <p>Two versions in a row were not right, so here is something different. Choosing one writes a new script and makes all five images again.</p>
            <div className="dc-ways">
              {directions.map(x => <button key={x.title} type="button" className="tile" disabled={!!busy || !people} onClick={() => { if (people) void takeDirection(x, people).then(ok => { if (ok) onSent(); }); }}><strong>{x.title}</strong><span>{x.what}</span></button>)}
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
