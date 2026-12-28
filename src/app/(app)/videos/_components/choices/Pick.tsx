import type { ReactNode } from "react";

/** One question with its answers side by side. Exactly one is always chosen. */
export default function Pick<T extends string | number>({ label, hint, value, items, onChange }: {
  label: string; hint?: ReactNode; value: T; items: readonly { id: T; label: ReactNode; title?: string }[]; onChange: (id: T) => void;
}) {
  return (
    <div className="chs-field" role="group" aria-label={label}>
      <h3>{label}{hint && <small>{hint}</small>}</h3>
      <div className="ic-chips">{items.map(x => <button key={x.id} type="button" className="chip" aria-pressed={value === x.id} title={x.title} onClick={() => onChange(x.id)}>{x.label}</button>)}</div>
    </div>
  );
}
