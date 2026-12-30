"use client";
/** Step 3: the prompt in words anybody can change, and the script in the six parts the previews are made from. */
import { AlertCircle, Loader2, Lock, PenLine, RefreshCw, Undo2 } from "lucide-react";
import type { Avatar } from "../../../studio/lib";
import { SHAPES, VOICES, whoName } from "../../choices";
import { colorOf, scenarioName, type VideoDraft } from "../../draft";
import { PROMPT_MAX, changedSince, editPrompt, keepScript, promptInput, scriptBehind, undoVersion, versionOf } from "../../prompt";
import { askForPrompt, usePromptWork } from "../../_hooks/usePromptWork";
import { changeDraft } from "../../_hooks/useVideoDraft";
import Checks from "./Checks";
import Script from "./Script";

const ADD = ["Slow, smooth camera", "More energy", "Add a friendly dog", "Keep it calm", "Show it in daily life"];
const list = (x: string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);

export default function PromptStep({ draft, people }: { draft: VideoDraft; people: Avatar[] | undefined }) {
  const { busy, error } = usePromptWork();
  const v = versionOf(draft), c = draft.choices, color = colorOf(draft);
  const ask = (mode: "write" | "script") => { if (people) void askForPrompt(mode, people); };
  const now = people ? promptInput(draft, color, people) : null;
  const changed = v && now ? changedSince(v.input, now) : [];
  const behind = !!v && scriptBehind(v), writing = busy === "write" || busy === "script";
  const add = (what: string) => changeDraft(d => editPrompt(d, `${versionOf(d)?.prompt.trimEnd() ?? ""}\n\nAlso: ${what}.`));
  const chips = [scenarioName(draft), c.script?.trim() && "Your own script", `${color} bungees`, whoName(c.who, people ?? []), `${c.length} seconds`, SHAPES.find(x => x.id === c.shape)?.label, VOICES.find(x => x.id === c.voice)?.label];

  return (
    <div className="pr">
      <ul className="pr-from" aria-label="Written from">{chips.map(x => x && <li key={x} className="badge">{x}</li>)}</ul>
      <span className="sr-only" role="status">{busy === "check" ? "Checking the script" : writing ? "Writing" : ""}</span>
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}

      {!v && busy !== "write" && (
        <div className="empty pr-none">
          <p>Your choices become a clear prompt and a short script. You can change every word.</p>
          <button type="button" className="btn btn-primary" onClick={() => ask("write")} disabled={!people}><PenLine size={16} /> Write my prompt</button>
        </div>
      )}
      {busy === "write" && (
        <div className="pr-wait" aria-busy="true">
          <p><Loader2 size={16} className="spin" /> Writing your prompt and script, then checking the words. This can take up to a minute.</p>
          <div className="skeleton" style={{ height: 220 }} />
          <div className="pr-script">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" style={{ height: 150 }} />)}</div>
        </div>
      )}

      {v && busy !== "write" && <>
        {changed.length > 0 && (
          <div className="notice notice-brand">
            <AlertCircle size={16} />
            <span>You changed the {list(changed)} after this was written. {v.by === "person" ? "Your own words were kept, so they may no longer match." : "The words may no longer match."}</span>
            <button type="button" className="btn btn-sm" onClick={() => ask("write")} disabled={busy !== ""}><RefreshCw size={15} /> Write it again</button>
          </div>
        )}
        <div className="pr-top">
          <div className="pr-prompt">
            <h3><label htmlFor="pr-text">Your prompt</label><small>Written from your choices. Edit anything.</small></h3>
            <textarea id="pr-text" className="input" rows={13} maxLength={PROMPT_MAX} value={v.prompt} disabled={busy !== ""} onChange={e => changeDraft(d => editPrompt(d, e.target.value))} />
            <div className="ic-inline">
              <button type="button" className="btn btn-sm" onClick={() => ask("write")} disabled={busy !== "" || !people}><RefreshCw size={15} /> Write it again</button>
              {draft.versionAt > 0 && <button type="button" className="btn btn-sm" onClick={() => changeDraft(undoVersion)} disabled={busy !== ""}><Undo2 size={15} /> Undo</button>}
            </div>
          </div>
          <aside className="pr-side">
            <div role="group" aria-label="Add to it">
              <h3>Add to it</h3>
              <div className="ic-chips">{[...ADD, ...(c.offer.trim() ? ["Mention the offer"] : [])].filter(x => !v.prompt.includes(`Also: ${x}.`)).map(x => <button key={x} type="button" className="chip" onClick={() => add(x)} disabled={busy !== ""}>+ {x}</button>)}</div>
            </div>
            <div className="pr-lock"><Lock size={16} /><p><strong>Product locked.</strong> Six black legs, the cords, the colour and the logo come from your real photos. The prompt cannot change them.</p></div>
          </aside>
        </div>

        <div className="pr-script-head">
          <h3>Your script<small>Six parts. Each one becomes a preview image.</small></h3>
        </div>
        {behind && (
          <div className="notice notice-brand">
            <AlertCircle size={16} />
            <span>You changed the prompt, so the script may not match it.</span>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => ask("script")} disabled={busy !== "" || !people}>{busy === "script" ? <><Loader2 size={15} className="spin" /> Updating</> : <><RefreshCw size={15} /> Update the script</>}</button>
            <button type="button" className="btn btn-sm" onClick={() => changeDraft(keepScript)} disabled={busy !== ""}>Keep it as it is</button>
          </div>
        )}
        <Checks version={v} busy={busy} onCheck={() => { if (people) void askForPrompt("check", people); }} />
        <Script version={v} spoken={v.input.choices.voice !== "none"} disabled={busy !== ""} />
      </>}
    </div>
  );
}
