"use client";
/**
 * One tooltip for the whole app. Any element with `data-tip` shows its text on
 * hover and on keyboard focus.
 *
 * It is drawn once, fixed to the screen, so a panel that scrolls or clips its
 * contents can never cut a tooltip off. It sits above the element when there is
 * room and below when there is not, and is kept inside the window's edges.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface Shown { text: string; rect: DOMRect }
const GAP = 8, EDGE = 8;

export default function Tooltips() {
  const [shown, setShown] = useState<Shown | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tip]") : null);
    const show = (e: Event) => {
      const el = target(e);
      const text = el?.dataset.tip;
      if (el && text) setShown({ text, rect: el.getBoundingClientRect() });
    };
    const hide = (e: Event) => { if (target(e)) setShown(null); };
    const clear = () => setShown(null);
    document.addEventListener("pointerover", show);
    document.addEventListener("pointerout", hide);
    document.addEventListener("focusin", show);
    document.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", clear);
    window.addEventListener("scroll", clear, true);
    window.addEventListener("keydown", clear);
    return () => {
      document.removeEventListener("pointerover", show);
      document.removeEventListener("pointerout", hide);
      document.removeEventListener("focusin", show);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", clear);
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("keydown", clear);
    };
  }, []);

  // Measure the tooltip, then place it: above if it fits, else below; never past an edge.
  useLayoutEffect(() => {
    const el = box.current;
    if (!shown || !el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const below = shown.rect.top - h - GAP < EDGE;
    const left = Math.min(window.innerWidth - w - EDGE, Math.max(EDGE, shown.rect.left + shown.rect.width / 2 - w / 2));
    const top = below ? Math.min(window.innerHeight - h - EDGE, shown.rect.bottom + GAP) : shown.rect.top - h - GAP;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.dataset.ready = "true";
  }, [shown]);

  if (!shown) return null;
  return <div ref={box} key={shown.text} className="tooltip" role="tooltip">{shown.text}</div>;
}
