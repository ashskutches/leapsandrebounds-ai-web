"use client";
import type { Ref } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { STEPS } from "../steps";

/** The open step's work area. Each step's own screen goes in `vs-panel-body` as it is built. */
export default function StepPanel({ current, headingRef, onWalk }: { current: number; headingRef: Ref<HTMLHeadingElement>; onWalk: (index: number) => void }) {
  const step = STEPS[current]!, next = STEPS[current + 1];
  return (
    <section className="vs-panel" aria-labelledby="vs-panel-title">
      <header>
        <span>Step {current + 1} of {STEPS.length}</span>
        <h2 id="vs-panel-title" ref={headingRef} tabIndex={-1}>{step.title}</h2>
        <p>{step.intro}</p>
      </header>
      <div className="vs-panel-body"><div className="empty">This step is not ready yet.</div></div>
      <footer>
        {current > 0 && <button type="button" className="btn" onClick={() => onWalk(current - 1)}><ArrowLeft size={16} /> Back</button>}
        <span className="grow" />
        {next && <button type="button" className="btn btn-primary" onClick={() => onWalk(current + 1)}>Next: {next.label} <ArrowRight size={16} /></button>}
      </footer>
    </section>
  );
}
