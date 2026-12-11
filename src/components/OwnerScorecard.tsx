"use client";
/**
 * Command Center → At a glance. The owner's one-screen read of the business.
 *
 * Three sections (traffic sources, website, post-sale), each metric a row with its
 * value, its change against the baseline, its benchmark and a 0–100 score in the
 * owner's colours. Scoring is done by the bot (GET /admin/command-scorecard); the
 * rules for how a score looks are in lib/ownerScorecard.ts.
 *
 * Each section has an Analyse button that runs that space's lead agent with the
 * flagged tiles as its starting point (POST /admin/insights/refresh with `focus`).
 * Findings land on the Insights board, not here.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChevronDown, Minus, RefreshCw, Sparkles } from "lucide-react";
import {
  STATUS_COLOR, STATUS_LABEL, analysisFocus, baselineLabel, changeTone, formatChange, formatShare, formatShareHistory, formatValue,
  type ScoredMetric, type ScoredSection, type Scorecard,
} from "@/app/lib/ownerScorecard";

const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL || "http://localhost:3000";
const TONE_COLOR = { good: STATUS_COLOR.up, bad: STATUS_COLOR.critical, flat: "var(--text-muted)" } as const;

const label: React.CSSProperties = {
  fontSize: 9.5, fontWeight: 800, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--text-dim)",
};
const mono: React.CSSProperties = { fontFamily: "var(--mono, monospace)", fontVariantNumeric: "tabular-nums" };

function ScoreBadge({ score, status, size = 34 }: { score: number | null; status: ScoredMetric["status"]; size?: number }) {
  const c = STATUS_COLOR[status];
  return (
    <span title={STATUS_LABEL[status]} style={{
      ...mono, display: "inline-flex", alignItems: "center", justifyContent: "center",
      minWidth: size, height: size * 0.72, padding: "0 .4rem", borderRadius: 8,
      fontSize: size * 0.4, fontWeight: 800,
      color: status === "untracked" ? "var(--text-dim)" : c,
      background: `${c}1a`, border: `1px solid ${c}55`,
    }}>
      {score ?? "—"}
    </span>
  );
}

function MetricRow({ m, baselineName }: { m: ScoredMetric; baselineName: string }) {
  const [open, setOpen] = useState(false);
  const c = STATUS_COLOR[m.status];
  const tone = changeTone(m);
  const untracked = m.status === "untracked";
  const share = untracked ? null : formatShare(m.share);
  const shareHistory = untracked ? null : formatShareHistory(m.share, baselineName);
  const Arrow = m.changePct == null || tone === "flat" ? Minus : m.changePct > 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <div style={{ borderTop: "1px solid rgba(255,255,255,.05)" }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{
        width: "100%", display: "grid", gridTemplateColumns: "4px minmax(0,1fr) auto auto", alignItems: "center",
        gap: ".7rem", padding: ".6rem .2rem", background: "none", border: 0, cursor: "pointer",
        fontFamily: "inherit", textAlign: "left", opacity: untracked ? 0.55 : 1,
      }}>
        <span style={{ width: 4, height: 28, borderRadius: 2, background: c }} />
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>
            {m.label}{m.approx && <span style={{ color: "var(--text-dim)", fontWeight: 600 }}> ≈</span>}
          </span>
          <span style={{ display: "block", fontSize: 11, color: "var(--text-dim)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {untracked ? (m.untrackedReason ?? "Not tracked")
              : share ? (m.benchmark ? `${share} · Benchmark ${m.benchmark.label}` : share)
              : m.benchmark ? `Benchmark ${m.benchmark.label}` : "Scored against your history"}
          </span>
        </span>
        <span style={{ textAlign: "right" }}>
          <span style={{ ...mono, display: "block", fontSize: 15, fontWeight: 700, color: untracked ? "var(--text-dim)" : "var(--text-primary)" }}>
            {formatValue(m)}
          </span>
          {tone && (
            <span style={{ ...mono, display: "inline-flex", alignItems: "center", gap: 2, fontSize: 11, fontWeight: 700, color: TONE_COLOR[tone] }}>
              <Arrow size={12} />{formatChange(m.changePct)}
            </span>
          )}
        </span>
        <ScoreBadge score={m.score} status={m.status} />
      </button>

      {open && (
        <div style={{ padding: "0 .2rem .7rem 1.1rem", fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
          {untracked && <div>{m.untrackedReason}</div>}
          {m.detail?.map((d, i) => <div key={i}>{d}</div>)}
          {shareHistory && <div>{shareHistory}</div>}
          {!untracked && (
            <div style={{ color: "var(--text-dim)", marginTop: 4 }}>
              {m.baseline != null && <>Baseline {formatValue({ ...m, value: m.baseline })} · </>}
              History score {m.historyScore ?? "—"}
              {m.benchmark && <> · Benchmark score {m.benchmarkScore ?? "—"}</>}
            </div>
          )}
          {m.benchmark && <div style={{ color: "var(--text-dim)" }}>Benchmark: {m.benchmark.label}. Source: {m.benchmark.source}</div>}
        </div>
      )}
    </div>
  );
}

type RunState = { status: "idle" | "starting" | "queued" | "running" | "done" | "failed"; message?: string };

function AnalyseButton({ section, window }: { section: ScoredSection; window: Scorecard["window"] }) {
  const [run, setRun] = useState<RunState>({ status: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const poll = useCallback(() => {
    const tick = (): void => {
      fetch(`${BOT_URL}/admin/insights/refresh?section=${encodeURIComponent(section.space)}`)
        .then(r => r.json())
        .then(b => {
          const s = b?.job?.status;
          if (s === "done" || s === "completed") setRun({ status: "done" });
          else if (s === "failed" || s === "cancelled") setRun({ status: "failed", message: "The analysis run failed. Try again, or check Quick Run." });
          else { setRun({ status: "running" }); timer.current = setTimeout(tick, 6000); }
        })
        .catch(() => { timer.current = setTimeout(tick, 10000); });
    };
    tick();
  }, [section.space]);

  const start = async () => {
    setRun({ status: "starting" });
    try {
      const r = await fetch(`${BOT_URL}/admin/insights/refresh`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: section.space, focus: analysisFocus(section, window) }),
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) return setRun({ status: "failed", message: b?.error ?? `Couldn't start (HTTP ${r.status}).` });
      setRun({ status: "running" });
      timer.current = setTimeout(poll, 6000);
    } catch (e) {
      setRun({ status: "failed", message: e instanceof Error ? e.message : "Couldn't reach the bot." });
    }
  };

  const busy = run.status === "starting" || run.status === "running" || run.status === "queued";
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
      <button onClick={start} disabled={busy} style={{
        display: "inline-flex", alignItems: "center", gap: 5, fontFamily: "inherit",
        fontSize: 11.5, fontWeight: 700, padding: ".3rem .7rem", borderRadius: 8, cursor: busy ? "default" : "pointer",
        color: "var(--accent-orange)", background: "rgba(233,141,32,.08)", border: "1px solid rgba(233,141,32,.3)",
      }}>
        {busy ? <RefreshCw size={12} className="spin" /> : <Sparkles size={12} />}
        {busy ? "Analysing…" : run.status === "done" ? "Analyse again" : "Analyse"}
      </button>
      {run.status === "done" && <Link href="/pipeline" style={{ fontSize: 10.5, color: STATUS_COLOR.up }}>Done. Findings are on Insights →</Link>}
      {run.status === "failed" && <span style={{ fontSize: 10.5, color: STATUS_COLOR.critical, maxWidth: 220, textAlign: "right" }}>{run.message}</span>}
    </div>
  );
}

function SectionCard({ s, window }: { s: ScoredSection; window: Scorecard["window"] }) {
  const tracked = s.metrics.filter(m => m.status !== "untracked").length;
  return (
    <section style={{
      background: "var(--bg-card)", border: "1px solid var(--glass-border)", borderRadius: 14,
      boxShadow: "0 8px 24px rgba(0,0,0,.35)", padding: ".9rem 1rem .4rem",
    }}>
      <header style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: ".6rem", marginBottom: ".4rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: ".6rem" }}>
          <ScoreBadge score={s.score} status={s.status} size={44} />
          <div>
            <h2 style={{ fontSize: 14, fontWeight: 800, color: "var(--text-primary)", margin: 0 }}>{s.label}</h2>
            <span style={label}>{STATUS_LABEL[s.status]} · {tracked} of {s.metrics.length} tracked</span>
          </div>
        </div>
        <AnalyseButton section={s} window={window} />
      </header>
      {s.metrics.map(m => <MetricRow key={m.key} m={m} baselineName={window.baseline === "yoy" ? "last year" : `prior ${window.baselineDays}d`} />)}
    </section>
  );
}

function Segmented<T extends string | number>({ value, options, onChange }: {
  value: T; options: { v: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div style={{ display: "inline-flex", gap: 2, background: "rgba(0,0,0,.25)", border: "1px solid rgba(255,255,255,.08)", borderRadius: 9, padding: 2 }}>
      {options.map(o => (
        <button key={String(o.v)} onClick={() => onChange(o.v)} aria-pressed={value === o.v} style={{
          border: 0, borderRadius: 7, padding: ".25rem .6rem", cursor: "pointer", fontFamily: "inherit",
          fontSize: 11.5, fontWeight: value === o.v ? 800 : 600,
          background: value === o.v ? "rgba(255,255,255,.07)" : "none",
          color: value === o.v ? "var(--text-primary)" : "#777",
        }}>{o.label}</button>
      ))}
    </div>
  );
}

export default function OwnerScorecard() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [baseline, setBaseline] = useState<"yoy" | "prior">("yoy");
  const [data, setData] = useState<Scorecard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showIssues, setShowIssues] = useState(false);

  // Fetch only; callers flip `loading` on first (an event handler, or the
  // initial state), so no setState runs synchronously inside the effect.
  const load = useCallback((refresh = false) => {
    let alive = true;
    fetch(`${BOT_URL}/admin/command-scorecard?days=${days}&baseline=${baseline}${refresh ? "&refresh=1" : ""}`,
      { signal: AbortSignal.timeout(90_000) })
      .then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b?.error ?? `HTTP ${r.status}`); return b; })
      .then(b => { if (alive) { setData(b); setError(null); } })
      .catch(e => { if (alive) setError(e?.message ?? "Couldn't load the scorecard."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [days, baseline]);

  useEffect(() => load(), [load]);
  const reload = (refresh: boolean) => { setLoading(true); load(refresh); };
  const pickDays = (d: 7 | 30 | 90) => { setLoading(true); setDays(d); };
  const pickBaseline = (b: "yoy" | "prior") => { setLoading(true); setBaseline(b); };

  const overallColor = data ? STATUS_COLOR[data.overallStatus] : "var(--text-dim)";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <style>{`.spin{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}`}</style>

      {/* Header: overall score and the window controls */}
      <div style={{
        display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "1rem",
        background: "var(--bg-card)", border: "1px solid var(--glass-border)", borderRadius: 14, padding: "1rem 1.2rem",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div style={{
            ...mono, width: 72, height: 72, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 26, fontWeight: 800, color: overallColor, border: `3px solid ${overallColor}`, background: "rgba(0,0,0,.2)",
          }}>
            {data?.overall ?? "—"}
          </div>
          <div>
            <div style={label}>Business health</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: overallColor }}>{data ? STATUS_LABEL[data.overallStatus] : loading ? "Loading…" : "—"}</div>
            {data && (
              <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>
                Last {data.window.days} days, {baselineLabel(data.window)} and industry benchmarks
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: ".5rem" }}>
          <Segmented<7 | 30 | 90> value={days} onChange={pickDays} options={[{ v: 7, label: "7d" }, { v: 30, label: "30d" }, { v: 90, label: "90d" }]} />
          <Segmented<"yoy" | "prior"> value={baseline} onChange={pickBaseline} options={[{ v: "yoy", label: "vs last year" }, { v: "prior", label: "vs prior 90d" }]} />
          <button onClick={() => reload(true)} disabled={loading} title="Recompute now" className="cc-icon-btn" style={{
            background: "none", border: "1px solid rgba(255,255,255,.1)", borderRadius: 8, padding: ".35rem", cursor: "pointer", color: "var(--text-muted)",
          }}>
            <RefreshCw size={14} className={loading ? "spin" : undefined} />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", fontSize: 11, color: "var(--text-dim)" }}>
        {(["up", "steady", "down", "critical", "untracked"] as const).map(s => (
          <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <span style={{ width: 9, height: 9, borderRadius: 3, background: STATUS_COLOR[s] }} />{STATUS_LABEL[s]}
          </span>
        ))}
        <span>Score 0–100: 50 is on par. Click a row for how it&apos;s measured.</span>
      </div>

      {error && (
        <div style={{ color: STATUS_COLOR.critical, fontSize: 13, padding: ".6rem .8rem", border: `1px solid ${STATUS_COLOR.critical}44`, borderRadius: 10 }}>
          {error}
        </div>
      )}

      {data && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: "1rem", opacity: loading ? 0.6 : 1 }}>
          {data.sections.map(s => <SectionCard key={s.id} s={s} window={data.window} />)}
        </div>
      )}

      {data && data.degraded.length > 0 && (
        <div style={{ fontSize: 11.5, color: "var(--text-dim)" }}>
          <button onClick={() => setShowIssues(v => !v)} style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", padding: 0, fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 4 }}>
            <ChevronDown size={12} style={{ transform: showIssues ? "none" : "rotate(-90deg)" }} />
            {data.degraded.length} data source{data.degraded.length === 1 ? "" : "s"} couldn&apos;t be read
          </button>
          {showIssues && data.degraded.map(d => <div key={d.feed} style={{ paddingLeft: 16 }}>{d.feed}: {d.error}</div>)}
        </div>
      )}
    </div>
  );
}
