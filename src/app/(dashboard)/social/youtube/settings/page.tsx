"use client";

/**
 * Social → YouTube → Settings. What the YouTube section is connected to, the
 * footage library the ideas and plans are built from, and the competitor
 * channels research watches.
 */

import React, { useEffect, useState } from "react";
import { useStudio } from "../../studio";
import { CARD, MONO, Pill, SECT, type Tone } from "../../ui";
import { getYouTubeChannel, errMsg, type YouTubeChannel } from "../../api";
import { Library, Watchlist, useVideo } from "../parts";

export default function YouTubeSettingsPage() {
    const { toast } = useStudio();
    const { status, load } = useVideo(toast);
    const [channel, setChannel] = useState<YouTubeChannel | null>(null);
    const [channelErr, setChannelErr] = useState<string | null>(null);

    useEffect(() => {
        getYouTubeChannel().then(setChannel).catch((e) => setChannelErr(errMsg(e)));
    }, []);

    return (
        <div>
            <div style={{ ...SECT, marginTop: 0 }}>Connections</div>
            <div style={{ ...CARD, padding: 0 }}>
                <Row name="YouTube channel" detail={
                    channel ? <>{channel.title} {channel.custom_url ? `(${channel.custom_url})` : ""} · <span style={{ fontFamily: MONO }}>{channel.id}</span>
                        {channel.quota_status ? ` · ${channel.quota_status.used} of ${channel.quota_status.budget} API units used today` : ""}</>
                        : channelErr ?? "Checking…"
                } tone={channel ? "ok" : channelErr ? "crit" : "idle"} state={channel ? "Connected" : channelErr ? "Failed" : "Checking"}
                    note="Channel totals and every upload's views, likes and comments. Read with an API key." />
                <Row name="YouTube Analytics" tone="warn" state="Not connected"
                    detail="Watch time, views over time and subscribers gained per day."
                    note="Needs a one time sign in with the Google account that owns the channel. Until then Performance shows channel totals, uploads and website traffic, and keeps its own daily subscriber count." />
                <Row name="Website traffic" tone="ok" state="Google Analytics"
                    detail="Visits, purchases and revenue the website gets from YouTube." note="Shown on Performance against the same weeks last year." />
                <Row name="Publishing" tone="idle" state="By hand" last
                    detail="Approved plans render to an MP4 in Drive. Upload it to YouTube yourself."
                    note="Nothing in this section posts to YouTube." />
            </div>

            <div style={SECT}>Footage library</div>
            <Library status={status} reload={load} toast={toast} />

            <div style={SECT}>Competitor watchlist</div>
            <Watchlist toast={toast} />
        </div>
    );
}

function Row({ name, detail, note, tone, state, last }: {
    name: string; detail: React.ReactNode; note: string; tone: Tone; state: string; last?: boolean;
}) {
    return (
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", padding: "14px 18px", borderBottom: last ? "none" : "1px solid rgba(255,255,255,.06)", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{name}</div>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>{detail}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 3, lineHeight: 1.5 }}>{note}</div>
            </div>
            <Pill tone={tone}>{state}</Pill>
        </div>
    );
}
