"use client";
/** The script comes first: the prompt, the people, the places and the pictures are all made from it. */
import { AlertCircle, Loader2, Sparkles, Undo2 } from "lucide-react";
import { LENGTHS, SCRIPT_MAX, spokenWords, typeScript, type Kind } from "../../choices";
import { needsScript, type VideoDraft } from "../../draft";
import { askForScript, scriptBack, useScriptWork } from "../../_hooks/usePromptWork";
import { changeDraft } from "../../_hooks/useVideoDraft";

const EXAMPLE: Record<Kind, string> = {
  product: "e.g. Ten quiet minutes before the house wakes up. She steps on, bounces softly, and smiles at the kettle.",
  talk: "e.g.\nMia: You look awake for a Monday.\nSam: Ten minutes on the rebounder. That is all.\nMia: Can I try?",
  story: "e.g.\nA doctor's office. Sam says the stairs feel hard lately.\nDoctor: Try to move a little every day. Something gentle.\nA month later, at home. Sam bounces softly on the rebounder and looks at the stairs.",
  seasonal: "e.g. Christmas morning. The lights are on, the kids still sleep, and she takes ten minutes for herself.",
  logo: "",
  free: "e.g. A boy and his grandfather fly a kite in the park. The wind drops, they laugh, and try again.",
};

export default function OwnScript({ draft }: { draft: VideoDraft }) {
  const { script = "", length, kind = "product" } = draft.choices, words = spokenWords(script), { busy, error, before } = useScriptWork();
  const longest = LENGTHS.at(-1)!, idea = script.trim() || (draft.start === "research" ? draft.research?.text ?? "" : "");
  return (
    <section className="scn-script" aria-label="Your script">
      <h3><label htmlFor="scn-script">Your script</label><small>{needsScript(draft) ? "Required. Everything after this is made from it." : "Everything after this is made from it."}</small></h3>
      <textarea id="scn-script" className="input" rows={6} maxLength={SCRIPT_MAX} value={script} disabled={busy} aria-describedby="scn-script-note" aria-required={needsScript(draft)}
        onChange={e => changeDraft(d => ({ ...d, choices: typeScript(d.choices, e.target.value) }))} placeholder={EXAMPLE[kind]} />
      <div className="scn-script-row">
        <button type="button" className="btn btn-sm" disabled={busy || idea.trim().length < 3} onClick={() => void askForScript(idea)}>{busy ? <><Loader2 size={15} className="spin" /> Writing</> : <><Sparkles size={15} /> Write it for me</>}</button>
        {before !== null && !busy && <button type="button" className="btn btn-sm" onClick={scriptBack}><Undo2 size={15} /> Undo</button>}
        <p id="scn-script-note" role="status">{busy ? "Writing your script. This takes a few seconds."
          : !script.trim() ? "Type a few words about your idea and let it be written, or paste your own. For a conversation, start each line with who speaks, such as Sam:"
          : `About ${words} spoken ${words === 1 ? "word" : "words"}. The video is ${length} seconds.${words / 2.5 > longest ? ` That is more than ${longest} seconds can hold, so it will be shortened.` : ""}`}</p>
      </div>
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
    </section>
  );
}
