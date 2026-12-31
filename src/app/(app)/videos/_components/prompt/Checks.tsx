"use client";
import { AlertCircle, Info, Loader2, Wand2 } from "lucide-react";
import { inPlaces } from "../../detail";
import type { CheckId, Version } from "../../prompt";

const NAMES: Record<CheckId, string> = { length: "Fits the seconds", voice: "Sounds like the brand", claims: "No unsupported claims", script: "Follows your script" };

/** Only what needs a look, and a way to check words that nobody has checked. When all is well there is nothing to say. */
export default function Checks({ version, busy, onCheck, onFix }: { version: Version; busy: string; onCheck: () => void; onFix: () => void }) {
  const open = version.checks.some(c => c.ok === null), bad = version.checks.filter(c => c.ok === false), known = version.checks.filter(c => c.ok && c.note);
  if (!open && !bad.length && !known.length) return null;
  return (
    <section className="pr-checks" aria-label="Quick checks">
      {bad.map(c => <p key={c.id}><AlertCircle size={14} /> <strong>{NAMES[c.id]}:</strong> {c.note ? inPlaces(c.note) : "needs a look."}</p>)}
      {known.map(c => <p key={c.id}><Info size={14} /> <span>{inPlaces(c.note)}</span></p>)}
      {bad.length > 0 && <div className="ic-inline"><button type="button" className="btn btn-sm btn-primary" onClick={onFix} disabled={busy !== ""}>{busy === "fix" ? <><Loader2 size={15} className="spin" /> Fixing it</> : <><Wand2 size={15} /> Fix it for me</>}</button></div>}
      {open && <div className="ic-inline"><button type="button" className="btn btn-sm" onClick={onCheck} disabled={busy !== ""}>{busy === "check" ? <><Loader2 size={15} className="spin" /> Checking</> : "Check the words"}</button><small>Not checked since the last change.</small></div>}
    </section>
  );
}
