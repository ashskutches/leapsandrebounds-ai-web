"use client";
/** Step 3: the whole prompt as one text in a hook, a middle and an outro, with a short summary beside it. */
import { AlertCircle, Loader2, PenLine, RefreshCw, Undo2 } from "lucide-react";
import type { Avatar } from "../../../studio/lib";
import { KINDS, SHAPES, VOICES, whoName } from "../../choices";
import { DETAIL_MAX, addWish, dropTyped, settle, summaryOld, textNow, tooLong, typeDetail, waiting, wish } from "../../detail";
import { colorOf, scenarioName, type VideoDraft } from "../../draft";
import { changedSince, promptInput, undoVersion, versionOf } from "../../prompt";
import { askForPrompt, usePromptWork } from "../../_hooks/usePromptWork";
import { changeDraft, readDraft } from "../../_hooks/useVideoDraft";
import Checks from "./Checks";
import PromptText from "./PromptText";
import ScriptText from "./ScriptText";

const ADD = ["Slow, smooth camera", "More energy", "Add a friendly dog", "Keep it calm", "Show it in daily life"];
const list = (x: string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);

export default function PromptStep({ draft, people }: { draft: VideoDraft; people: Avatar[] | undefined }) {
  const { busy, error } = usePromptWork();
  const v = versionOf(draft), c = draft.choices, color = colorOf(draft);
  const ask = (mode: "write" | "script") => { if (people) void askForPrompt(mode, people); };
  const now = people ? promptInput(draft, color, people) : null;
  const changed = v && now ? changedSince(v.input, now) : [];
  /** What was typed and is too long for its seconds is made shorter by itself, once the box is left. */
  const fit = () => { const d = readDraft(), x = versionOf(d); if (people && x && !waiting(d) && tooLong(x).length) void askForPrompt("check", people); };
  const text = textNow(draft), behind = waiting(draft), long = v ? tooLong(v) : [];
  const chips = [scenarioName(draft), KINDS.find(k => k.id === c.kind)?.label, c.script?.trim() && "Your script", `${color} bungees`, whoName(c.who, people ?? []), `${c.length} seconds`, SHAPES.find(x => x.id === c.shape)?.label, VOICES.find(x => x.id === c.voice)?.label];

  return (
    <div className="pr">
      <ul className="pr-from" aria-label="Written from">{chips.map(x => x && <li key={x} className="badge">{x}</li>)}</ul>
      <span className="sr-only" role="status">{busy === "check" ? "Checking the words" : busy === "write" || busy === "script" ? "Writing" : ""}</span>
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}

      {!v && busy !== "write" && (
        <div className="empty pr-none">
          <p>Your choices become a clear prompt with a hook, a middle and an outro. You can change every word.</p>
          <button type="button" className="btn btn-primary" onClick={() => ask("write")} disabled={!people}><PenLine size={16} /> Write my prompt</button>
        </div>
      )}
      {busy === "write" && (
        <div className="pr-wait" aria-busy="true">
          <p><Loader2 size={16} className="spin" /> Writing your prompt, then checking the words. This can take up to a minute.</p>
          <div className="pr-top"><div className="skeleton" style={{ height: 420 }} /><div className="skeleton" style={{ height: 220 }} /></div>
        </div>
      )}

      {v && busy !== "write" && <>
        {changed.length > 0 && (
          <div className="notice notice-brand">
            <AlertCircle size={16} />
            <span>You changed the {list(changed)} after this was written. {v.by === "person" || behind ? "Your own words were kept, so they may no longer match." : "The words may no longer match."}</span>
            <button type="button" className="btn btn-sm" onClick={() => ask("write")} disabled={busy !== ""}><RefreshCw size={15} /> Write it again</button>
          </div>
        )}
        <div className="pr-top">
          <div className="pr-prompt">
            <h3><label htmlFor="pr-text">Your prompt</label><small>The hook, the middle and the outro. Edit anything.</small></h3>
            <PromptText id="pr-text" maxLength={DETAIL_MAX} value={text} disabled={busy !== ""} aria-describedby="pr-hint" onChange={e => changeDraft(d => typeDetail(d, e.target.value))} onBlur={() => { changeDraft(settle); fit(); }} />
            <p id="pr-hint" className="pr-hint">Each paragraph becomes one preview image. The end card&apos;s picture and its words on screen are set for you. You can change its words in step 2.</p>
            {long.length > 0 && busy === "check" && <p className="pr-hint" role="status">Some lines are longer than their time. They are being shortened for you.</p>}
            {long.length > 0 && busy !== "check" && <ul className="pr-long" aria-label="Too long">{long.map(x => <li key={x}><AlertCircle size={14} /> {x}</li>)}</ul>}
            {behind && (
              <div className="notice notice-brand">
                <AlertCircle size={16} />
                <span>{text.trim() ? "This change needs to be worked into the prompt before you go on." : "The prompt is empty."}</span>
                {text.trim() && <button type="button" className="btn btn-sm btn-primary" onClick={() => ask("script")} disabled={busy !== "" || !people}>{busy === "script" ? <><Loader2 size={15} className="spin" /> Updating</> : <><RefreshCw size={15} /> Update the prompt</>}</button>}
                <button type="button" className="btn btn-sm" onClick={() => changeDraft(dropTyped)} disabled={busy !== ""}>Discard this change</button>
              </div>
            )}
            <div className="pr-add" role="group" aria-label="Add to it">
              <h3>Add to it</h3>
              <div className="ic-chips">{[...ADD, ...(c.offer.trim() ? ["Mention the offer"] : [])].filter(x => !text.includes(wish(x))).map(x => <button key={x} type="button" className="chip" onClick={() => changeDraft(d => addWish(d, x))} disabled={busy !== ""}>+ {x}</button>)}</div>
            </div>
            <div className="ic-inline">
              <button type="button" className="btn btn-sm" onClick={() => ask("write")} disabled={busy !== "" || !people}><RefreshCw size={15} /> Write it again</button>
              {draft.versionAt > 0 && <button type="button" className="btn btn-sm" onClick={() => changeDraft(undoVersion)} disabled={busy !== ""}><Undo2 size={15} /> Undo</button>}
            </div>
          </div>
          <aside className="pr-side">
            <section className="pr-sum" aria-label="Summary">
              <h3>Prompt summary</h3>
              {v.prompt.split(/\n+/).filter(p => p.trim()).map((p, i) => <p key={i}>{p}</p>)}
              {summaryOld(v) && <small>From before your last changes.</small>}
            </section>
            <Checks version={v} busy={busy} onCheck={() => { if (people) void askForPrompt("check", people); }} onFix={() => { if (people) void askForPrompt("fix", people); }} />
          </aside>
        </div>
        {c.voice !== "none" && <ScriptText draft={draft} disabled={busy !== "" || behind} onLeave={fit} />}
      </>}
    </div>
  );
}
