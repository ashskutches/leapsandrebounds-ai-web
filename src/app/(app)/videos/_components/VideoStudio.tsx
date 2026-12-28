"use client";
/**
 * Video Studio: the heading, the stepper, a card for each step, and the open
 * step's panel under them. The open step is in the address (?step=prompt), so
 * refresh, Back and a shared link all keep the person's place.
 */
import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { reach, scenarioName } from "../draft";
import { STEPS, stepIndex } from "../steps";
import { readDraft, useVideoDraft } from "../_hooks/useVideoDraft";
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
  // Back and Next change what is under the button, so focus goes to the new step's heading.
  const walk = (index: number) => { moveFocus.current = true; open(index); };

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [current]);

  const chosen = scenarioName(draft);
  return (
    <div className="vs">
      <header className="vs-head">
        <h1>Video Studio</h1>
        <p>From an idea to a finished video, one step at a time.</p>
      </header>
      <Stepper current={current} last={last} onOpen={open} />
      <StepCards current={current} last={last} onOpen={open} />
      <StepPanel current={current} last={last} headingRef={heading} onWalk={walk} note={current > 0 ? "" : chosen ? `Chosen: ${chosen}` : "Choose a scenario to continue"}>
        {current === 0 ? <ScenarioStep draft={draft} /> : <div className="empty">This step is not ready yet.</div>}
      </StepPanel>
    </div>
  );
}
