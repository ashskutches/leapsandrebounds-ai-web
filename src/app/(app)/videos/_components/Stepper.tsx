"use client";
import { Check } from "lucide-react";
import { STEPS } from "../steps";

/** The eight steps in one line, joined up. They are the way between steps too: the ones already passed show a tick, and the ones not open yet cannot be pressed. */
export default function Stepper({ current, last, onOpen }: { current: number; last: number; onOpen: (index: number) => void }) {
  return (
    <ol className="vs-steps" aria-label="Video steps">
      {STEPS.map((s, i) => {
        const on = i === current;
        return (
          <li key={s.id} className={on ? "is-current" : i < current ? "is-done" : undefined}>
            <button type="button" className="vs-step" disabled={i > last} aria-current={on ? "step" : undefined} data-tip={on ? undefined : s.blurb} onClick={() => onOpen(i)}>
              <span className="vs-n">{i < current ? <Check size={14} strokeWidth={3} aria-label="Done" /> : i + 1}</span>
              <strong>{s.label}</strong>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
