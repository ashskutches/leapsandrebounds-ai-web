import type { ReactNode } from "react";
import { Check } from "lucide-react";

/** One other way to start. `onUse` is given while it holds something that could be used instead of what is chosen. */
export default function Way({ title, on, wide = false, onUse, children }: { title: string; on: boolean; /** Takes the whole row. */ wide?: boolean; onUse?: () => void; children: ReactNode }) {
  return (
    <section className={`scn-way${on ? " is-on" : ""}${wide ? " is-wide" : ""}`} aria-label={title}>
      <header>
        <h4>{title}</h4>
        {on ? <span className="badge"><Check size={13} /> Chosen</span> : onUse && <button type="button" className="link" onClick={onUse}>Use this instead</button>}
      </header>
      {children}
    </section>
  );
}
