"use client";
import { Check } from "lucide-react";
import { STEPS } from "../steps";

/** The whole path in one bar. On a narrow page only the open step shows its name, on a phone none does; screen readers always hear it. */
export default function Stepper({ current, last, onOpen }: { current: number; last: number; onOpen: (index: number) => void }) {
  return (
    <nav className="vs-stepper" aria-label="Video steps">
      <ol>
        {STEPS.map((s, i) => (
          <li key={s.id} className={i < current ? "is-done" : i === current ? "is-current" : undefined}>
            <button type="button" disabled={i > last} aria-current={i === current ? "step" : undefined} onClick={() => onOpen(i)}>
              <span className="vs-n">{i < current ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
              <span className="vs-stepper-label">{s.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
