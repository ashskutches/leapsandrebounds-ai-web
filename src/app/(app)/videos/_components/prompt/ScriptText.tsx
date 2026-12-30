"use client";
import { useState } from "react";
import { scriptOf, typeScriptLines } from "../../detail";
import { changeDraft } from "../../_hooks/useVideoDraft";
import { versionOf } from "../../prompt";
import type { VideoDraft } from "../../draft";

/** The words the voice says, alone. The same words as in the prompt above, so a change in one is a change in both. */
export default function ScriptText({ draft, disabled, onLeave }: { draft: VideoDraft; disabled: boolean; onLeave: () => void }) {
  const beats = versionOf(draft)!.beats;
  /** While somebody types: their text as it is, and the lines from before, which say what part each line belongs to. */
  const [open, setOpen] = useState<{ text: string; before: string[] } | null>(null);
  const start = () => ({ text: scriptOf(beats), before: beats.map(b => b.says) });
  const type = (text: string) => { const before = (open ?? start()).before; setOpen({ text, before }); changeDraft(d => typeScriptLines(d, text, before)); };
  return (
    <section className="pr-script" aria-label="Script">
      <h3><label htmlFor="pr-script">Your script</label><small>What the voice says, one line for each moment. Edit it here or in the prompt above.</small></h3>
      <textarea id="pr-script" className="input" rows={6} maxLength={1800} value={open?.text ?? scriptOf(beats)} disabled={disabled} placeholder="Nobody speaks yet. Type what the voice should say." onFocus={() => setOpen(start())} onBlur={() => { setOpen(null); onLeave(); }} onChange={e => type(e.target.value)} />
    </section>
  );
}
