"use client";

/**
 * Social → Dashboard → Performance. How social is doing, judged against the
 * same weeks last year and the period just before.
 *
 * Source: GA4, through leapsandrebounds-ai-api GET /admin/social/performance (see
 * social/performance.ts there). GA4 is the one source with years of history,
 * so it is the one that can make a year-on-year comparison. What it measures
 * is what social sends to the website: visits, purchases, revenue. Followers,
 * reach and engagement on the platforms themselves need the Instagram and
 * Facebook read tokens, which are not working; the page says so rather than
 * drawing zeros.
 *
 * Chart colours were run through the dataviz validator against the dark
 * surface (#1a1a1c): all six checks pass for #c96e0e / #5b7bc4.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ArrowDownRight, Minus, RefreshCw } from "lucide-react";
import * as api from "./api";
import { CARD, SECT, MONO, Btn, Callout, Chip, Loading } from "./ui";

const NOW_COLOR = "#c96e0e";
const LY_COLOR = "#5b7bc4";
const GOOD = "#22c55e";
const BAD = "#f43f5e";

type Lane = "organic" | "paid";
type M = api.PerfMetrics;

// ── Formatting ─────────────────────────────────────────────────────────────

export const int = (n: number) => Math.round(n).toLocaleString("en-US");
export const money = (n: number) => n >= 10000 ? `$${(n / 1000).toFixed(1)}k` : `$${Math.round(n).toLocaleString("en-US")}`;
export const pct = (n: number | null, dp = 1) => (n === null ? "—" : `${n.toFixed(dp)}%`);
export const fmtDay = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const fmtRange = (w: api.PerfWindow, year = false) =>
    `${fmtDay(w.start)} to ${fmtDay(w.end)}${year ? `, ${w.end.slice(0, 4)}` : ""}`;

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
export const convRate = (m: M) => { const r = ratio(m.purchases, m.sessions); return r === null ? null : r * 100; };
const perVisit = (m: M) => ratio(m.revenue, m.sessions);

/** Relative change, or null when the base is zero (a percentage of nothing is not a number). */
function change(now: number | null, then: number | null): number | null {
    if (now === null || then === null || then === 0) return null;
    return ((now - then) / then) * 100;
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function PerformanceTab() {
    const [days, setDays] = useState<7 | 30 | 90>(30);
    const [data, setData] = useState<api.Performance | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [lane, setLane] = useState<Lane>("organic");
    const [series, setSeries] = useState<"sessions" | "revenue">("sessions");

    const load = useCallback(async (d: number, fresh = false) => {
        setLoading(true);
        setError(null);
        try { setData(await api.getPerformance(d, fresh)); }
        catch (e) { setError(api.errMsg(e)); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { void load(days); }, [days, load]);

    if (error && !data) {
        return (
            <Callout tone="crit" title="Couldn't read Google Analytics" action={<Btn small icon={RefreshCw} onClick={() => void load(days)}>Try again</Btn>}>
                {error} This is a failure to measure, not a sign that social traffic stopped.
            </Callout>
        );
    }
    if (!data) return <Loading>Reading Google Analytics…</Loading>;

    const w = data.windows;
    const o = data.organic, s = data.site;
    const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

    return (
        <div style={{ opacity: loading ? 0.55 : 1, transition: "opacity .2s" }}>
            {/* Controls: one row, above everything they change. */}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
                {([7, 30, 90] as const).map((d) => (
                    <Chip key={d} on={days === d} onClick={() => setDays(d)}>Last {d} days</Chip>
                ))}
                <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Updated {new Date(data.generated_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
                    <Btn small kind="subtle" icon={RefreshCw} busy={loading} onClick={() => void load(days, true)}>Refresh</Btn>
                </span>
            </div>
            <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "0 0 18px" }}>
                <strong style={{ color: "var(--text-secondary)" }}>{fmtRange(w.current, true)}</strong>
                {" "}compared with the same weeks last year ({fmtRange(w.last_year, true)}) and the {w.days} days before ({fmtRange(w.prior)}).
            </p>

            {/* ── Organic social headline ── */}
            <h2 style={{ ...SECT, marginTop: 0 }}>Organic social: what it sends to the website</h2>
            <div style={GRID}>
                <Kpi k="Visits" now={o.current.sessions} ly={o.last_year.sessions} prior={o.prior.sessions} fmt={int} />
                <Kpi k="Purchases" now={o.current.purchases} ly={o.last_year.purchases} prior={o.prior.purchases} fmt={int} />
                <Kpi k="Revenue" now={o.current.revenue} ly={o.last_year.revenue} prior={o.prior.revenue} fmt={money} />
                <Kpi k="Conversion rate" now={convRate(o.current)} ly={convRate(o.last_year)} prior={convRate(o.prior)} fmt={(n) => pct(n, 2)} points />
                <Kpi k="Revenue per visit" now={perVisit(o.current)} ly={perVisit(o.last_year)} prior={perVisit(o.prior)} fmt={(n) => `$${n.toFixed(2)}`} />
                <Kpi k="New visitors" now={o.current.new_users} ly={o.last_year.new_users} prior={o.prior.new_users} fmt={int} />
                <Kpi k="Share of site visits" now={share(o.current.sessions, s.current.sessions)} ly={share(o.last_year.sessions, s.last_year.sessions)}
                    prior={share(o.prior.sessions, s.prior.sessions)} fmt={(n) => pct(n)} points />
                <Kpi k="Share of site revenue" now={share(o.current.revenue, s.current.revenue)} ly={share(o.last_year.revenue, s.last_year.revenue)}
                    prior={share(o.prior.revenue, s.prior.revenue)} fmt={(n) => pct(n)} points />
            </div>

            {/* ── Daily trend ── */}
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <h2 style={SECT}>Organic social by day</h2>
                <span style={{ display: "inline-flex", gap: 6 }}>
                    <Chip on={series === "sessions"} onClick={() => setSeries("sessions")}>Visits</Chip>
                    <Chip on={series === "revenue"} onClick={() => setSeries("revenue")}>Revenue</Chip>
                </span>
            </div>
            <div style={{ ...CARD, padding: "16px 18px 12px" }}>
                <TrendChart daily={data.daily} series={series} />
            </div>

            {/* ── Platforms ── */}
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <h2 style={SECT}>By platform</h2>
                <span style={{ display: "inline-flex", gap: 6 }}>
                    <Chip on={lane === "organic"} onClick={() => setLane("organic")}>Organic</Chip>
                    <Chip on={lane === "paid"} onClick={() => setLane("paid")}>Paid (ads)</Chip>
                </span>
            </div>
            <PlatformTable rows={data.platforms} lane={lane} />

            {/* ── Paid context ── */}
            <h2 style={SECT}>Paid social, for context</h2>
            <div style={GRID}>
                <Kpi k="Ad visits" now={data.paid.current.sessions} ly={data.paid.last_year.sessions} prior={data.paid.prior.sessions} fmt={int} />
                <Kpi k="Ad purchases" now={data.paid.current.purchases} ly={data.paid.last_year.purchases} prior={data.paid.prior.purchases} fmt={int} />
                <Kpi k="Ad revenue" now={data.paid.current.revenue} ly={data.paid.last_year.revenue} prior={data.paid.prior.revenue} fmt={money} />
                <Kpi k="Organic share of social visits" now={share(o.current.sessions, o.current.sessions + data.paid.current.sessions)}
                    ly={share(o.last_year.sessions, o.last_year.sessions + data.paid.last_year.sessions)}
                    prior={share(o.prior.sessions, o.prior.sessions + data.paid.prior.sessions)} fmt={(n) => pct(n)} points />
            </div>

            {/* ── Landing pages ── */}
            <h2 style={SECT}>Where organic social visitors land</h2>
            <LandingPages rows={data.landing_pages} />

            <div style={{ marginTop: 26, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,.07)", fontSize: 11.5, color: "rgba(184,180,174,.45)", lineHeight: 1.6 }}>
                From Google Analytics. Whole days ending yesterday; last year is the same weekdays, 52 weeks earlier.
                Visits from the Instagram and Facebook apps often lose where they came from and land in Direct, so organic
                social here is a floor, not a full count. Followers, reach and engagement on the platforms need their read
                tokens fixed on <Link href="/social/connections" style={{ color: "var(--text-muted)" }}>Connections</Link>.
            </div>
        </div>
    );
}

// ── KPI tile ───────────────────────────────────────────────────────────────

/** 190px tiles on desktop; two a row on a phone rather than one long column. */
export const GRID: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(190px, calc(50% - 6px)), 1fr))", gap: 12 };

export function Kpi({ k, now, ly, prior, fmt, points, lyNote }: {
    k: string; now: number | null; ly: number | null; prior: number | null;
    fmt: (n: number) => string;
    /** A rate: show the change in percentage points, not percent of a percent. */
    points?: boolean;
    /** Show last year's value with this note instead of a change, when the two are not like for like. */
    lyNote?: string;
}) {
    return (
        <div style={{ ...CARD, padding: "13px 15px" }}>
            <div style={{ fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(184,180,174,.45)", fontWeight: 700 }}>{k}</div>
            <div style={{ fontFamily: MONO, fontSize: 23, fontWeight: 600, letterSpacing: "-0.025em", margin: "4px 0 6px", fontVariantNumeric: "tabular-nums" }}>
                {now === null ? "—" : fmt(now)}
            </div>
            {lyNote
                ? <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6 }} title={lyNote}>
                      Last year <span style={{ fontFamily: MONO, color: "var(--text-secondary)" }}>{ly === null ? "—" : fmt(ly)}</span> · {lyNote}
                  </div>
                : <Delta label="vs last year" now={now} then={ly} points={points} fmt={fmt} />}
            <Delta label="vs prior period" now={now} then={prior} points={points} fmt={fmt} />
        </div>
    );
}

/** One comparison line: arrow + signed change, coloured, with the old value on hover. Never colour alone. */
function Delta({ label, now, then, points, fmt }: { label: string; now: number | null; then: number | null; points?: boolean; fmt: (n: number) => string }) {
    const d = points ? (now !== null && then !== null ? now - then : null) : change(now, then);
    const flat = d !== null && Math.abs(d) < (points ? 0.05 : 0.5);
    const Icon = d === null || flat ? Minus : d > 0 ? ArrowUpRight : ArrowDownRight;
    const color = d === null || flat ? "var(--text-muted)" : d > 0 ? GOOD : BAD;
    const text = d === null ? "no baseline" : `${d > 0 ? "+" : ""}${d.toFixed(points ? 2 : 0)}${points ? " pts" : "%"}`;
    return (
        <div title={then === null ? undefined : `${label}: ${fmt(then)}`}
            style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 2, color, fontWeight: 700, fontFamily: MONO, fontVariantNumeric: "tabular-nums" }}>
                <Icon size={11} />{text}
            </span>
            {label}
        </div>
    );
}

// ── Trend chart ────────────────────────────────────────────────────────────

const H = 220, PAD = { l: 44, r: 64, t: 12, b: 26 };

export function TrendChart({ daily, series, label = "Organic social" }: { daily: api.Performance["daily"]; series: "sessions" | "revenue"; label?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(800);
    const [hover, setHover] = useState<number | null>(null);
    const [asTable, setAsTable] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, e!.contentRect.width)));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const now = daily.map((d) => (series === "sessions" ? d.sessions : d.revenue));
    const ly = daily.map((d) => (series === "sessions" ? d.ly_sessions : d.ly_revenue));
    const fmt = series === "sessions" ? int : money;
    const max = Math.max(1, ...now, ...ly);
    const niceMax = useMemo(() => {
        const p = Math.pow(10, Math.floor(Math.log10(max)));
        return Math.ceil(max / p) * p;
    }, [max]);

    const iw = width - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
    const x = (i: number) => PAD.l + (daily.length <= 1 ? iw / 2 : (i / (daily.length - 1)) * iw);
    const y = (v: number) => PAD.t + ih - (v / niceMax) * ih;
    const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    const ticks = [0, 0.5, 1].map((f) => niceMax * f);
    const labelEvery = Math.ceil(daily.length / 6);

    const onMove = (e: React.MouseEvent<SVGRectElement>) => {
        const r = e.currentTarget.getBoundingClientRect();
        const i = Math.round(((e.clientX - r.left) / r.width) * (daily.length - 1));
        setHover(Math.max(0, Math.min(daily.length - 1, i)));
    };

    const last = daily.length - 1;
    const sumNow = now.reduce((a, b) => a + b, 0), sumLy = ly.reduce((a, b) => a + b, 0);

    return (
        <div ref={ref}>
            {/* Legend: always present for two series; identity is also carried by the end labels. */}
            <div style={{ display: "flex", gap: 16, fontSize: 11.5, color: "var(--text-secondary)", marginBottom: 6, flexWrap: "wrap", alignItems: "center" }}>
                <LegendKey color={NOW_COLOR} label={`This period · ${fmt(sumNow)} total`} />
                <LegendKey color={LY_COLOR} label={`Same weeks last year · ${fmt(sumLy)} total`} dashed />
                <button onClick={() => setAsTable((v) => !v)} style={{ marginLeft: "auto", appearance: "none", background: "none", border: 0, color: "var(--text-muted)", cursor: "pointer", fontSize: 11, textDecoration: "underline", fontFamily: "inherit" }}>
                    {asTable ? "Show chart" : "Show as table"}
                </button>
            </div>

            {asTable ? (
                <div style={{ maxHeight: 260, overflowY: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                        <thead><tr>{["Day", "This period", "Last year day", "Last year"].map((h) => <th key={h} style={TH}>{h}</th>)}</tr></thead>
                        <tbody>{daily.map((d, i) => (
                            <tr key={d.date}>
                                <td style={TD}>{fmtDay(d.date)}</td><td style={TDN}>{fmt(now[i]!)}</td>
                                <td style={TD}>{fmtDay(d.ly_date)}, {d.ly_date.slice(0, 4)}</td><td style={TDN}>{fmt(ly[i]!)}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            ) : (
                <div style={{ position: "relative" }}>
                    <svg width={width} height={H} role="img" aria-label={`${label} ${series} by day, this period against the same weeks last year`} style={{ display: "block" }}>
                        {ticks.map((t) => (
                            <g key={t}>
                                <line x1={PAD.l} x2={width - PAD.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,.06)" />
                                <text x={PAD.l - 8} y={y(t) + 3} textAnchor="end" fontSize={10} fill="rgba(184,180,174,.5)" fontFamily={MONO}>{fmt(t)}</text>
                            </g>
                        ))}
                        {daily.map((d, i) => (i % labelEvery === 0 || i === last) && (
                            <text key={d.date} x={x(i)} y={H - 8} textAnchor="middle" fontSize={10} fill="rgba(184,180,174,.5)">{fmtDay(d.date)}</text>
                        ))}
                        <path d={path(ly)} fill="none" stroke={LY_COLOR} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />
                        <path d={path(now)} fill="none" stroke={NOW_COLOR} strokeWidth={2} strokeLinejoin="round" />
                        {/* Direct labels at the line ends, in text ink beside a coloured dot. */}
                        <circle cx={x(last)} cy={y(now[last] ?? 0)} r={4} fill={NOW_COLOR} stroke="#1a1a1c" strokeWidth={2} />
                        <text x={x(last) + 8} y={y(now[last] ?? 0) + 3} fontSize={10.5} fill="var(--text-secondary)">Now</text>
                        <circle cx={x(last)} cy={y(ly[last] ?? 0)} r={4} fill={LY_COLOR} stroke="#1a1a1c" strokeWidth={2} />
                        <text x={x(last) + 8} y={y(ly[last] ?? 0) + (Math.abs(y(ly[last] ?? 0) - y(now[last] ?? 0)) < 12 ? 14 : 3)} fontSize={10.5} fill="var(--text-secondary)">Last year</text>
                        {hover !== null && (
                            <g pointerEvents="none">
                                <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} stroke="rgba(255,255,255,.25)" />
                                <circle cx={x(hover)} cy={y(ly[hover]!)} r={4} fill={LY_COLOR} stroke="#1a1a1c" strokeWidth={2} />
                                <circle cx={x(hover)} cy={y(now[hover]!)} r={4} fill={NOW_COLOR} stroke="#1a1a1c" strokeWidth={2} />
                            </g>
                        )}
                        <rect x={PAD.l} y={PAD.t} width={iw} height={ih} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
                    </svg>
                    {hover !== null && (
                        <div style={{
                            position: "absolute", top: 8, left: Math.min(Math.max(x(hover) + 12, 0), width - 200), pointerEvents: "none",
                            background: "var(--bg-darker, #141416)", border: "1px solid var(--border)", borderRadius: 8,
                            padding: "8px 11px", fontSize: 11.5, minWidth: 180, boxShadow: "0 8px 24px rgba(0,0,0,.5)",
                        }}>
                            <TipRow color={NOW_COLOR} label={fmtDay(daily[hover]!.date)} value={fmt(now[hover]!)} />
                            <TipRow color={LY_COLOR} label={`${fmtDay(daily[hover]!.ly_date)}, ${daily[hover]!.ly_date.slice(0, 4)}`} value={fmt(ly[hover]!)} />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function LegendKey({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
    return (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <svg width={18} height={8} aria-hidden><line x1={1} x2={17} y1={4} y2={4} stroke={color} strokeWidth={2} strokeDasharray={dashed ? "4 3" : undefined} /></svg>
            {label}
        </span>
    );
}

function TipRow({ color, label, value }: { color: string; label: string; value: string }) {
    return (
        <div style={{ display: "flex", alignItems: "center", gap: 7, lineHeight: 1.7 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: color, flexShrink: 0 }} />
            <span style={{ color: "var(--text-muted)" }}>{label}</span>
            <span style={{ marginLeft: "auto", fontFamily: MONO, fontWeight: 600 }}>{value}</span>
        </div>
    );
}

// ── Tables ─────────────────────────────────────────────────────────────────

const TH: React.CSSProperties = {
    textAlign: "left", fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase",
    color: "rgba(184,180,174,.4)", fontWeight: 700, padding: "9px 12px",
    background: "var(--bg-darker)", borderBottom: "1px solid rgba(255,255,255,.07)",
};
const TD: React.CSSProperties = { padding: "9px 12px", borderBottom: "1px solid rgba(255,255,255,.04)", fontSize: 12.5 };
const TDN: React.CSSProperties = { ...TD, fontFamily: MONO, fontVariantNumeric: "tabular-nums", textAlign: "right" };

function ChangeCell({ now, then }: { now: number; then: number }) {
    const d = change(now, then);
    if (d === null) return <td style={{ ...TDN, color: "var(--text-muted)" }}>{now > 0 ? "new" : "—"}</td>;
    const color = Math.abs(d) < 0.5 ? "var(--text-muted)" : d > 0 ? GOOD : BAD;
    return <td style={{ ...TDN, color, fontSize: 11.5 }}>{d > 0 ? "+" : ""}{d.toFixed(0)}%</td>;
}

function PlatformTable({ rows, lane }: { rows: api.Performance["platforms"]; lane: Lane }) {
    const shown = rows.filter((r) => r[lane].current.sessions > 0 || r[lane].last_year.sessions > 0)
        .sort((a, b) => b[lane].current.sessions - a[lane].current.sessions);
    if (!shown.length) return <div style={{ ...CARD, fontSize: 12.5, color: "var(--text-muted)" }}>No {lane} social visits in either period.</div>;
    return (
        <div style={{ overflowX: "auto", border: "1px solid rgba(255,255,255,.07)", borderRadius: 14 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
                <thead>
                    <tr>
                        <th style={TH}>Platform</th>
                        <th style={{ ...TH, textAlign: "right" }}>Visits</th>
                        <th style={{ ...TH, textAlign: "right" }}>vs last year</th>
                        <th style={{ ...TH, textAlign: "right" }}>Purchases</th>
                        <th style={{ ...TH, textAlign: "right" }}>Revenue</th>
                        <th style={{ ...TH, textAlign: "right" }}>vs last year</th>
                        <th style={{ ...TH, textAlign: "right" }}>Conv. rate</th>
                        <th style={{ ...TH, textAlign: "right" }}>Last year visits</th>
                    </tr>
                </thead>
                <tbody>
                    {shown.map((r) => {
                        const c = r[lane].current, l = r[lane].last_year;
                        return (
                            <tr key={r.platform}>
                                <td style={{ ...TD, fontWeight: 600 }}>{r.platform}</td>
                                <td style={TDN}>{int(c.sessions)}</td>
                                <ChangeCell now={c.sessions} then={l.sessions} />
                                <td style={TDN}>{int(c.purchases)}</td>
                                <td style={TDN}>{money(c.revenue)}</td>
                                <ChangeCell now={c.revenue} then={l.revenue} />
                                <td style={TDN}>{pct(convRate(c), 2)}</td>
                                <td style={{ ...TDN, color: "var(--text-muted)" }}>{int(l.sessions)}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

function LandingPages({ rows }: { rows: api.Performance["landing_pages"] }) {
    if (!rows.length) return <div style={{ ...CARD, fontSize: 12.5, color: "var(--text-muted)" }}>No organic social visits in this period.</div>;
    return (
        <div style={{ overflowX: "auto", border: "1px solid rgba(255,255,255,.07)", borderRadius: 14 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
                <thead>
                    <tr>
                        <th style={TH}>Page</th>
                        <th style={{ ...TH, textAlign: "right" }}>Visits</th>
                        <th style={{ ...TH, textAlign: "right" }}>Purchases</th>
                        <th style={{ ...TH, textAlign: "right" }}>Revenue</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.page}>
                            <td style={{ ...TD, maxWidth: 420, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.page}>{r.page}</td>
                            <td style={TDN}>{int(r.sessions)}</td>
                            <td style={TDN}>{int(r.purchases)}</td>
                            <td style={TDN}>{money(r.revenue)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
