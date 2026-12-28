"use client";
/** Competitor research in the form: where it stands, and the way in. */
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, ImagePlus, Loader2, RefreshCw, Search, X } from "lucide-react";
import { ago } from "../../batches";
import type { ResearchHandle } from "../../_hooks/useResearch";
import type { Run } from "../../research";

const STEPS: Record<string, string> = { collect: "Collecting posts, ads and pages", choose: "Choosing what to study", read: "Reading each one", patterns: "Finding what works" };
const minutes = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return `${m} minute${m === 1 ? "" : "s"}`; };

function Running({ run, usual, onCancel, busy }: { run: Run; usual: number; onCancel: () => void; busy: boolean }) {
  const from = Date.parse(run.started_at ?? run.created_at);
  const [now, setNow] = useState(from);
  useEffect(() => { const look = () => setNow(Date.now()); const first = setTimeout(look, 0), t = setInterval(look, 1000); return () => { clearTimeout(first); clearInterval(t); }; }, []);
  const seconds = Math.max(0, Math.round((now - from) / 1000));
  const at = run.stages.indexOf(run.stage);
  return (
    <>
      {/* Read out when the step changes, not at every look. */}
      <span className="sr-only" role="status">{STEPS[run.stage] ?? "Waiting to start"}</span>
      <ol className="rs-steps">
        {run.stages.map((st, i) => (
          <li key={st} className={i < at ? "is-done" : i === at ? "is-now" : ""} aria-current={i === at ? "step" : undefined}>
            {i < at ? <Check size={14} /> : i === at ? <Loader2 size={14} className="spin" /> : <span />} {STEPS[st] ?? st}
          </li>
        ))}
      </ol>
      <div className="rs-bar" role="progressbar" aria-label="Research progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(run.progress * 100)}><i style={{ width: `${Math.round(run.progress * 100)}%` }} /></div>
      <p>{run.studying ? `Studying ${run.studying}, ` : ""}{run.found} item{run.found === 1 ? "" : "s"} found so far{run.to_read ? `, ${run.read} of ${run.to_read} read` : ""}.</p>
      <p>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} so far. {seconds > usual * 1.5 ? "Taking longer than usual." : `Usually about ${minutes(usual)}.`} You can keep working or leave.</p>
      <button type="button" className="btn btn-sm" onClick={onCancel} disabled={busy}>Cancel</button>
    </>
  );
}

/** Where the research stands, and the buttons to run or open it. */
export function ResearchStatus({ r, onView }: { r: ResearchHandle; onView: () => void }) {
  const { latest, error, busy } = r;
  const [files, setFiles] = useState<File[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const { active = null, run = null, failed = null } = latest ?? {};
  const old = run && !run.fresh;
  const by = run?.requested_by ? ` by ${run.requested_by}` : "";
  const when = run ? ago(run.finished_at ?? run.created_at) : "";
  const start = (fresh: boolean) => { void r.start(fresh, files); setFiles([]); };
  const starting = busy === "start";

  return (
    <div className="ws-acc-body rs">
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{error}</span>{latest ? <button type="button" onClick={() => r.setError(null)} aria-label="Dismiss"><X size={16} /></button> : <button type="button" className="btn btn-sm" onClick={() => void r.reload()}>Try again</button>}</div>}
      {!latest && !error && <div className="skeleton" style={{ height: 80 }} aria-busy="true" />}
      {active && <Running key={active.id} run={active} usual={latest!.usual.seconds} onCancel={() => void r.cancel()} busy={busy === "cancel"} />}
      {latest && !active && !run && !failed && (latest.ready
        ? <p>See what bellicon, JumpSport and BCAN are posting and advertising, and what to learn from it. Usually about {minutes(latest.usual.seconds)}.</p>
        : <p>Research is not set up on this server yet. Missing: {latest.missing.join(", ")}.</p>)}
      {latest && !active && failed && (!run || Date.parse(failed.created_at) > Date.parse(run.created_at)) && <div className="notice"><AlertCircle size={14} /><span>{failed.error ?? "The last research did not finish."}</span></div>}
      {run && (
        <>
          <p>{old ? `The last research is from ${when}${by}. It may be out of date.` : `Researched ${when}${by}.`} Studied {run.read} posts, ads and pages.</p>
          {run.limitations.length > 0 && !active && <ul className="rs-gaps">{run.limitations.map(l => <li key={l}>{l}</li>)}</ul>}
        </>
      )}
      {latest && (
        <div className="ic-inline">
          {run && !(old && !active) && <button type="button" className="btn btn-sm btn-primary" onClick={onView}><Search size={15} /> View research</button>}
          {!active && latest.ready && (
            <button type="button" className={`btn btn-sm${run && !old ? "" : " btn-primary"}`} onClick={() => start(!!run)} disabled={starting}>
              {starting ? <Loader2 size={15} className="spin" /> : run || failed ? <RefreshCw size={15} /> : <Search size={15} />} {run ? "Get fresh research" : failed ? "Try again" : "Start research"}
            </button>
          )}
          {old && !active && <button type="button" className="btn btn-sm" onClick={onView}>View the old one</button>}
        </div>
      )}
      {latest?.ready && !active && !run && (
        <div>
          <button type="button" className="link" onClick={() => picker.current?.click()}><ImagePlus size={15} /> {files.length ? `${files.length} screenshot${files.length === 1 ? "" : "s"} added` : "Add screenshots of posts or ads you like"}</button>
          {files.length > 0 && <> <button type="button" className="link" onClick={() => setFiles([])}>Clear</button></>}
          <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => { setFiles(f => [...f, ...(e.target.files ?? [])].slice(0, 10)); e.target.value = ""; }} />
        </div>
      )}
    </div>
  );
}

export default function ResearchSection({ r, applied, onView }: { r: ResearchHandle; applied: boolean; onView: () => void }) {
  const { latest, error } = r;
  const { active = null, run = null, failed = null } = latest ?? {};
  const old = run && !run.fresh;
  const when = run ? ago(run.finished_at ?? run.created_at) : "";
  const summary = !latest ? (error ? "Could not load" : "") : active ? "Running" : applied ? "Applied" : run ? (old ? `Last run ${when}` : "Ready to use") : failed ? "Did not finish" : latest.ready ? "Not run yet" : "Not set up";

  return (
    <details className="ws-acc" data-tour="research">
      <summary><span>Competitor research</span><small>{summary}</small></summary>
      <ResearchStatus r={r} onView={onView} />
    </details>
  );
}
