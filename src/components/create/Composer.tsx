"use client";
/**
 * The left side: one idea, a short list of what is already chosen, and Generate.
 * Opening a row shows that one choice in place of the list, with the picture
 * still in view. Nothing has to be opened to make an image.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";

export interface Part {
  id: string; label: string;
  /** What is chosen now, in a few words. */
  value: string;
  /** A small picture of the choice. */
  mark?: ReactNode;
  /** Kept under "More options". */
  extra?: boolean;
  body: ReactNode;
}

export default function Composer({ idea, onIdea, placeholder, parts, part, setPart, children }: {
  idea: string; onIdea: (idea: string) => void; placeholder: string; parts: Part[];
  /** The id of the open choice, or empty for the list. */
  part: string; setPart: (id: string) => void;
  /** Notes and Generate, always in view. */
  children: ReactNode;
}) {
  const open = parts.find(p => p.id === part) ?? null;
  const side = useRef<HTMLElement>(null);
  const was = useRef<string | null>(null);
  // Focus follows: into the choice when it opens, back to its row when it closes.
  useEffect(() => {
    const id = open?.id ?? null;
    if (was.current === id) return;
    const target = id ? `[data-panel="${id}"] .ws-back` : `[data-row="${was.current}"]`;
    was.current = id;
    side.current?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }, [open?.id]);

  const row = (p: Part) => (
    <button key={p.id} type="button" className="ws-row" data-row={p.id} data-tour={p.id} onClick={() => setPart(p.id)}>
      {p.mark && <span className="ws-mark" aria-hidden="true">{p.mark}</span>}
      <span className="ws-row-text"><span className="ws-row-label">{p.label}</span> <span className="ws-row-value">{p.value}</span></span>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
  const extras = parts.filter(p => p.extra);
  return (
    <aside ref={side} className="ws-side" aria-label="What to make" onKeyDown={e => { if (e.key === "Escape" && open && !e.defaultPrevented) setPart(""); }}>
      <div className="ws-scroll" hidden={!!open}>
        <section className="ws-sec" data-tour="idea">
          <label htmlFor="ws-idea">What do you want to make?</label>
          <textarea id="ws-idea" className="input" rows={3} value={idea} maxLength={600} onChange={e => onIdea(e.target.value)} placeholder={placeholder} />
          <small>Optional. Leave it empty and a scene is written for you.</small>
        </section>
        <div className="ws-rows">{parts.filter(p => !p.extra).map(row)}</div>
        <details className="ws-more" data-tour="more">
          <summary>More options</summary>
          <div className="ws-rows">{extras.map(row)}</div>
        </details>
      </div>
      {/* All stay in the page, so a half-typed description is still there on coming back. */}
      {parts.map(p => (
        <section key={p.id} className="ws-scroll ws-drill" data-panel={p.id} hidden={open?.id !== p.id}>
          <header><button type="button" className="ws-back" onClick={() => setPart("")} aria-label={`Back from ${p.label}`}><ArrowLeft size={18} /></button><h2>{p.label}</h2></header>
          <div className="ws-acc-body">{p.body}</div>
        </section>
      ))}
      {children}
    </aside>
  );
}
