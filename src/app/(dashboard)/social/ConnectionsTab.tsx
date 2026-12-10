"use client";

/**
 * Social → Connections. The publishing-model decision aid, the live feed
 * registry, and the capability ceiling of each path. Moved out of page.tsx
 * unchanged when the Studio's tabs became routes; the registry fetch now lives
 * in studio.tsx because the Dashboard reads it too.
 */

import React, { useState } from "react";
import { RefreshCw, Loader } from "lucide-react";
import { CARD, SECT, MONO, TONE, Pill, Callout, Code } from "./ui";
import { FEED_ROLE, useStudio, type Integration } from "./studio";

type ArchKey = "agg" | "dir" | "hyb";

// ── Publishing models: the open decision ────────────────────────────────────
const ARCH: Record<ArchKey, {
    name: string;
    stats: [string, string, string][];
    tone: "warn" | "crit" | "info";
    title: string;
    body: string;
}> = {
    agg: {
        name: "Aggregator",
        stats: [
            ["Credentials to get", "1", "one API key"],
            ["Blocks launch", "None", "ships this week"],
            ["Modules to maintain", "1", "one client"],
            ["Recurring cost", "Yes", "third-party fee"],
        ],
        tone: "warn",
        title: "The failure mode to design against",
        body: "A valid key with no linked account is worse than no key: upload-post accepts the post, reports it scheduled, and it silently never appears, so the agent reads success. The live-check therefore compares linked accounts against ENABLED_PLATFORMS rather than just validating the key.",
    },
    dir: {
        name: "Direct APIs",
        stats: [
            ["Credentials to get", "5", "across 3 platforms"],
            ["Blocks launch", "2", "Meta review, TikTok audit"],
            ["Modules to maintain", "3", "plus token refresh each"],
            ["Recurring cost", "None", "no third party"],
        ],
        tone: "crit",
        title: "Nothing posts until the reviews clear",
        body: "Three approval processes on timetables you do not control. The upside is real: full capability, the platform's own error messages, no third party, no fee. The question worth researching is only how long those reviews actually take.",
    },
    hyb: {
        name: "Hybrid",
        stats: [
            ["Credentials to get", "2", "then 3 more later"],
            ["Blocks launch", "None", "Facebook goes first"],
            ["Modules to maintain", "2", "growing to 3"],
            ["Recurring cost", "Partial", "until reviews clear"],
        ],
        tone: "info",
        title: "Facebook direct now, the rest as approvals land",
        body: "Facebook only needs pages_manage_posts, and META_ADS_ACCESS_TOKEN is already a working System User token on that same business, so Facebook can go direct almost immediately. Instagram joins when Meta review clears, TikTok stays on the aggregator until its audit passes. Most total work, but nothing waits on an approval.",
    },
};

export default function ConnectionsTab() {
    const [arch, setArch] = useState<ArchKey>("agg");
    const { feeds } = useStudio();
    const { write: writeFeeds, read: readFeeds, loading, error: fetchErr, reload } = feeds;
    const m = ARCH[arch];

    return (
        <div>
            {/* Architecture switch */}
            <div style={{
                background: "linear-gradient(150deg, rgba(233,141,32,.06), transparent 65%), var(--bg-card)",
                border: "1px solid var(--border)", borderRadius: 22,
                padding: "20px 22px", marginBottom: 18,
            }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 18, flexWrap: "wrap", marginBottom: 16 }}>
                    <div style={{ flexGrow: 1, minWidth: 260 }}>
                        <p style={{ fontSize: 15, fontWeight: 700, margin: "0 0 3px" }}>
                            How should posts leave the building?
                        </p>
                        <p style={{ fontSize: 12.5, color: "var(--text-muted)", margin: 0, maxWidth: "60ch" }}>
                            Still open. Flip it to see what changes: the credentials to collect, what blocks launch,
                            and what you give up. This is a decision aid, not a setting; it saves nothing.
                        </p>
                    </div>
                    <div style={{
                        display: "inline-flex", background: "rgba(0,0,0,.25)",
                        border: "1px solid rgba(255,255,255,.07)", borderRadius: 11,
                        padding: 3, gap: 3, flexShrink: 0,
                    }} role="group" aria-label="Publishing model">
                        {(Object.keys(ARCH) as ArchKey[]).map((k) => {
                            const on = arch === k;
                            return (
                                <button
                                    key={k} onClick={() => setArch(k)} aria-pressed={on}
                                    style={{
                                        appearance: "none", border: 0, cursor: "pointer", fontFamily: "inherit",
                                        fontSize: 12.5, fontWeight: 700, padding: "8px 15px", borderRadius: 8,
                                        background: on ? "var(--accent-orange)" : "transparent",
                                        color: on ? "#1a1a1c" : "var(--text-muted)",
                                        boxShadow: on ? "0 2px 12px rgba(233,141,32,.35)" : "none",
                                        transition: "all .18s", whiteSpace: "nowrap",
                                    }}
                                >{ARCH[k].name}</button>
                            );
                        })}
                    </div>
                </div>

                <div style={{
                    display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: 1, background: "rgba(255,255,255,.07)", borderRadius: 8, overflow: "hidden",
                }}>
                    {m.stats.map(([k, v, n]) => (
                        <div key={k} style={{ background: "var(--bg-darker)", padding: "12px 14px" }}>
                            <div style={{ fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(184,180,174,.3)", fontWeight: 700 }}>{k}</div>
                            <div style={{ fontFamily: MONO, fontSize: 19, fontWeight: 600, marginTop: 3, letterSpacing: "-0.02em" }}>{v}</div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 1 }}>{n}</div>
                        </div>
                    ))}
                </div>
            </div>

            <div style={{ marginBottom: 24 }}>
                <Callout tone={m.tone} title={m.title}>{m.body}</Callout>
            </div>

            {/* Live registry */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, ...SECT, marginTop: 0 }}>
                <span>Live feed status</span>
                <button
                    onClick={reload}
                    style={{
                        appearance: "none", background: "rgba(255,255,255,.04)",
                        border: "1px solid rgba(255,255,255,.07)", borderRadius: 6,
                        color: "var(--text-secondary)", cursor: "pointer", fontFamily: "inherit",
                        fontSize: 10.5, fontWeight: 700, padding: "3px 9px",
                        display: "inline-flex", alignItems: "center", gap: 5, textTransform: "none", letterSpacing: 0,
                    }}
                >
                    <RefreshCw size={11} /> Refresh
                </button>
                <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400, color: "var(--text-muted)", fontSize: 11 }}>
                    from <Code>GET /admin/integrations</Code>
                </span>
            </div>

            {loading && (
                <div style={{ ...CARD, display: "flex", alignItems: "center", gap: 10, color: "var(--text-muted)", fontSize: 13 }}>
                    <Loader size={15} className="spin" /> Reading the registry…
                </div>
            )}

            {!loading && fetchErr && (
                <Callout tone="crit" title="Could not read the integrations registry">
                    {fetchErr}. This is a failure to <em>measure</em> the feeds, not proof they are down.
                    An empty board would look identical to “no social feeds exist”, so nothing is drawn.
                </Callout>
            )}

            {!loading && !fetchErr && (
                <>
                    <FeedGroup
                        title="Write path: the only thing that can publish"
                        feeds={writeFeeds}
                        empty="No write path is registered yet. Until one is, nothing can post."
                    />
                    <FeedGroup
                        title="Read paths: analytics only, and they fail separately"
                        feeds={readFeeds}
                        empty="No read feeds registered."
                    />
                </>
            )}

            {/* Capability table */}
            <h2 style={SECT}>Capability ceiling: what each path can actually post</h2>
            <div style={{ marginBottom: 12 }}>
                <Callout tone="warn" title="The aggregator column is unverified">
                    Our <Code>upload-post.ts</Code> client was written against docs and has never made a live
                    call, so its response parsing is a guess. Treat every <strong style={{ color: "#f59e0b" }}>?</strong> as
                    something to confirm in a trial account before committing, not as a finding.
                </Callout>
            </div>
            <CapabilityTable />

            <p style={{ marginTop: 26, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,.07)", fontSize: 11.5, color: "rgba(184,180,174,.3)" }}>
                Read paths are the direct platform APIs under <em>every</em> model above. This decision only governs
                publishing. Verify from the CLI with <Code>npx tsx src/dev/social-probe.ts</Code>.
            </p>
        </div>
    );
}

function FeedGroup({ title, feeds, empty }: { title: string; feeds: Integration[]; empty: string }) {
    return (
        <>
            <h2 style={SECT}>{title}</h2>
            {feeds.length === 0 ? (
                <div style={{ ...CARD, fontSize: 12.5, color: "var(--text-muted)" }}>{empty}</div>
            ) : (
                <div style={{ display: "grid", gap: 10 }}>
                    {feeds.map((f) => {
                        const meta = FEED_ROLE[f.name];
                        const ok = f.status === "active" && f.credentials_ok;
                        const tone: keyof typeof TONE =
                            ok ? "ok" : f.status === "requested" ? "idle" : "crit";
                        const stripe = TONE[tone].fg;
                        return (
                            <div key={f.id ?? f.name} style={{
                                display: "flex", alignItems: "center", gap: 13,
                                padding: "13px 16px", background: "var(--bg-card)",
                                border: "1px solid rgba(255,255,255,.07)",
                                borderLeft: `3px solid ${stripe}`, borderRadius: 14,
                            }}>
                                <div style={{
                                    width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                                    display: "grid", placeItems: "center", fontFamily: MONO,
                                    fontSize: 13, fontWeight: 800, background: "rgba(255,255,255,.04)",
                                    color: "var(--text-secondary)",
                                }}>{meta?.ab ?? "??"}</div>

                                <div style={{ flexGrow: 1, minWidth: 0 }}>
                                    <div style={{ fontWeight: 600, fontSize: 13.5, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                        {f.display_name || meta?.label || f.name}
                                        <span style={{
                                            fontSize: 9.5, fontWeight: 800, letterSpacing: "0.1em",
                                            padding: "2px 7px", borderRadius: 4,
                                            background: meta?.role === "write" ? "rgba(233,141,32,.18)" : "rgba(0,201,215,.14)",
                                            color: meta?.role === "write" ? "var(--accent-amber)" : "#00c9d7",
                                        }}>{meta?.role === "write" ? "WRITE" : "READ"}</span>
                                    </div>
                                    {f.notes && (
                                        <div style={{
                                            fontSize: 11.5, color: "var(--text-muted)", marginTop: 2,
                                            overflow: "hidden", textOverflow: "ellipsis",
                                            display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
                                        }}>{f.notes}</div>
                                    )}
                                </div>

                                <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                                    <Pill tone={tone}>
                                        {ok ? "Active" : f.status === "requested" ? "Not set" : f.status}
                                    </Pill>
                                    <span style={{ fontFamily: MONO, fontSize: 10.5, color: "rgba(184,180,174,.3)" }}>
                                        {(f.env_vars ?? []).join(" · ") || "—"}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </>
    );
}

const CAPS: [string, React.ReactNode, React.ReactNode, string][] = [
    ["Single image / video", <Y key="y" />, <Y key="y2" />, "The baseline. Both fine."],
    ["Carousel (multi-image)", <Q key="q" note="one media object in our client" />, <Y key="y3" />, "Before/after and 5-exercise posts are carousels."],
    ["Stories", <Q key="q2" />, <Y key="y4" />, "Highest-frequency IG surface for a fitness brand."],
    ["Product tags / shopping", <N key="n" />, <Y key="y5" />, "Direct path from post to the rebounder PDP."],
    ["First comment (hashtag dump)", <Q key="q3" />, <Y key="y6" />, "Keeps 20 hashtags out of the visible caption."],
    ["Per-platform crop", <N key="n2" note="one media URL for all" />, <Y key="y7" />, "4:5 for IG, 9:16 for TikTok, 1:1 for FB."],
    ["Real API error on failure", <N key="n3" note="their error, not Meta's" />, <Y key="y8" />, "Debugging a silent drop through a proxy is painful."],
    ["Ships without app review", <Y key="y9" />, <N key="n4" note="Meta review + TikTok audit" />, "The strongest argument for the aggregator."],
];

function Y() { return <span style={{ color: "#22c55e", fontWeight: 700 }}>Yes</span>; }
function N({ note }: { note?: string }) {
    return (
        <span>
            <span style={{ color: "#f43f5e", fontWeight: 700 }}>No</span>
            {note && <small style={{ display: "block", color: "rgba(184,180,174,.3)", fontSize: 10.5 }}>{note}</small>}
        </span>
    );
}
function Q({ note }: { note?: string }) {
    return (
        <span>
            <span style={{ color: "#f59e0b", fontWeight: 700 }}>?</span>
            {note && <small style={{ display: "block", color: "rgba(184,180,174,.3)", fontSize: 10.5 }}>{note}</small>}
        </span>
    );
}

function CapabilityTable() {
    const th: React.CSSProperties = {
        textAlign: "left", fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase",
        color: "rgba(184,180,174,.3)", fontWeight: 700, padding: "10px 14px",
        background: "var(--bg-darker)", borderBottom: "1px solid rgba(255,255,255,.07)",
    };
    const td: React.CSSProperties = {
        padding: "10px 14px", borderBottom: "1px solid rgba(255,255,255,.04)",
        verticalAlign: "top", fontSize: 12,
    };
    return (
        <div style={{ overflowX: "auto", border: "1px solid rgba(255,255,255,.07)", borderRadius: 14 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 620 }}>
                <thead>
                    <tr>
                        <th style={th}>Post type / feature</th>
                        <th style={th}>Via aggregator</th>
                        <th style={th}>Direct API</th>
                        <th style={th}>Matters because</th>
                    </tr>
                </thead>
                <tbody>
                    {CAPS.map(([name, agg, dir, why]) => (
                        <tr key={name}>
                            <td style={{ ...td, fontWeight: 600 }}>{name}</td>
                            <td style={td}>{agg}</td>
                            <td style={td}>{dir}</td>
                            <td style={{ ...td, color: "var(--text-muted)" }}>{why}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
