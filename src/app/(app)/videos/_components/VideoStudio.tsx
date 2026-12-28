"use client";
/**
 * Video Studio: the heading, the stepper, a card for each step, and the open
 * step's panel under them. The open step is in the address (?step=prompt), so
 * refresh, Back and a shared link all keep the person's place.
 */
import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { STEPS, stepIndex } from "../steps";
import StepCards from "./StepCards";
import StepPanel from "./StepPanel";
import Stepper from "./Stepper";

export default function VideoStudio() {
  const current = stepIndex(useSearchParams().get("step"));
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  const open = (index: number) => {
    const step = STEPS[index];
    if (step && index !== current) window.history.pushState(null, "", `?step=${step.id}`);
  };
  // Back and Next change what is under the button, so focus goes to the new step's heading.
  const walk = (index: number) => { moveFocus.current = true; open(index); };

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [current]);

  return (
    <div className="vs">
      <header className="vs-head">
        <h1>Video Studio</h1>
        <p>From an idea to a finished video, one step at a time.</p>
      </header>
      <Stepper current={current} onOpen={open} />
      <StepCards current={current} onOpen={open} />
      <StepPanel current={current} headingRef={heading} onWalk={walk} />
    </div>
  );
}
