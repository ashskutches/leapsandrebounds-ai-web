"use client";
/** The prompt: written from the choices until somebody edits it, with the rebounder's lock shown below it. */
import { useState, type ReactNode } from "react";
import { Loader2, Lock, RefreshCw, Wand2 } from "lucide-react";
import type { StudioForm } from "../../_hooks/useStudioForm";

export default function PromptSection({ f, children }: { f: StudioForm; /** The research direction, when there is one. */ children?: ReactNode }) {
  const { s, set, busy, compose, lock } = f;
  const [showFull, setShowFull] = useState(false);
  return (
    <>
        <textarea className="input ic-prompt" rows={7} maxLength={6000} value={s.scene} onChange={e => set({ scene: e.target.value, sceneEdited: true })} placeholder="Writing your prompt…" aria-label="Prompt" />
        <div className="ic-inline">
          <button type="button" className="btn btn-sm" onClick={() => void compose(true)} disabled={busy === "compose"}>{busy === "compose" ? <Loader2 size={15} className="spin" /> : <Wand2 size={15} />} Reword</button>
          <button type="button" className="btn btn-sm" onClick={() => void compose(false)} disabled={busy === "compose"}><RefreshCw size={15} /> Reset</button>
        </div>
        {children}
      {s.pick && <div className={`ic-lock${lock ? " is-set" : ""}`}>
          <Lock size={16} />
          <div>
            <strong>{lock ? `Rebounder locked to ${lock.references} photo${lock.references === 1 ? "" : "s"}` : "The rebounder is locked"}</strong>
            <p>Legs, frame, mat and wordmark are added by the system and cannot be changed by this prompt.</p>
            {lock && <button type="button" className="link" onClick={() => setShowFull(v => !v)}>{showFull ? "Hide" : "Show"} the full prompt</button>}
            {lock && showFull && <pre>{lock.prompt}</pre>}
          </div>
        </div>}
    </>
  );
}

export const promptStatus = (f: StudioForm) => (f.s.sceneEdited ? "Edited by you" : f.reworded ? "Reworded for you" : "Written for you");
