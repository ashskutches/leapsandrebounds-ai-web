"use client";
import { AlertCircle, Check, CircleDashed, Loader2 } from "lucide-react";
import { inPlaces } from "../../detail";
import type { CheckId, Version } from "../../prompt";

const NAMES: Record<CheckId, string> = { length: "Fits the seconds", voice: "Sounds like the brand", claims: "No unsupported claims" };

/** The quick checks. One nobody has looked at says so, and is never shown as passed. */
export default function Checks({ version, busy, onCheck }: { version: Version; busy: string; onCheck: () => void }) {
  const open = version.checks.some(c => c.ok === null), bad = version.checks.filter(c => c.ok === false && c.note);
  return (
    <div className="pr-checks">
      <ul aria-label="Quick checks">
        {version.checks.map(c => (
          <li key={c.id} className={`badge ${c.ok ? "badge-ok" : c.ok === false ? "badge-warn" : ""}`}>
            {c.ok ? <Check size={13} /> : c.ok === false ? <AlertCircle size={13} /> : <CircleDashed size={13} />} {NAMES[c.id]}{c.ok === false ? ": needs a look" : c.ok === null ? ": not checked" : ""}
          </li>
        ))}
        {open && <li><button type="button" className="btn btn-sm" onClick={onCheck} disabled={busy !== ""}>{busy === "check" ? <><Loader2 size={15} className="spin" /> Checking</> : "Check the words"}</button></li>}
      </ul>
      {bad.map(c => <p key={c.id}><strong>{NAMES[c.id]}:</strong> {inPlaces(c.note)}</p>)}
    </div>
  );
}
