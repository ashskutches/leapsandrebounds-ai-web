"use client";
import { useState } from "react";
import { AlertCircle, Check, Loader2, Play } from "lucide-react";
import { Photo } from "../../../studio/_components/workspace/bits";
import { STEPS_OF_A_SHOT, far, going, isWhole, said, type Making, type MakingShot } from "../../making";
import { answerShot } from "../../_hooks/useMaking";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** One shot: how far it is, the clip once there is one, and the question when a person has to decide. */
export default function Shot({ shot: s, make, name, busy }: { shot: MakingShot; make: Making; name: string; busy: boolean }) {
  const whole = isWhole(make), [open, setOpen] = useState(whole);
  const asking = s.state === "asking", moving = s.kind === "moving", watching = !!s.url && moving && (open || asking);
  const working = going(make) && moving && !["waiting", "passed", "asking", "ready"].includes(s.state);
  return (
    <li className={asking ? "is-asking" : ""} aria-label={whole ? name : `Shot ${s.n}, ${name}`}>
      <div className="mk-pic"><Photo src={s.image_url} alt="" width={160} /></div>
      <div className="mk-name">
        <strong>{name} {moving && <small>{s.seconds} seconds{s.url && !s.final ? ", a small draft so far" : ""}</small>}</strong>
        {moving && <progress max={STEPS_OF_A_SHOT} value={far(s)} aria-label={`How far ${name} is`} />}
      </div>
      <div className="mk-state">
        <span>{asking ? <AlertCircle size={14} /> : working ? <Loader2 size={14} className="spin" /> : s.state === "ready" ? <Check size={14} /> : null} {said(s, make)}</span>
        {s.url && moving && !asking && <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}><Play size={13} /> {open ? "Close" : "Watch"}</button>}
      </div>
      {(watching || asking) && (
        <div className="mk-more">
          {watching ? <video src={s.url!} controls playsInline loop muted={!whole} preload="metadata" aria-label={`${name}, ${s.final ? "finished" : "draft"}`} /> : <p className="mk-hint">There is nothing to watch yet.</p>}
          {asking && (
            <div className="mk-ask" role="group" aria-label={`What to do with ${name}`}>
              <p><strong>{s.note || "It needs your answer."}</strong></p>
              <div className="ic-inline">
                {s.url && <button type="button" className="btn btn-sm" disabled={busy || going(make)} onClick={() => void answerShot(s.id, "keep")}>Use it as it is</button>}
                <button type="button" className="btn btn-sm" disabled={busy || going(make)} onClick={() => void answerShot(s.id, "again")}>Make it again, calmer</button>
                <button type="button" className="btn btn-sm" disabled={busy || going(make)} onClick={() => void answerShot(s.id, "still")}>{whole ? "Use the images instead" : "Use the image instead"}</button>
              </div>
              <p className="mk-hint">{going(make) ? "You can answer when what is being made is finished." : `Making it again is paid for, inside the price you approved. ${whole ? "The images with a slow zoom are free." : "The image with a slow zoom is free."}${s.by ? ` The draft can be finished until ${day(s.by)}.` : ""}`}</p>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
