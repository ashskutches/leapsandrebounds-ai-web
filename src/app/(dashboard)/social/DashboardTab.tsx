"use client";

/**
 * Social → Dashboard. Where the Studio opens.
 *
 * This replaced the Performance tab, which was an illustrative mock: one
 * platform row carried invented follower and engagement numbers, labelled as
 * such. Everything here is read live from the Studio's own tables (posts, ideas,
 * video) and the integrations registry. What nothing can measure yet, follower
 * counts, reach and engagement, is drawn as a dash and says why, because a dash
 * and a zero are indistinguishable in a tool response and only one of them is
 * true.
 *
 * Top to bottom it answers: what is waiting on me, what has gone out, what is
 * coming up, and how each platform and the video pipeline stand.
 */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, Send, Sparkles, Film, AlertTriangle, PenLine } from "lucide-react";
import * as api from "./api";
import { CARD, SECT, MONO, Pill, Callout, Loading, platformLabel, fmtDateTime, relTime } from "./ui";
import { FEED_ROLE, feedOk, useStudio } from "./studio";

const DAY = 86400_000;

/** Publishing platform id → the registry row that reads its analytics. */
const READ_FEED: Record<string, string> = {
    instagram: "instagram_graph",
    facebook:  "facebook_page",
    tiktok:    "tiktok",
    youtube:   "youtube_data",
};

const sentAt = (p: api.Post) => new Date(p.reviewed_at ?? p.updated_at).getTime();
const isSent = (p: api.Post) => p.status === "scheduled" || p.status === "published";

interface VideoSide {
    status: api.VideoStatus | null;
    ideas: api.VideoIdea[];
    plans: api.VideoPlan[];
    error: string | null;
}

export default function DashboardTab() {
    const { posts: postsState, feeds } = useStudio();
    const posts = postsState.posts;

    const [ideas, setIdeas] = useState<api.Idea[] | null>(null);
    const [ideasErr, setIdeasErr] = useState<string | null>(null);
    const [video, setVideo] = useState<VideoSide | null>(null);

    useEffect(() => {
        let live = true;
        api.getIdeas({ status: ["new", "saved"], limit: 200 })
            .then(({ ideas }) => { if (live) setIdeas(ideas ?? []); })
            .catch((e) => { if (live) setIdeasErr(api.errMsg(e)); });
        // Three independent reads: one failing must not blank the other two.
        Promise.allSettled([api.videoStatus(), api.videoIdeas(), api.videoPlans()]).then(([s, i, p]) => {
            if (!live) return;
            const failed = [s, i, p].find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
            setVideo({
                status: s.status === "fulfilled" ? s.value : null,
                ideas:  i.status === "fulfilled" ? i.value : [],
                plans:  p.status === "fulfilled" ? p.value : [],
                error:  failed ? api.errMsg(failed.reason) : null,
            });
        });
        return () => { live = false; };
    }, []);

    const [now] = useState(() => Date.now());
    const n = useMemo(() => {
        const by = (s: api.PostStatus) => posts.filter((p) => p.status === s);
        const sent28 = posts.filter((p) => isSent(p) && now - sentAt(p) < 28 * DAY);
        const upcoming = by("scheduled")
            .filter((p) => p.schedule_at && new Date(p.schedule_at).getTime() > now)
            .sort((a, b) => new Date(a.schedule_at!).getTime() - new Date(b.schedule_at!).getTime());
        const recent = posts.filter(isSent).sort((a, b) => sentAt(b) - sentAt(a));
        return {
            drafts: by("draft").length,
            waiting: by("in_review").length,
            back: by("changes_requested").length,
            failed: by("failed").length,
            published28: sent28.filter((p) => p.status === "published").length,
            sent28,
            upcoming,
            recent,
        };
    }, [posts, now]);

    const ideaN = useMemo(() => {
        if (!ideas) return null;
        return {
            fresh: ideas.filter((i) => i.status === "new").length,
            saved: ideas.filter((i) => i.status === "saved").length,
            expiring: ideas.filter((i) => i.days_left != null && i.days_left >= 0 && i.days_left <= 3).length,
        };
    }, [ideas]);

    const videoN = useMemo(() => {
        if (!video) return null;
        return {
            freshIdeas: video.ideas.filter((i) => i.status === "new").length,
            toReview: video.plans.filter((p) => p.status === "draft").length,
            rendering: video.plans.filter((p) => p.render_status && !["done", "failed"].includes(p.render_status)).length,
            rendered: video.plans.filter((p) => p.render_status === "done" || !!p.render_url).length,
        };
    }, [video]);

    if (postsState.loading) return <Loading>Reading the Studio…</Loading>;

    // A failed read is unknown, never zero: post-derived figures draw as a dash.
    const pe = postsState.error;
    const pv = (v: number) => (pe ? undefined : v);

    return (
        <div>
            {postsState.error && (
                <div style={{ marginBottom: 16 }}>
                    <Callout tone="crit" title="Could not read posts">{postsState.error} The post counts below are unknown, not zero.</Callout>
                </div>
            )}

            {/* ── Needs you ─────────────────────────────────────────────── */}
            <h2 style={{ ...SECT, marginTop: 0 }}>Needs you</h2>
            <div style={GRID}>
                <Tile href="/social/posts" icon={Clock} k="Waiting for approval" v={pv(n.waiting)} err={pe} d="posts someone has to approve" hot={n.waiting > 0} />
                <Tile href="/social/posts" icon={AlertTriangle} k="Sent back or failed" v={pv(n.back + n.failed)} err={pe}
                      d={n.failed ? `${n.failed} failed to publish` : "drafts with requested changes"} hot={n.failed > 0} />
                <Tile href="/social/ideas" icon={Sparkles} k="New ideas" v={ideaN?.fresh} err={ideasErr}
                      d={ideaN?.expiring ? `${ideaN.expiring} closing within 3 days` : "not yet looked at"} hot={!!ideaN?.expiring} />
                <Tile href="/social/video" icon={Film} k="Video plans to review" v={video?.error ? undefined : videoN?.toReview} err={video?.error}
                      d="edit plans waiting for a yes" />
            </div>

            {/* ── Output ────────────────────────────────────────────────── */}
            <h2 style={SECT}>Pipeline</h2>
            <div style={{ ...CARD, padding: 0, display: "flex", flexWrap: "wrap", overflow: "hidden" }}>
                {([
                    ["Ideas to use", ideaN ? ideaN.fresh + ideaN.saved : undefined, "new and saved", "/social/ideas"],
                    ["Drafts", pv(n.drafts + n.back), "being written", "/social/posts"],
                    ["Waiting", pv(n.waiting), "for approval", "/social/posts"],
                    ["Scheduled", pv(n.upcoming.length), "queued to go out", "/social/posts"],
                    ["Sent · 28d", pv(n.sent28.length), `${n.published28} confirmed published`, "/social/posts"],
                ] as [string, number | undefined, string, string][]).map(([k, v, d, href], i, all) => (
                    <Link key={k} href={href} style={{
                        flex: "1 1 150px", padding: "14px 16px", textDecoration: "none", color: "inherit",
                        borderRight: i < all.length - 1 ? "1px solid rgba(255,255,255,.06)" : "none",
                        display: "flex", alignItems: "center", gap: 10,
                    }}>
                        <div style={{ flexGrow: 1 }}>
                            <div style={KEY}>{k}</div>
                            <div style={BIG}>{v ?? "—"}</div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{d}</div>
                        </div>
                        {i < all.length - 1 && <ArrowRight size={14} color="rgba(184,180,174,.25)" />}
                    </Link>
                ))}
            </div>

            {/* ── Coming up / recently sent ─────────────────────────────── */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18 }}>
                <div>
                    <h2 style={SECT}>Coming up</h2>
                    <PostList
                        rows={n.upcoming.slice(0, 6)}
                        when={(p) => fmtDateTime(p.schedule_at)}
                        empty="Nothing scheduled. Approved posts land here with their go-out time."
                    />
                </div>
                <div>
                    <h2 style={SECT}>Recently sent</h2>
                    <PostList
                        rows={n.recent.slice(0, 6)}
                        when={(p) => `${p.status === "published" ? "Published" : "Approved"} ${relTime(p.reviewed_at ?? p.updated_at)}`}
                        empty="Nothing has gone out from the Studio yet."
                    />
                </div>
            </div>

            {/* ── By platform ───────────────────────────────────────────── */}
            <h2 style={SECT}>By platform</h2>
            <PlatformTable posts={posts} sent28={n.sent28} upcoming={n.upcoming} feeds={feeds} />

            {/* ── Video ─────────────────────────────────────────────────── */}
            <h2 style={SECT}>Video</h2>
            {!video ? <Loading>Reading the video library…</Loading> : (
                <div style={GRID}>
                    <Tile href="/social/video" k="Footage indexed" v={video.status ? `${video.status.library.hours_indexed.toFixed(1)}h` : undefined}
                          err={video.status ? null : video.error} d={video.status ? `${video.status.segments.toLocaleString()} moments found` : ""} />
                    <Tile href="/social/video" k="Video ideas" v={videoN?.freshIdeas} d="new, not yet planned" />
                    <Tile href="/social/video" k="Rendering" v={videoN?.rendering} d="cuts in progress" />
                    <Tile href="/social/video" k="Rendered" v={videoN?.rendered} d="finished cuts in Drive" />
                </div>
            )}

            <p style={{ marginTop: 26, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,.07)", fontSize: 11.5, color: "rgba(184,180,174,.35)" }}>
                Followers, reach and engagement need each platform&apos;s read token, set on the{" "}
                <Link href="/social/connections" style={{ color: "var(--text-muted)" }}>Connections</Link> page.
                Until one is connected its columns stay a dash, which means unmeasured, not zero.
            </p>
        </div>
    );
}

// ── Pieces ──────────────────────────────────────────────────────────────────

const GRID: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 };
const KEY: React.CSSProperties = { fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(184,180,174,.4)", fontWeight: 700 };
const BIG: React.CSSProperties = { fontFamily: MONO, fontSize: 24, fontWeight: 600, letterSpacing: "-0.025em", margin: "5px 0 1px", fontVariantNumeric: "tabular-nums" };

function Tile({ k, v, d, href, icon: Icon, hot, err }: {
    k: string; v: number | string | undefined; d: string; href: string;
    icon?: React.ElementType; hot?: boolean; err?: string | null;
}) {
    return (
        <Link href={href} style={{
            ...CARD, padding: "14px 16px", textDecoration: "none", color: "inherit", display: "block",
            borderLeft: hot ? "3px solid #f59e0b" : CARD.border as string,
        }}>
            <div style={{ ...KEY, display: "flex", alignItems: "center", gap: 6 }}>
                {Icon && <Icon size={11} />}{k}
            </div>
            <div style={{ ...BIG, color: hot ? "#f59e0b" : v === undefined ? "rgba(184,180,174,.3)" : undefined }}>
                {v === undefined ? "—" : v}
            </div>
            <div style={{ fontSize: 11, color: err ? "#f43f5e" : "var(--text-muted)" }} title={err ?? undefined}>
                {err ? "could not read" : d}
            </div>
        </Link>
    );
}

function PostList({ rows, when, empty }: { rows: api.Post[]; when: (p: api.Post) => string; empty: string }) {
    if (!rows.length) return <div style={{ ...CARD, fontSize: 12.5, color: "var(--text-muted)" }}>{empty}</div>;
    return (
        <div style={{ ...CARD, padding: 0, overflow: "hidden" }}>
            {rows.map((p, i) => {
                const img = api.postImage(p);
                return (
                    <Link key={p.id} href="/social/posts" style={{
                        display: "flex", alignItems: "center", gap: 12, padding: "10px 14px",
                        textDecoration: "none", color: "inherit",
                        borderTop: i ? "1px solid rgba(255,255,255,.05)" : "none",
                    }}>
                        <div style={{
                            width: 38, height: 38, borderRadius: 8, flexShrink: 0, overflow: "hidden",
                            background: "rgba(255,255,255,.04)", display: "grid", placeItems: "center",
                        }}>
                            {img
                                // eslint-disable-next-line @next/next/no-img-element
                                ? <img src={img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                : <PenLine size={14} color="rgba(184,180,174,.3)" />}
                        </div>
                        <div style={{ minWidth: 0, flexGrow: 1 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {p.idea_title || p.caption.slice(0, 80) || "Untitled post"}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                {p.platforms.map(platformLabel).join(" · ")} · {when(p)}
                            </div>
                        </div>
                        {p.status === "published" ? <Pill tone="ok">Published</Pill> : <Pill tone="info"><Send size={10} /> Scheduled</Pill>}
                    </Link>
                );
            })}
        </div>
    );
}

function PlatformTable({ posts, sent28, upcoming, feeds }: {
    posts: api.Post[]; sent28: api.Post[]; upcoming: api.Post[];
    feeds: ReturnType<typeof useStudio>["feeds"];
}) {
    const ids = ["instagram", "facebook", "tiktok", "youtube"];
    const count = (list: api.Post[], id: string) => list.filter((p) => p.platforms.includes(id)).length;
    const lastSent = (id: string) => posts.filter((p) => isSent(p) && p.platforms.includes(id)).sort((a, b) => sentAt(b) - sentAt(a))[0];

    const th: React.CSSProperties = {
        textAlign: "left", fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase",
        color: "rgba(184,180,174,.3)", fontWeight: 700, padding: "10px 14px",
        background: "var(--bg-darker)", borderBottom: "1px solid rgba(255,255,255,.07)",
    };
    const td: React.CSSProperties = { padding: "10px 14px", borderBottom: "1px solid rgba(255,255,255,.04)", fontSize: 12.5 };
    const num: React.CSSProperties = { ...td, fontFamily: MONO, fontVariantNumeric: "tabular-nums", textAlign: "right" };
    const dash = <span style={{ color: "rgba(184,180,174,.3)" }}>—</span>;

    return (
        <div style={{ overflowX: "auto", border: "1px solid rgba(255,255,255,.07)", borderRadius: 14 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 680 }}>
                <thead>
                    <tr>
                        <th style={th}>Platform</th>
                        <th style={{ ...th, textAlign: "right" }}>Sent 28d</th>
                        <th style={{ ...th, textAlign: "right" }}>Scheduled</th>
                        <th style={th}>Last sent</th>
                        <th style={th}>Analytics feed</th>
                        <th style={{ ...th, textAlign: "right" }}>Followers</th>
                        <th style={{ ...th, textAlign: "right" }}>Eng. rate</th>
                    </tr>
                </thead>
                <tbody>
                    {ids.map((id) => {
                        const feed = feeds.read.find((f) => f.name === READ_FEED[id]);
                        const ok = feedOk(feed);
                        const last = lastSent(id);
                        // YouTube is not a Studio publishing target; its cuts render to Drive from Video.
                        const publishes = id !== "youtube";
                        return (
                            <tr key={id}>
                                <td style={{ ...td, fontWeight: 600 }}>{id === "youtube" ? "YouTube" : platformLabel(id)}</td>
                                <td style={num}>{publishes ? count(sent28, id) : dash}</td>
                                <td style={num}>{publishes ? count(upcoming, id) : dash}</td>
                                <td style={{ ...td, color: "var(--text-muted)" }}>
                                    {publishes ? (last ? relTime(last.reviewed_at ?? last.updated_at) : "never") : "renders to Drive"}
                                </td>
                                <td style={td}>
                                    {feeds.loading ? dash : feeds.error ? <Pill tone="crit">Unread</Pill>
                                        : feed
                                            ? <Pill tone={ok ? "ok" : feed.status === "requested" ? "idle" : "crit"}>
                                                  {ok ? "Active" : feed.status === "requested" ? "Not set" : feed.status}
                                              </Pill>
                                            : <Pill tone="idle" title={FEED_ROLE[READ_FEED[id]]?.label}>No row</Pill>}
                                </td>
                                {/* No read path returns these to the dashboard yet, connected or not.
                                    A dash until one does; never a guess. */}
                                <td style={num}>{dash}</td>
                                <td style={num}>{dash}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
