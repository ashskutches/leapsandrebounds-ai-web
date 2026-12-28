"use client";
/**
 * Video Studio: the heading, the stepper, a card for each step, and the open
 * step's panel under them. The open step is in the address (?step=prompt), so
 * refresh, Back and a shared link all keep the person's place.
 */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TTL, invalidate, useCached } from "@/app/lib/api";
import type { Avatar } from "../../studio/lib";
import { missing } from "../choices";
import { colorOf, reach, scenarioMissing, scenarioName, summary } from "../draft";
import { MADE, NUMBERS, notMade, previewsMissing } from "../previews";
import { needsWriting, promptInput, promptMissing, versionOf } from "../prompt";
import { STEPS, stepIndex } from "../steps";
import { makePreviews, useFollowPreviews } from "../_hooks/usePreviewWork";
import { askForPrompt, usePromptWork } from "../_hooks/usePromptWork";
import { readDraft, useVideoDraft } from "../_hooks/useVideoDraft";
import ChoicesStep from "./choices/ChoicesStep";
import PreviewsStep from "./previews/PreviewsStep";
import PromptStep from "./prompt/PromptStep";
import ScenarioStep from "./scenario/ScenarioStep";
import StepCards from "./StepCards";
import StepPanel from "./StepPanel";
import Stepper from "./Stepper";

export default function VideoStudio() {
  const draft = useVideoDraft();
  const asked = stepIndex(useSearchParams().get("step"));
  const last = reach(draft, STEPS.length);
  const current = Math.min(asked, last);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  // A link to a step that is not open yet lands on the first one, and stays there when a scenario is chosen.
  useEffect(() => {
    if (asked > reach(readDraft(), STEPS.length)) window.history.replaceState(null, "", `?step=${STEPS[0]!.id}`);
  }, [asked, last]);

  const open = (index: number) => {
    const step = STEPS[index];
    if (step && index !== current && index <= last) window.history.pushState(null, "", `?step=${step.id}`);
  };

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [current]);

  const saved = useCached<{ avatars: Avatar[]; suggestions?: string[] }>("/admin/studio/avatars", TTL.list);
  // Added on this page. The stored list is dropped, so the next visit reads the new one.
  const [added, setAdded] = useState<Avatar[]>([]);
  const people = saved.data && [...added.filter(a => !saved.data!.avatars.some(x => x.id === a.id)), ...saved.data.avatars];
  const addPerson = (a: Avatar) => { invalidate("/admin/studio/avatars"); setAdded(x => [a, ...x]); };

  const { busy } = usePromptWork();
  const input = people ? promptInput(draft, colorOf(draft), people) : null;
  const toWrite = needsWriting(draft, input), toMake = notMade(draft).length === MADE && !draft.previews.job;
  useFollowPreviews(draft.previews.job?.id);
  // Back and Next change what is under the button, so focus goes to the new step's heading.
  const walk = (index: number) => {
    moveFocus.current = true; open(index);
    if (current === 1 && index === 2 && toWrite && people) void askForPrompt("write", people);
    if (current === 2 && index === 3 && toMake && people) void makePreviews(NUMBERS, people);
  };

  const chosen = scenarioName(draft);
  const look = versionOf(draft)?.checks.filter(c => c.ok === false).length ?? 0;
  const promptNote = busy ? "Working on the words" : promptMissing(draft) ?? (look ? `Ready, but ${look === 1 ? "one check needs" : `${look} checks need`} a look` : "Ready for the previews");
  const note = current === 0 ? scenarioMissing(draft) ?? `Chosen: ${chosen}` : current === 1 ? missing(draft.choices) ?? `${chosen}. ${summary(draft, people ?? [])}` : current === 2 ? promptNote
    : current === 3 ? previewsMissing(draft, input) ?? (draft.previews.marks.length ? `${draft.previews.marks.length} marked` : "Ready for your decision") : "";
  // What is open here may still be held back by something on this step: words being written, or pictures that no longer match.
  const held = (current === 2 && !!busy) || (current === 3 && !!previewsMissing(draft, input));
  const go = current === 1 && !toWrite ? "Next: Prompt" : current === 2 && !toMake ? "Next: Previews" : undefined;
  return (
    <div className="vs">
      <header className="vs-head">
        <h1>Video Studio</h1>
        <p>From an idea to a finished video, one step at a time.</p>
      </header>
      <Stepper current={current} last={last} onOpen={open} />
      <StepCards current={current} last={last} onOpen={open} />
      <StepPanel current={current} last={held ? current : last} headingRef={heading} onWalk={walk} note={note} go={go}>
        {current === 0 ? <ScenarioStep draft={draft} people={people} />
          : current === 1 ? <ChoicesStep draft={draft} people={people} suggestions={saved.data?.suggestions ?? []} peopleError={saved.error} onAdded={addPerson} />
          : current === 2 ? <PromptStep draft={draft} people={people} />
          : current === 3 ? <PreviewsStep draft={draft} people={people} />
          : <div className="empty">This step is not ready yet.</div>}
      </StepPanel>
    </div>
  );
}
