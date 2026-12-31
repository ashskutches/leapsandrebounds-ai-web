"use client";
import type { ReactNode, Ref } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Step } from "../steps";

/** The open step's work area: its heading, its own screen, and the way back and on. `note` says what is chosen, or what is missing. */
export default function StepPanel({ steps, current, last, headingRef, onWalk, note, go, children }: {
  /** The button that leads on, when it says something else than usual. */ go?: string | undefined;
  steps: readonly Step[]; current: number; last: number; headingRef: Ref<HTMLHeadingElement>; onWalk: (index: number) => void; note: string; children: ReactNode;
}) {
  const step = steps[current]!, next = steps[current + 1];
  return (
    <section className="vs-panel" aria-labelledby="vs-panel-title">
      <header className={step.bare ? "sr-only" : undefined}>
        <span className="sr-only">Step {current + 1} of {steps.length}</span>
        <h2 id="vs-panel-title" ref={headingRef} tabIndex={-1}>{step.title}</h2>
        {step.intro && <p>{step.intro}</p>}
      </header>
      <div className="vs-panel-body">{children}</div>
      <footer>
        {current > 0 && <button type="button" className="btn" onClick={() => onWalk(current - 1)}><ArrowLeft size={16} /> Back</button>}
        <p className="vs-note" role="status">{note}</p>
        {next && <button type="button" className="btn btn-primary" disabled={current >= last} onClick={() => onWalk(current + 1)}>{go ?? step.go ?? `Next: ${next.label}`} <ArrowRight size={16} /></button>}
      </footer>
    </section>
  );
}
