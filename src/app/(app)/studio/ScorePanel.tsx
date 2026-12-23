"use client";
/**
 * The small explainers of Image Studio: the confidence score, the product
 * check, and the info tip beside a label.
 *
 * Both numbers on this page are easy to misread, so each one says what it is
 * where it is shown. The product check compares the rebounder with its
 * reference photos. The confidence score is a judgement of the content, not a
 * forecast: nothing here has seen how past posts did, so it never shows a view
 * or like count.
 */
import { useEffect, useRef, useState } from "react";
import { Info, Loader2, RefreshCw, ShieldCheck, Wand2 } from "lucide-react";

export interface Suggestion { id: string; field: string; problem: string; change: string; gain: number }
export interface Score {
  score: number;
  band: "low" | "fair" | "good" | "strong";
  reach: "below" | "typical" | "above";
  summary: string;
  strengths: string[];
  factors: { id: string; score: number; note: string }[];
  suggestions: Suggestion[];
  model: string;
}
export interface Factor { id: string; label: string; help: string }

/** An info mark that explains the thing beside it, on hover and on keyboard focus. */
export function Tip({ text, side }: { text: string; side?: "bottom" | "right" }) {
  return <span className="tip" tabIndex={0} role="note" aria-label={text} data-tip={text} data-tip-side={side}><Info size={14} /></span>;
}

/** Close a popover on Escape or a click outside it. */
export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("pointerdown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open, close]);
  return ref;
}

/**
 * The product check badge. Click it to see what the check is and what it found.
 * The check is automatic and can be wrong, so the text says to look as well.
 */
export function ProductCheck({ score, verdict, issues, align = "left" }: {
  score: number | null; verdict: string | null; issues?: string[] | null; align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  if (score === null) return null;
  const pass = verdict === "pass";
  return (
    <div className="pop" ref={ref}>
      <button type="button" className={`badge ${pass ? "badge-ok" : "badge-warn"}`} aria-expanded={open} onClick={() => setOpen(o => !o)}
        data-tip={open ? undefined : "What is this? Click to see."}>
        <ShieldCheck size={13} /> Product check {score}/100
      </button>
      {open && (
        <div className="pop-panel" role="dialog" aria-label="Product check" style={{ bottom: "calc(100% + 8px)", [align]: 0, width: 300 }}>
          <h4>Product check: {score} out of 100</h4>
          <p>An automatic comparison of the rebounder in this image with its reference photos: legs, frame, mat, colour and wordmark.</p>
          <p style={{ marginTop: 6 }}>{pass ? "It passed. Still look at the legs and the wordmark yourself before you publish." : "It did not pass. Compare the rebounder with the reference photos, or generate again."}</p>
          {issues && issues.length > 0 && (
            <>
              <h4 style={{ marginTop: 10 }}>What it noticed</h4>
              <ul>{issues.slice(0, 4).map(i => <li key={i}>{i}</li>)}</ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const BAND_LABEL: Record<Score["band"], string> = { strong: "Strong", good: "Good", fair: "Fair", low: "Needs work" };
const REACH_LABEL: Record<Score["reach"], string> = {
  above: "Likely above a typical post",
  typical: "About a typical post",
  below: "Likely below a typical post",
};
const FIELD_LABEL: Record<string, string> = {
  headline: "Headline", subline: "Supporting line", cta: "Button", title: "Title", description: "Description",
  keywords: "SEO keywords", hashtags: "Hashtags", image: "Image",
};

function Ring({ value, band }: { value: number; band: Score["band"] }) {
  const r = 36, c = 2 * Math.PI * r;
  return (
    <div className="sc-ring" data-band={band} role="img" aria-label={`Confidence ${value} out of 100`}>
      <svg viewBox="0 0 84 84"><circle className="sc-track" cx="42" cy="42" r={r} /><circle className="sc-value" cx="42" cy="42" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} /></svg>
      <strong>{value}</strong>
    </div>
  );
}

export function ScorePanel({ score, previous, factors, busy, applying, onScore, onApply, onApplyAll }: {
  score: Score | null;
  /** The score before the last change, to show whether it moved. */
  previous: number | null;
  factors: Factor[];
  busy: boolean;
  /** The id of the suggestion being carried out, if any. */
  applying: string | null;
  onScore: () => void;
  onApply: (s: Suggestion) => void;
  /** Carry out every suggestion in one go. */
  onApplyAll: () => void;
}) {
  if (!score) {
    return (
      <div className="sc sc-empty">
        <div className="sc-head">
          <h4>Confidence score <Tip text="A judgement of how likely this is to earn attention, from the image and the words together. It is an estimate of the content, not a forecast from your past posts." /></h4>
          <p>{busy ? "Looking at the image and the words together. About ten seconds." : "See how strong this is before you publish, and what would make it stronger."}</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={onScore} disabled={busy}>
          {busy ? <><Loader2 size={15} className="spin" /> Scoring</> : "Score this"}
        </button>
      </div>
    );
  }
  const moved = previous !== null && previous !== score.score ? score.score - previous : null;
  return (
    <div className="sc" aria-busy={busy}>
      <div className="sc-top">
        <Ring value={score.score} band={score.band} />
        <div className="sc-head">
          <h4>
            Confidence: {BAND_LABEL[score.band]}
            <Tip text="A judgement of the content against marketing practice, made from the image and the words together. It has not seen your past posts, so it is not a forecast and shows no view or like counts." />
            {moved !== null && <span className="sc-gain" style={moved < 0 ? { color: "var(--bad)", background: "var(--bad-soft)", borderColor: "var(--bad-line)" } : undefined}>{moved > 0 ? `up ${moved}` : `down ${Math.abs(moved)}`}</span>}
          </h4>
          <p>{score.summary}</p>
          <div className="sc-meta"><span className="tag">{REACH_LABEL[score.reach]}</span></div>
        </div>
      </div>

      {score.suggestions.length > 0 ? (
        <div className="sc-sugs">
          <div className="sc-sugs-head">
            <div>
              <h5>{score.suggestions.length} way{score.suggestions.length === 1 ? "" : "s"} to raise it</h5>
              <small>Worth about +{Math.min(100 - score.score, score.suggestions.reduce((n, x) => n + x.gain, 0))} together</small>
            </div>
            <button type="button" className="btn btn-primary" onClick={onApplyAll} disabled={busy || applying !== null}
              data-tip={score.suggestions.some(x => x.field === "image") ? "Rewrites the words and makes one new image with the changes, then scores again. One paid generation." : "Rewrites the words for you, then scores again."}>
              {applying === "all" ? <><Loader2 size={16} className="spin" /> Applying all</> : <><Wand2 size={16} /> Apply all</>}
            </button>
          </div>
          {score.suggestions.map(sg => (
            <div key={sg.id} className="sc-sug">
              <strong>{FIELD_LABEL[sg.field] ?? sg.field}</strong>
              <p title={sg.problem}>{sg.change}</p>
              <span className="sc-gain">+{sg.gain}</span>
              <button type="button" className="link" onClick={() => onApply(sg)} disabled={busy || applying !== null}
                data-tip={sg.field === "image" ? "Makes a new image with only this change. A paid generation." : "Rewrites only this, then scores again."} data-tip-side="left">
                {applying === sg.id ? <Loader2 size={14} className="spin" /> : "Apply"}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="ic-note">No changes suggested. This is ready to publish as it is.</p>
      )}

      <details className="sc-more">
        <summary>How the score breaks down</summary>
        <div className="sc-factors">
          {score.factors.map(f => {
            const meta = factors.find(x => x.id === f.id);
            return (
              <div key={f.id} className="sc-factor">
                <span tabIndex={0} data-tip={[meta?.help, f.note].filter(Boolean).join(" ")} data-tip-side="right">{meta?.label ?? f.id}</span>
                <div className="sc-bar"><i style={{ width: `${f.score}%` }} /></div>
                <b>{f.score}</b>
              </div>
            );
          })}
        </div>
      </details>

      <div className="sc-foot">
        <span>Scored by Claude Opus 5.6 using the team&apos;s marketing guidelines.</span>
        <button type="button" className="link" onClick={onScore} disabled={busy}><RefreshCw size={14} className={busy ? "spin" : ""} /> {busy ? "Scoring" : "Score again"}</button>
      </div>
    </div>
  );
}
