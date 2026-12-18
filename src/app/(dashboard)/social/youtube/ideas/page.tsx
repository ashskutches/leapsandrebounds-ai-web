"use client";

/**
 * Social → YouTube → Ideas.
 *
 * Top: what is breaking out on YouTube right now, in rebounding and the
 * niches next to it (leapsandrebounds-ai-api video/market.ts). A breakout is a video at
 * 3x or more of its own channel's usual views, with real reach.
 *
 * Below: video ideas built from that, our own winners and viewer questions.
 * Most are "film this" with a shooting brief; once footage is indexed, some
 * can be cut from the library and get an edit plan in Create.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Film, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import { useStudio } from "../../studio";
import { Btn, CARD, Chip, Empty, INPUT, Loading, MONO, Pill, SECT } from "../../ui";
import { videoGenerateIdeas, videoMarket, videoPlanIdea, videoUpdateIdea, errMsg, type VideoMarket, type MarketVideo } from "../../api";
import { IdeaRow, useVideo } from "../parts";

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

export default function YouTubeIdeasPage() {
    const { toast } = useStudio();
    const { ideas, plans, load } = useVideo(toast);
    const [focus, setFocus] = useState("");
    const [generating, setGenerating] = useState(false);
    const [planning, setPlanning] = useState<string | null>(null);
    const [showDismissed, setShowDismissed] = useState(false);

    const generate = async () => {
        setGenerating(true);
        try {
            const r = await videoGenerateIdeas({ focus: focus || undefined });
            toast(`${r.ideas.length} video ideas added`, r.problems.length ? `Some signals were missing: ${r.problems.join("; ")}` : undefined);
            setFocus(""); await load();
        } catch (e) { toast("Could not get ideas", errMsg(e), true); }
        setGenerating(false);
    };
    const plan = async (id: string) => {
        setPlanning(id);
        try { const r = await videoPlanIdea(id); toast("Edit plan ready", r.warnings.join(". ") || "Review it in Create."); await load(); }
        catch (e) { toast("Could not write a plan", errMsg(e), true); }
        setPlanning(null);
    };

    const shown = (ideas ?? []).filter(i => showDismissed || i.status !== "dismissed");

    return (
        <div>
            <Market />

            <div style={SECT}>Video ideas</div>
            <div style={{ ...CARD, display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input value={focus} onChange={e => setFocus(e.target.value)} placeholder="Optional focus, e.g. holiday Shorts, beginners over 60" style={{ ...INPUT, flex: "1 1 220px" }} />
                <Btn kind="primary" icon={Sparkles} busy={generating} onClick={generate}
                    title="Reads what is breaking out above, our own winners and viewer questions. Takes a minute or two.">
                    Get video ideas
                </Btn>
            </div>
            {ideas === null ? <div style={{ marginTop: 12 }}><Loading>Loading ideas…</Loading></div>
                : !shown.length ? (
                    <div style={{ marginTop: 12 }}>
                        <Empty icon={Film} title="No video ideas yet">
                            Get video ideas to see what could break out for us, built from what is working on YouTube right now.
                        </Empty>
                    </div>
                )
                : shown.map(i => (
                    <IdeaRow key={i.id} idea={i} plans={plans.filter(p => p.idea_id === i.id)} busy={planning === i.id}
                        onPlan={() => plan(i.id)} toast={toast}
                        onDismiss={async () => { await videoUpdateIdea(i.id, { status: "dismissed" }); load(); }} />
                ))}
            {(ideas ?? []).some(i => i.status === "dismissed") && (
                <Btn kind="subtle" small style={{ marginTop: 8 }} onClick={() => setShowDismissed(!showDismissed)}>
                    {showDismissed ? "Hide dismissed" : "Show dismissed"}
                </Btn>
            )}
        </div>
    );
}

// ── What's working ─────────────────────────────────────────────────────────

function Market() {
    const [m, setM] = useState<VideoMarket | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(true);
    const [niche, setNiche] = useState<"all" | "rebounder" | "adjacent">("all");
    const [more, setMore] = useState(false);

    // First read: the server's cached scan, or a fresh one (minutes) if none.
    useEffect(() => {
        let live = true;
        videoMarket(false)
            .then(r => { if (live) setM(r); })
            .catch(e => { if (live) setErr(errMsg(e)); })
            .finally(() => { if (live) setBusy(false); });
        return () => { live = false; };
    }, []);
    const rescan = useCallback(async () => {
        setBusy(true); setErr(null);
        try { setM(await videoMarket(true)); } catch (e) { setErr(errMsg(e)); }
        setBusy(false);
    }, []);

    const list = useMemo(() => (m?.videos ?? []).filter(v => v.breakout && (niche === "all" || v.niche === niche)), [m, niche]);
    const shown = list.slice(0, more ? 36 : 12);

    return (
        <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div style={{ ...SECT, margin: "0 0 0", display: "inline-flex", alignItems: "center", gap: 6 }}><TrendingUp size={12} /> What&apos;s breaking out on YouTube</div>
                <span style={{ marginLeft: "auto", display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                    <Chip on={niche === "all"} onClick={() => setNiche("all")}>All</Chip>
                    <Chip on={niche === "rebounder"} onClick={() => setNiche("rebounder")}>Rebounding</Chip>
                    <Chip on={niche === "adjacent"} onClick={() => setNiche("adjacent")}>Next door</Chip>
                    <Btn small kind="subtle" icon={RefreshCw} busy={busy} onClick={() => void rescan()}>Rescan</Btn>
                </span>
            </div>
            <p style={{ fontSize: 11.5, color: "var(--text-muted)", margin: "6px 0 12px", lineHeight: 1.5 }}>
                Videos from the last {m?.lookback_days ?? 180} days that did at least 3 times their channel&apos;s usual views, with 20k+ views.
                {m ? ` Scanned ${new Date(m.fetched_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.` : ""}
                {" "}Copy the shape, never the content or a health claim.
            </p>

            {busy && !m ? <Loading>Scanning YouTube. The first scan of the day takes a couple of minutes…</Loading>
                : err && !m ? <div style={{ ...CARD, fontSize: 12.5, color: "#f43f5e" }}>Couldn&apos;t scan YouTube: {err}</div>
                : !list.length ? <div style={{ ...CARD, fontSize: 12.5, color: "var(--text-muted)" }}>No breakouts in this group right now.</div>
                : (
                    <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(210px, calc(50% - 6px)), 1fr))", gap: 12 }}>
                            {shown.map(v => <MarketCard key={v.id} v={v} />)}
                        </div>
                        {list.length > 12 && (
                            <Btn small kind="subtle" style={{ marginTop: 10 }} onClick={() => setMore(!more)}>
                                {more ? "Show fewer" : `Show more (${Math.min(list.length, 36) - 12})`}
                            </Btn>
                        )}
                    </>
                )}

            {m && m.competitors.length > 0 && (
                <details style={{ marginTop: 14 }}>
                    <summary style={{ cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: "var(--text-secondary)" }}>
                        Rebounder channels found in search ({m.competitors.length}), and what broke out for them
                    </summary>
                    <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                        {m.competitors.map(c => (
                            <div key={c.channel_id} style={{ ...CARD, padding: "12px 14px", fontSize: 12.5 }}>
                                <strong>{c.channel}</strong> <span style={{ color: "var(--text-muted)" }}>{c.subscribers != null ? `${k(c.subscribers)} subscribers` : ""}</span>
                                {c.outliers.length ? (
                                    <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 3 }}>
                                        {c.outliers.map(v => (
                                            <li key={v.url}>
                                                <a href={v.url} target="_blank" rel="noreferrer" style={{ color: "var(--accent-amber)" }}>{v.title}</a>
                                                <span style={{ color: "var(--text-muted)", fontFamily: MONO }}> {k(v.views)} · {v.ratio}x</span>
                                            </li>
                                        ))}
                                    </ul>
                                ) : <div style={{ color: "var(--text-muted)", marginTop: 4 }}>Nothing at 3x their usual lately.</div>}
                            </div>
                        ))}
                    </div>
                </details>
            )}
        </div>
    );
}

function MarketCard({ v }: { v: MarketVideo }) {
    const short = v.duration_s > 0 && v.duration_s <= 180;
    return (
        <a href={v.url} target="_blank" rel="noreferrer"
            style={{ ...CARD, padding: 0, overflow: "hidden", textDecoration: "none", color: "inherit", display: "flex", flexDirection: "column", minWidth: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", display: "block" }} />
            <div style={{ padding: "9px 11px 11px", display: "grid", gap: 5 }}>
                <div style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{v.title}</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.channel}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 11 }}>
                    <Pill tone="ok">{(v.outlier ?? 0) >= 100 ? "100x+" : `${v.outlier}x`} usual</Pill>
                    <span style={{ fontFamily: MONO }}>{k(v.views)} views</span>
                    {short && <Pill tone="info">Short</Pill>}
                </div>
            </div>
        </a>
    );
}
