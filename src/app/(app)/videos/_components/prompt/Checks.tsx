"use client";
import { AlertCircle, Loader2 } from "lucide-react";
import { inPlaces } from "../../detail";
import type { CheckId, Version } from "../../prompt";

const NAMES: Record<CheckId, string> = { length: "Fits the seconds", voice: "Sounds like the brand", claims: "No unsupported claims" };

/** Only what needs a look, and a way to check words that nobody has checked. When all is well there is nothing to say. */
export default function Checks({ version, busy, onCheck }: { version: Version; busy: string; onCheck: () => void }) {
  const open = version.checks.some(c => c.ok === null), bad = version.checks.filter(c => c.ok === false);
  if (!open && !bad.length) return null;
  return (
    <section className="pr-checks" aria-label="Quick checks">
      {bad.map(c => <p key={c.id}><AlertCircle size={14} /> <strong>{NAMES[c.id]}:</strong> {c.note ? inPlaces(c.note) : "needs a look."}</p>)}
      {open && <div className="ic-inline"><button type="button" className="btn btn-sm" onClick={onCheck} disabled={busy !== ""}>{busy === "check" ? <><Loader2 size={15} className="spin" /> Checking</> : "Check the words"}</button><small>Not checked since the last change.</small></div>}
    </section>
  );
}
