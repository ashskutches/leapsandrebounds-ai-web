"use client";
/** The person's own script, if they have one. It goes with whichever scenario is chosen, and step 3 is written from it. */
import { SCRIPT_MAX, typeScript } from "../../choices";
import type { VideoDraft } from "../../draft";
import { countWords, speakingSeconds } from "../../prompt";
import { changeDraft } from "../../_hooks/useVideoDraft";

export default function OwnScript({ draft }: { draft: VideoDraft }) {
  const { script = "", length } = draft.choices, words = countWords(script), seconds = speakingSeconds(script);
  return (
    <section className="scn-script" aria-label="Your script">
      <h3><label htmlFor="scn-script">Your script</label><small>Optional</small></h3>
      <textarea id="scn-script" className="input" rows={4} maxLength={SCRIPT_MAX} value={script} aria-describedby="scn-script-note"
        onChange={e => changeDraft(d => ({ ...d, choices: typeScript(d.choices, e.target.value) }))}
        placeholder="Type or paste what should be said or shown. Leave it empty to have one written for you." />
      <p id="scn-script-note">{!words ? "It goes with the scenario you choose, and your prompt is written from it."
        : `${words} ${words === 1 ? "word" : "words"}, about ${seconds} ${seconds === 1 ? "second" : "seconds"} when spoken.${seconds > length ? ` Your video is ${length} seconds, so it will be shortened. You can choose a longer one in the next step.` : ""}`}</p>
    </section>
  );
}
