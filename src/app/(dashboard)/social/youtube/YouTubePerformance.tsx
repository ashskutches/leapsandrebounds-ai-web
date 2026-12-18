"use client";

/**
 * Social → YouTube → Performance. How the channel is doing.
 *
 * Source: leapsandrebounds-ai-api GET /admin/social/youtube/performance
 * (social/youtube-performance.ts). Read the note there: views are lifetime
 * counts from the Data API, so last year's uploads are shown beside this
 * window's but not as a percentage change (they have had a year longer to be
 * watched). Website traffic from YouTube comes from GA4 and IS like for like.
 * Subscriber history is our own daily snapshot and starts 2026-12-14.
 */

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, ExternalLink } from "lucide-react";
import * as api from "../api";
import { Btn, CARD, Callout, Chip, Loading, MONO, Pill, SECT } from "../ui";
import { GRID, Kpi, TrendChart, convRate, fmtDay, fmtRange, int, money, pct } from "../PerformanceTab";

const ageDays = (iso: string) => Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 86400_000));
const len = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

export default function YouTubePerformance() {
    const [days, setDays] = useState<7 | 30 | 90>(30);
    const [data, setData] = useState<api.YouTubePerformance | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async (d: number, fresh = false) => {
        setLoading(true); setError(null);
        try { setData(await api.getYouTubePerformance(d, fresh)); }
        catch (e) { setError(api.errMsg(e)); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { void load(days); }, [days, load]);

    if (error && !data) {
        return (
            <Callout tone="crit" title="Couldn't read YouTube" action={<Btn small icon={RefreshCw} onClick={() => void load(days)}>Try again</Btn>}>
                {error}
            </Callout>
        );
    }
    if (!data) return <Loading>Reading the channel…</Loading>;

    const w = data.windows, u = data.uploads, t = data.traffic;
    const first = data.snapshots[0];
    const subsSince = first && first.day < (data.snapshots[data.snapshots.length - 1]?.day ?? "") ? data.channel.subscribers - first.subscribers : null;
    const NOT_LIKE = "lifetime views, a year longer to collect";

    return (
        <div style={{ opacity: loading ? 0.55 : 1, transition: "opacity .2s" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
                {([7, 30, 90] as const).map((d) => <Chip key={d} on={days === d} onClick={() => setDays(d)}>Last {d} days</Chip>)}
                <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Updated {new Date(data.generated_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
                    <Btn small kind="subtle" icon={RefreshCw} busy={loading} onClick={() => void load(days, true)}>Refresh</Btn>
                </span>
            </div>
            <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "0 0 18px" }}>
                <strong style={{ color: "var(--text-secondary)" }}>{fmtRange(w.current, true)}</strong>
                {" "}compared with the same weeks last year ({fmtRange(w.last_year, true)}) and the {w.days} days before ({fmtRange(w.prior)}).
            </p>

            {/* ── Channel now ── */}
            <h2 style={{ ...SECT, marginTop: 0 }}>The channel today</h2>
            <div style={GRID}>
                <Stat k="Subscribers" v={int(data.channel.subscribers)}
                    d={subsSince === null ? "Daily tracking started today; growth shows from tomorrow" : `${subsSince >= 0 ? "+" : ""}${int(subsSince)} since ${fmtDay(first!.day)}`} />
                <Stat k="Total views" v={int(data.channel.total_views)} d="all time" />
                <Stat k="Videos" v={int(data.channel.videos)} d="on the channel" />
            </div>

            {/* ── Uploads ── */}
            <h2 style={SECT}>What was published</h2>
            <div style={GRID}>
                <Kpi k="Videos published" now={u.current.published} ly={u.last_year.published} prior={u.prior.published} fmt={int} />
                <Kpi k="Shorts" now={u.current.shorts} ly={u.last_year.shorts} prior={u.prior.shorts} fmt={int} />
                <Kpi k="Long videos" now={u.current.long} ly={u.last_year.long} prior={u.prior.long} fmt={int} />
                <Kpi k="Views on these videos" now={u.current.views} ly={u.last_year.views} prior={u.prior.views} fmt={int} lyNote={NOT_LIKE} />
                <Kpi k="Median views per video" now={u.current.median_views} ly={u.last_year.median_views} prior={u.prior.median_views} fmt={int} lyNote={NOT_LIKE} />
                <Kpi k="Engagement rate" now={u.current.engagement_pct} ly={u.last_year.engagement_pct} prior={u.prior.engagement_pct} fmt={(n) => pct(n, 2)} points />
            </div>
            <p style={{ fontSize: 11.5, color: "rgba(184,180,174,.45)", margin: "8px 0 0" }}>
                Views are what each video has collected so far, so newer windows always look smaller. Compare the counts and the engagement rate across years;
                compare views within the same window. Engagement is likes plus comments per view. Shorts are videos of three minutes or less.
            </p>

            {/* ── Website ── */}
            <h2 style={SECT}>What YouTube sends to the website</h2>
            <div style={GRID}>
                <Kpi k="Visits" now={t.current.sessions} ly={t.last_year.sessions} prior={t.prior.sessions} fmt={int} />
                <Kpi k="Purchases" now={t.current.purchases} ly={t.last_year.purchases} prior={t.prior.purchases} fmt={int} />
                <Kpi k="Revenue" now={t.current.revenue} ly={t.last_year.revenue} prior={t.prior.revenue} fmt={money} />
                <Kpi k="Conversion rate" now={convRate(t.current)} ly={convRate(t.last_year)} prior={convRate(t.prior)} fmt={(n) => pct(n, 2)} points />
            </div>
            <div style={{ ...CARD, padding: "16px 18px 12px", marginTop: 12 }}>
                <TrendChart label="YouTube website" series="sessions"
                    daily={data.daily.map((d) => ({ ...d, revenue: 0, ly_revenue: 0 }))} />
            </div>

            {/* ── Top videos ── */}
            <h2 style={SECT}>Top videos published in this window</h2>
            {data.top.length ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 14 }}>
                    {data.top.map((v) => <VideoCard key={v.id} v={v} />)}
                </div>
            ) : <div style={{ ...CARD, fontSize: 12.5, color: "var(--text-muted)" }}>Nothing was published in this window.</div>}

            {/* ── Latest ── */}
            <h2 style={SECT}>Latest uploads</h2>
            <div style={{ overflowX: "auto", border: "1px solid rgba(255,255,255,.07)", borderRadius: 14 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
                    <thead>
                        <tr>{["Video", "Published", "Length", "Views", "Views a day", "Likes", "Comments"].map((h, i) => (
                            <th key={h} style={{ ...TH, textAlign: i > 2 ? "right" : "left" }}>{h}</th>
                        ))}</tr>
                    </thead>
                    <tbody>
                        {data.recent.map((v) => (
                            <tr key={v.id}>
                                <td style={{ ...TD, maxWidth: 360, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    <a href={`https://youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" style={{ color: "var(--text-primary)", textDecoration: "none" }} title={v.title}>
                                        {v.short && <Pill tone="info">Short</Pill>} {v.title}
                                    </a>
                                </td>
                                <td style={TD}>{fmtDay(v.published_at.slice(0, 10))}</td>
                                <td style={{ ...TD, fontFamily: MONO }}>{len(v.duration_s)}</td>
                                <td style={TDN}>{int(v.views)}</td>
                                <td style={TDN}>{(v.views / ageDays(v.published_at)).toFixed(1)}</td>
                                <td style={TDN}>{int(v.likes)}</td>
                                <td style={TDN}>{int(v.comments)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div style={{ marginTop: 26, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,.07)", fontSize: 11.5, color: "rgba(184,180,174,.45)", lineHeight: 1.6 }}>
                Channel and video numbers from the YouTube Data API; website numbers from Google Analytics (any visit whose source is YouTube).
                Watch time, views over time and subscribers gained per day need YouTube Analytics, which is not connected yet; see{" "}
                <Link href="/social/youtube/settings" style={{ color: "var(--text-muted)" }}>Settings</Link>.
            </div>
        </div>
    );
}

function Stat({ k, v, d }: { k: string; v: string; d: string }) {
    return (
        <div style={{ ...CARD, padding: "13px 15px" }}>
            <div style={{ fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(184,180,174,.45)", fontWeight: 700 }}>{k}</div>
            <div style={{ fontFamily: MONO, fontSize: 23, fontWeight: 600, letterSpacing: "-0.025em", margin: "4px 0 4px", fontVariantNumeric: "tabular-nums" }}>{v}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{d}</div>
        </div>
    );
}

function VideoCard({ v }: { v: api.YtVideo }) {
    return (
        <a href={`https://youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer"
            style={{ ...CARD, padding: 0, overflow: "hidden", textDecoration: "none", color: "inherit", display: "flex", flexDirection: "column" }}>
            {v.thumbnail
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={v.thumbnail} alt="" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", display: "block" }} />
                : <div style={{ aspectRatio: "16 / 9", background: "rgba(255,255,255,.04)" }} />}
            <div style={{ padding: "10px 12px 12px" }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                    {v.title}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    {v.short && <Pill tone="info">Short</Pill>}
                    <span style={{ fontFamily: MONO }}>{int(v.views)} views</span>
                    <span>{int(v.likes)} likes</span>
                    <span>{fmtDay(v.published_at.slice(0, 10))}</span>
                    <ExternalLink size={10} />
                </div>
            </div>
        </a>
    );
}

const TH: React.CSSProperties = {
    fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase",
    color: "rgba(184,180,174,.4)", fontWeight: 700, padding: "9px 12px",
    background: "var(--bg-darker)", borderBottom: "1px solid rgba(255,255,255,.07)",
};
const TD: React.CSSProperties = { padding: "9px 12px", borderBottom: "1px solid rgba(255,255,255,.04)", fontSize: 12.5 };
const TDN: React.CSSProperties = { ...TD, fontFamily: MONO, fontVariantNumeric: "tabular-nums", textAlign: "right" };
