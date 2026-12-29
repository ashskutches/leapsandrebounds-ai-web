"use client";
import type { ReactNode, Ref } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { STEPS } from "../steps";

/** The open step's work area: its heading, its own screen, and the way back and on. `note` says what is chosen, or what is missing. */
export default function StepPanel({ current, last, headingRef, onWalk, note, go, skip, children }: {
  /** Another way on, past a step that is not needed. */ skip?: { label: string; to: number } | undefined;
  /** The button that leads on, when it says something else than usual. */ go?: string | undefined;
  current: number; last: number; headingRef: Ref<HTMLHeadingElement>; onWalk: (index: number) => void; note: string; children: ReactNode;
}) {
  const step = STEPS[current]!, next = STEPS[current + 1];
  return (
    <section className="vs-panel" aria-labelledby="vs-panel-title">
      <header>
        <span>Step {current + 1} of {STEPS.length}</span>
        <h2 id="vs-panel-title" ref={headingRef} tabIndex={-1}>{step.title}</h2>
        <p>{step.intro}</p>
      </header>
      <div className="vs-panel-body">{children}</div>
      <footer>
        {current > 0 && <button type="button" className="btn" onClick={() => onWalk(current - 1)}><ArrowLeft size={16} /> Back</button>}
        <p className="vs-note" role="status">{note}</p>
        {skip && <button type="button" className="btn" onClick={() => onWalk(skip.to)}>{skip.label}</button>}
        {next && <button type="button" className="btn btn-primary" disabled={current >= last} onClick={() => onWalk(current + 1)}>{go ?? step.go ?? `Next: ${next.label}`} <ArrowRight size={16} /></button>}
      </footer>
    </section>
  );
}
