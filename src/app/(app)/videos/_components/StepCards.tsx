"use client";
import { useEffect, useRef } from "react";
import { Clapperboard, Download, Images, LayoutGrid, PenLine, Scissors, SlidersHorizontal, ThumbsUp, type LucideIcon } from "lucide-react";
import { STEPS, type StepId } from "../steps";

const ICONS: Record<StepId, LucideIcon> = {
  scenario: Images, choices: SlidersHorizontal, prompt: PenLine, previews: LayoutGrid,
  decision: ThumbsUp, video: Clapperboard, edit: Scissors, export: Download,
};

/** One card for each step. The open one is large and says what happens there; the rest shrink so all eight fit. */
export default function StepCards({ current, onOpen }: { current: number; onOpen: (index: number) => void }) {
  const row = useRef<HTMLUListElement>(null);

  // Where the cards do not all fit, the row scrolls: keep the open card in the middle of it.
  useEffect(() => {
    const el = row.current, card = el?.children[current] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2 });
  }, [current]);

  return (
    <ul className="vs-cards" ref={row} aria-label="What each step does">
      {STEPS.map((s, i) => {
        const Icon = ICONS[s.id], on = i === current;
        return (
          <li key={s.id} className={on ? "is-current" : undefined}>
            <button type="button" className="vs-card" aria-current={on ? "step" : undefined} data-tip={on ? undefined : s.blurb} onClick={() => onOpen(i)}>
              <span className="vs-art" aria-hidden="true"><Icon size={on ? 44 : 24} strokeWidth={1.75} /></span>
              <span className="vs-n">{i + 1}</span>
              <span className="vs-card-text"><strong>{s.label}</strong>{on && <small>{s.blurb}</small>}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
