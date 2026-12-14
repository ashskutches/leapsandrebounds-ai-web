"use client";

/**
 * Social → YouTube → Create. Edit plans to review, trim, approve or send back,
 * and renders to watch, grouped by where each plan is. Find a moment searches
 * the indexed footage. Plans are written from an idea on the Ideas tab.
 */

import React, { useEffect } from "react";
import Link from "next/link";
import { Clapperboard } from "lucide-react";
import { useStudio } from "../../studio";
import { Empty, Loading, SECT } from "../../ui";
import type { VideoPlan } from "../../api";
import { MomentSearch, NOTHING_PUBLISHES, PlanCard, useVideo } from "../parts";

const GROUPS: { key: string; label: string; test: (p: VideoPlan) => boolean }[] = [
    { key: "review", label: "To review", test: (p) => p.status === "draft" },
    { key: "render", label: "Approved, ready to render", test: (p) => p.status === "approved" && p.render_status !== "done" },
    { key: "done", label: "Rendered", test: (p) => p.status === "approved" && p.render_status === "done" },
    { key: "back", label: "Sent back", test: (p) => p.status === "rejected" },
];

export default function YouTubeCreatePage() {
    const { toast } = useStudio();
    const { ideas, plans, replacePlan } = useVideo(toast);
    const title = (p: VideoPlan) => ideas?.find(i => i.id === p.idea_id)?.title ?? p.edl.title;
    const live = plans.filter(p => p.status !== "superseded");

    // Ideas links here as #plan-<id>; scroll to it once plans load.
    useEffect(() => {
        if (!live.length || !window.location.hash) return;
        document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [live.length]);

    return (
        <div>
            {NOTHING_PUBLISHES}
            {ideas === null ? <div style={{ marginTop: 16 }}><Loading>Loading plans…</Loading></div>
                : !live.length ? (
                    <div style={{ marginTop: 16 }}>
                        <Empty icon={Clapperboard} title="No edit plans yet">
                            Pick a video idea on the <Link href="/social/youtube/ideas" style={{ color: "var(--accent-amber)" }}>Ideas</Link> tab
                            and press Write edit plan. It shows up here to review.
                        </Empty>
                    </div>
                )
                : GROUPS.map(g => {
                    const rows = live.filter(g.test);
                    if (!rows.length) return null;
                    return (
                        <section key={g.key}>
                            <div style={SECT}>{g.label} · {rows.length}</div>
                            {rows.map(p => (
                                <div key={p.id} id={`plan-${p.id}`} style={{ scrollMarginTop: 80 }}>
                                    <div style={{ fontSize: 13, fontWeight: 700, margin: "14px 0 -4px" }}>{title(p)}</div>
                                    <PlanCard plan={p} onChange={replacePlan} toast={toast} />
                                </div>
                            ))}
                        </section>
                    );
                })}

            <div style={SECT}>Find a moment</div>
            <MomentSearch toast={toast} />
        </div>
    );
}
