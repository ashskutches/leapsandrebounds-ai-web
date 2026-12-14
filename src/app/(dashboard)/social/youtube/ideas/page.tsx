"use client";

/**
 * Social → YouTube → Ideas. Video ideas from YouTube signals (our channel,
 * the competitor watchlist), each built on real moments in the footage
 * library. "Write edit plan" makes a plan to review in Create.
 */

import React, { useState } from "react";
import Link from "next/link";
import { Film, Sparkles } from "lucide-react";
import { useStudio } from "../../studio";
import { Btn, CARD, Empty, INPUT, Loading } from "../../ui";
import { videoGenerateIdeas, videoPlanIdea, videoUpdateIdea, errMsg } from "../../api";
import { IdeaRow, useVideo } from "../parts";

export default function YouTubeIdeasPage() {
    const { toast } = useStudio();
    const { status, ideas, plans, load } = useVideo(toast);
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

    const enough = (status?.segments ?? 0) >= 10;
    const shown = (ideas ?? []).filter(i => showDismissed || i.status !== "dismissed");

    return (
        <div>
            <div style={{ ...CARD, display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input value={focus} onChange={e => setFocus(e.target.value)} placeholder="Optional focus, e.g. balance for seniors, holiday Shorts" style={{ ...INPUT, flex: "1 1 240px" }} />
                <Btn kind="primary" icon={Sparkles} busy={generating} disabled={!enough}
                    title={enough ? undefined : "Index some footage first (Settings)"} onClick={generate}>Get video ideas</Btn>
            </div>
            {ideas === null ? <div style={{ marginTop: 12 }}><Loading>Loading ideas…</Loading></div>
                : !shown.length ? (
                    <div style={{ marginTop: 12 }}>
                        <Empty icon={Film} title={enough ? "No video ideas yet" : "Index footage first"}
                            action={!enough ? <Link href="/social/youtube/settings"><Btn kind="primary">Go to Settings</Btn></Link> : undefined}>
                            {enough ? "Get video ideas to see what to make from the footage you have."
                                : "Ideas are built from real moments in the footage library. Index a sample in Settings first."}
                        </Empty>
                    </div>
                )
                : shown.map(i => (
                    <IdeaRow key={i.id} idea={i} plans={plans.filter(p => p.idea_id === i.id)} busy={planning === i.id}
                        onPlan={() => plan(i.id)}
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
