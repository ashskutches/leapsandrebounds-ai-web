"use client";

/**
 * The pieces of Social → YouTube: making new YouTube videos and Shorts from
 * footage L&R already owns. Each tab page composes the ones it needs:
 *
 *   Ideas:    video ideas from YouTube signals, each built on real moments
 *   Create:   edit plans (clips, captions, title, description) to review,
 *             trim, approve or send back; renders; find a moment
 *   Settings: the footage library index (budget capped) and the competitor
 *             watchlist
 *
 * Nothing here publishes. Renders land in Drive for a person to watch and
 * upload by hand. Server: leapsandrebounds-ai-api /admin/social/video (docs/VIDEO.md).
 * This was one long Video page, in Social and then briefly in Content; it was
 * split into the YouTube tabs on 2026-12-14.
 */

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Film, Search, Sparkles, Play, Check, Undo2, Clapperboard, Trash2, RefreshCw, X } from "lucide-react";
import { CARD, INPUT, LABEL, Pill, Callout, Btn, Loading, Modal, useVisibleInterval, relTime, type ToastFn } from "../ui";
import {
    videoStatus, videoIndex, videoSearch, videoIdeas,
    videoPlans, videoSavePlan, videoApprovePlan, videoRejectPlan, videoRender, videoWatchlist, videoAddWatch,
    videoRemoveWatch, driveVideoUrl, errMsg,
    type VideoStatus, type VideoIdea, type VideoPlan, type VideoSegmentHit, type VideoEdl,
} from "../api";

const money = (cents: number | null | undefined) => (cents == null ? "?" : `$${(cents / 100).toFixed(2)}`);
const ts = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export function ClipPreview({ fileId, from, to, vertical }: { fileId: string; from: number; to: number; vertical?: boolean }) {
    return (
        <video
            src={driveVideoUrl(fileId, from, to)} controls preload="none" playsInline
            style={{ width: "100%", maxWidth: vertical ? 220 : 420, borderRadius: 10, background: "#000", display: "block" }}
        />
    );
}

// ── Library ─────────────────────────────────────────────────────────────────

export function Library({ status, reload, toast }: { status: VideoStatus | null; reload: () => void; toast: ToastFn }) {
    const [busy, setBusy] = useState(false);
    const [budget, setBudget] = useState(20);
    if (!status) return <Loading>Reading the library…</Loading>;
    const L = status.library;
    const running = !!status.active_run;
    const last = status.runs[0];

    const start = async (mode: "sample" | "backfill") => {
        setBusy(true);
        try {
            await videoIndex(mode === "sample" ? { mode, max_files: 5, budget_cents: 300 } : { mode, budget_cents: budget * 100 });
            toast(mode === "sample" ? "Indexing a 5 video sample" : `Indexing up to ${money(budget * 100)} of footage`);
            reload();
        } catch (e) { toast("Could not start indexing", errMsg(e), true); }
        setBusy(false);
    };

    return (
        <div style={CARD}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "baseline" }}>
                <Stat n={L.indexed ?? 0} label={`of ${L.total} videos indexed`} />
                <Stat n={L.hours_indexed} label="hours of footage" />
                <Stat n={status.segments} label="moments" />
                <Stat n={status.cost_per_hour_cents != null ? money(status.cost_per_hour_cents) : "?"} label="per hour to index" />
                <Stat n={money(L.cost_cents)} label="spent so far" />
            </div>
            <p style={{ fontSize: 12.5, color: "var(--text-muted)", margin: "10px 0 12px", lineHeight: 1.55 }}>
                Indexing watches each Drive video once and records every moment: what happens, what is said, the exercise, who it suits,
                and whether there is copyrighted music. {L.pending ? `${L.pending} videos still to index.` : ""}
                {L.failed ? ` ${L.failed} failed.` : ""}{L.skipped ? ` ${L.skipped} too large.` : ""}
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <Btn kind="primary" icon={Film} busy={busy} disabled={running} onClick={() => start("sample")}>Index a sample (5)</Btn>
                <select value={budget} onChange={e => setBudget(Number(e.target.value))} style={{ ...INPUT, width: "auto", padding: "7px 10px" }}
                    aria-label="Indexing budget">
                    {[5, 10, 20, 40, 80].filter(d => d * 100 <= status.max_run_cents).map(d => <option key={d} value={d}>${d} budget</option>)}
                </select>
                <Btn icon={Film} busy={busy} disabled={running || !L.pending} onClick={() => start("backfill")}>Index more</Btn>
                <Btn kind="subtle" icon={RefreshCw} onClick={reload} small>Refresh</Btn>
            </div>
            {last && (
                <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "12px 0 0" }}>
                    {running ? "Indexing now: " : "Last run: "}
                    {last.files_done} videos, {ts(Number(last.seconds_done))} of footage, {money(Number(last.spent_cents))} of {money(Number(last.budget_cents))}
                    {last.stop_reason ? `. Stopped: ${last.stop_reason}` : ""}{last.error ? `. Error: ${last.error}` : ""} ({relTime(last.started_at)})
                </p>
            )}
        </div>
    );
}

function Stat({ n, label }: { n: React.ReactNode; label: string }) {
    return (
        <div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text-primary)" }}>{n}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{label}</div>
        </div>
    );
}

// ── Search ──────────────────────────────────────────────────────────────────

export function MomentSearch({ toast }: { toast: ToastFn }) {
    const [q, setQ] = useState("");
    const [hits, setHits] = useState<VideoSegmentHit[] | null>(null);
    const [busy, setBusy] = useState(false);
    const go = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!q.trim()) return;
        setBusy(true);
        try { setHits((await videoSearch(q)).hits); } catch (err) { toast("Search failed", errMsg(err), true); }
        setBusy(false);
    };
    return (
        <div style={CARD}>
            <form onSubmit={go} style={{ display: "flex", gap: 8 }}>
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a moment: gentle march for seniors, smiling customer, lymphatic…" style={INPUT} />
                <Btn kind="primary" icon={Search} busy={busy} type="submit">Search</Btn>
            </form>
            {hits && !hits.length && <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 12 }}>No moments match yet.</p>}
            {hits && hits.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12, marginTop: 14 }}>
                    {hits.map(h => (
                        <div key={h.id} style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                            {h.source && <ClipPreview fileId={h.source.file_id} from={h.start_s} to={h.end_s} vertical={h.source.orientation === "vertical"} />}
                            <div style={{ marginTop: 6, lineHeight: 1.45 }}>
                                <strong style={{ color: "var(--text-primary)" }}>{h.exercise || h.description.slice(0, 50)}</strong>
                                {h.hook && <> <Pill tone="ok">hook</Pill></>}
                                <div>{h.description}</div>
                                <div style={{ color: "var(--text-muted)" }}>{h.source?.file_name} at {ts(h.start_s)} to {ts(h.end_s)}</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ── Plan editor ─────────────────────────────────────────────────────────────

export function PlanCard({ plan, onChange, toast }: { plan: VideoPlan; onChange: (p: VideoPlan) => void; toast: ToastFn }) {
    const [edl, setEdl] = useState<VideoEdl>(plan.edl);
    const [dirty, setDirty] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [sendBack, setSendBack] = useState(false);
    const [feedback, setFeedback] = useState("");
    const draft = plan.status === "draft";
    const vertical = edl.aspect === "9:16";

    const set = (patch: Partial<VideoEdl>) => { setEdl({ ...edl, ...patch }); setDirty(true); };
    const setClip = (i: number, patch: Record<string, unknown>) =>
        set({ clips: edl.clips.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
    const act = async (name: string, fn: () => Promise<VideoPlan>, ok: string) => {
        setBusy(name);
        try { const next = await fn(); setEdl(next.edl); setDirty(false); onChange(next); toast(ok); }
        catch (e) { toast("That did not work", errMsg(e), true); }
        setBusy(null);
    };

    return (
        <div style={{ ...CARD, marginTop: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 10 }}>
                <Pill tone={plan.status === "approved" ? "ok" : plan.status === "rejected" ? "crit" : "info"}>{plan.status}</Pill>
                <Pill tone="idle">{edl.format === "short" ? "Short" : "Long video"} · {ts(plan.duration_s)}</Pill>
                <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Plan v{plan.version}</span>
            </div>
            {plan.errors.length > 0 && <Callout tone="crit" title="Fix before approving">{plan.errors.join(". ")}</Callout>}
            {plan.warnings.length > 0 && <div style={{ marginTop: 8 }}><Callout tone="warn" title="Worth a look">{plan.warnings.join(". ")}</Callout></div>}

            <label style={{ ...LABEL, marginTop: 12 }}>Title</label>
            <input value={edl.title} disabled={!draft} onChange={e => set({ title: e.target.value })} style={INPUT} />
            <label style={{ ...LABEL, marginTop: 10 }}>On-screen hook (first 3 seconds)</label>
            <input value={edl.hook_text} disabled={!draft} onChange={e => set({ hook_text: e.target.value })} style={INPUT} />

            <label style={{ ...LABEL, marginTop: 12 }}>Clips</label>
            <div style={{ display: "grid", gap: 12 }}>
                {plan.clips.map((c, i) => {
                    const e = edl.clips[i];
                    if (!e) return null;
                    return (
                        <div key={`${c.segment_id}-${i}`} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start", borderTop: "1px solid rgba(255,255,255,.06)", paddingTop: 10 }}>
                            {c.file_id && <div style={{ flex: "0 0 auto", width: vertical ? 160 : 260, maxWidth: "100%" }}>
                                <ClipPreview fileId={c.file_id} from={e.in_s} to={e.out_s} vertical={vertical} />
                            </div>}
                            <div style={{ flex: "1 1 220px", minWidth: 0, fontSize: 12, color: "var(--text-secondary)" }}>
                                <strong style={{ color: "var(--text-primary)" }}>{i + 1}. {c.segment?.description ?? "Moment"}</strong>
                                <div style={{ color: "var(--text-muted)", margin: "2px 0 6px" }}>{c.file_name}</div>
                                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                    <span>From</span>
                                    <input type="number" step={0.5} value={e.in_s} disabled={!draft} style={{ ...INPUT, width: 80, padding: "5px 8px" }}
                                        onChange={ev => setClip(i, { in_s: Number(ev.target.value) })} />
                                    <span>to</span>
                                    <input type="number" step={0.5} value={e.out_s} disabled={!draft} style={{ ...INPUT, width: 80, padding: "5px 8px" }}
                                        onChange={ev => setClip(i, { out_s: Number(ev.target.value) })} />
                                    <span style={{ color: "var(--text-muted)" }}>sec (moment runs {c.segment ? `${c.segment.start_s} to ${c.segment.end_s}` : "?"})</span>
                                </div>
                                <input value={e.caption} disabled={!draft} placeholder="Caption" style={{ ...INPUT, marginTop: 6, padding: "6px 9px" }}
                                    onChange={ev => setClip(i, { caption: ev.target.value })} />
                                {draft && edl.clips.length > 1 && (
                                    <Btn kind="subtle" small icon={Trash2} style={{ marginTop: 4 }}
                                        onClick={() => set({ clips: edl.clips.filter((_, j) => j !== i) })}>Remove clip</Btn>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            <label style={{ ...LABEL, marginTop: 12 }}>YouTube description</label>
            <textarea value={edl.description} disabled={!draft} rows={5} onChange={e => set({ description: e.target.value })} style={INPUT} />
            {edl.voiceover.script && <>
                <label style={{ ...LABEL, marginTop: 10 }}>Voiceover script (to record; not generated)</label>
                <p style={{ fontSize: 12.5, color: "var(--text-secondary)", whiteSpace: "pre-wrap", margin: 0 }}>{edl.voiceover.script}</p>
            </>}
            <p style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 10 }}>
                Music: {edl.music.mood || "none"}. No music is added until a licensed library is connected; the render uses the clips&apos; own sound.
            </p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
                {draft && dirty && <Btn icon={Check} busy={busy === "save"} onClick={() => act("save", () => videoSavePlan(plan.id, edl), "Plan saved")}>Save edits</Btn>}
                {draft && <Btn kind="primary" icon={Check} busy={busy === "approve"} disabled={dirty || plan.errors.length > 0}
                    title={dirty ? "Save your edits first" : undefined}
                    onClick={() => act("approve", () => videoApprovePlan(plan.id), "Plan approved")}>Approve plan</Btn>}
                {draft && <Btn kind="danger" icon={Undo2} onClick={() => setSendBack(true)}>Send back</Btn>}
                {plan.status === "approved" && plan.render_status !== "rendering" && (
                    <Btn kind="primary" icon={Clapperboard} busy={busy === "render"}
                        onClick={() => act("render", () => videoRender(plan.id), "Rendering started. This takes a few minutes.")}>
                        {plan.render_status === "done" ? "Render again" : "Render video"}
                    </Btn>
                )}
            </div>
            {plan.render_status === "rendering" && <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 10 }}>Rendering… this page updates when it is done.</p>}
            {plan.render_status === "failed" && <div style={{ marginTop: 10 }}><Callout tone="crit" title="Render failed">{plan.render_error}</Callout></div>}
            {plan.render_status === "done" && plan.render_file_id && (
                <div style={{ marginTop: 12 }}>
                    <label style={LABEL}>Rendered video (saved in Drive, not published)</label>
                    <video src={driveVideoUrl(plan.render_file_id)} controls playsInline preload="metadata"
                        style={{ width: "100%", maxWidth: vertical ? 300 : 640, borderRadius: 10, background: "#000" }} />
                    {plan.render_url && <a href={plan.render_url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "var(--accent-amber)" }}>Open in Drive</a>}
                </div>
            )}

            <Modal open={sendBack} onClose={() => setSendBack(false)} title="Send this plan back">
                <p style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 0 }}>Say what to change. The next plan for this idea reads it.</p>
                <textarea value={feedback} onChange={e => setFeedback(e.target.value)} rows={4} style={INPUT} placeholder="e.g. open on the smiling customer, drop the talking head" />
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                    <Btn kind="danger" icon={Undo2} disabled={feedback.trim().length < 5} busy={busy === "reject"}
                        onClick={async () => { await act("reject", () => videoRejectPlan(plan.id, feedback), "Sent back"); setSendBack(false); }}>Send back</Btn>
                    <Btn kind="subtle" onClick={() => setSendBack(false)}>Cancel</Btn>
                </div>
            </Modal>
        </div>
    );
}

// ── Ideas ───────────────────────────────────────────────────────────────────

export function IdeaRow({ idea, plans, onPlan, onDismiss, busy, toast }: {
    idea: VideoIdea; plans: VideoPlan[]; onPlan: () => void; onDismiss: () => void; busy: boolean; toast: ToastFn;
}) {
    const live = plans.filter(p => p.status !== "superseded");
    const latest = live[0];
    // A "film" idea has nothing to cut yet: it is a brief to shoot from, not a plan to approve.
    const film = idea.production === "film" || !idea.segment_ids.length;
    const o = idea.outline;
    const [open, setOpen] = useState(false);
    const copyBrief = async () => {
        if (!o) return;
        const text = [
            idea.title, "",
            `Format: ${idea.format === "short" ? "Short" : "Long video"}${o.length_min ? `, about ${o.length_min} min` : ""}`,
            `Hook (first 5 seconds): ${o.hook}`,
            o.title_options.length ? `Title options:\n${o.title_options.map(t => `  ${t}`).join("\n")}` : "",
            o.thumbnail ? `Thumbnail: ${o.thumbnail}` : "",
            `Beats:\n${o.beats.map((b, i) => `  ${i + 1}. ${b}`).join("\n")}`,
            "", `Why: ${idea.why}`,
        ].filter(Boolean).join("\n");
        try { await navigator.clipboard.writeText(text); toast("Brief copied"); }
        catch { toast("Couldn't copy", "Your browser blocked the clipboard.", true); }
    };
    return (
        <div style={{ ...CARD, marginTop: 10 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                        <Pill tone={idea.format === "short" ? "info" : "warn"}>{idea.format === "short" ? "Short" : "Long video"}</Pill>
                        {idea.series && <Pill tone="idle">{idea.series}</Pill>}
                        {film ? <Pill tone="ok">Film this</Pill> : <Pill tone="idle">{idea.segment_ids.length} moments</Pill>}
                        {o?.length_min ? <Pill tone="idle">{o.length_min} min</Pill> : null}
                        {latest && <Pill tone={latest.status === "approved" ? "ok" : latest.status === "rejected" ? "crit" : "info"}>plan {latest.status}</Pill>}
                    </div>
                    <strong style={{ fontSize: 14 }}>{idea.title}</strong>
                    <p style={{ fontSize: 12.5, color: "var(--text-secondary)", margin: "4px 0", lineHeight: 1.5 }}>{idea.angle}</p>
                    <p style={{ fontSize: 12, color: "var(--text-muted)", margin: 0, lineHeight: 1.5 }}>Why: {idea.why}</p>
                    {idea.signals.length > 0 && (
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>
                            {idea.signals.map((s, i) => (
                                <span key={i} style={{ marginRight: 10 }}>
                                    {s.url ? <a href={s.url} target="_blank" rel="noreferrer" style={{ color: "var(--accent-amber)" }}>{s.label}</a> : s.label}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    {film ? (
                        <>
                            {o && <Btn small kind="primary" icon={Play} onClick={() => setOpen(!open)}>{open ? "Hide brief" : "Shooting brief"}</Btn>}
                            {o && <Btn small icon={Check} onClick={() => void copyBrief()}>Copy brief</Btn>}
                        </>
                    ) : (
                        <>
                            {latest && <Link href={`/social/youtube/create#plan-${latest.id}`} style={{ fontSize: 12, fontWeight: 700, color: "var(--accent-amber)" }}><Play size={11} /> Open plan in Create</Link>}
                            <Btn small kind={live.length ? "ghost" : "primary"} icon={Sparkles} busy={busy} onClick={onPlan}>
                                {live.length ? "New plan" : "Write edit plan"}
                            </Btn>
                        </>
                    )}
                    {idea.status !== "dismissed" && <Btn small kind="subtle" icon={X} onClick={onDismiss}>Dismiss</Btn>}
                </div>
            </div>
            {film && open && o && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,.06)", display: "grid", gap: 10, fontSize: 12.5, lineHeight: 1.55 }}>
                    <div><span style={LABEL}>Hook, first 5 seconds</span>{o.hook}</div>
                    {o.title_options.length > 0 && (
                        <div><span style={LABEL}>Title options</span>
                            <ul style={{ margin: 0, paddingLeft: 18 }}>{o.title_options.map(t => <li key={t}>{t}</li>)}</ul>
                        </div>
                    )}
                    {o.thumbnail && <div><span style={LABEL}>Thumbnail</span>{o.thumbnail}</div>}
                    <div><span style={LABEL}>Beats</span>
                        <ol style={{ margin: 0, paddingLeft: 18 }}>{o.beats.map((b, n) => <li key={n}>{b}</li>)}</ol>
                    </div>
                </div>
            )}
        </div>
    );
}

// ── Watchlist ───────────────────────────────────────────────────────────────

export function Watchlist({ toast }: { toast: ToastFn }) {
    const [list, setList] = useState<{ handle: string }[]>([]);
    const [h, setH] = useState("");
    useEffect(() => { videoWatchlist().then(setList).catch(() => {}); }, []);
    return (
        <div style={{ ...CARD, fontSize: 12.5 }}>
            <p style={{ margin: "0 0 8px", color: "var(--text-muted)" }}>
                Competitor channels to watch. Ideas use their breakout videos (3x or more of their usual views).
            </p>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                {list.map(w => (
                    <span key={w.handle} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Pill tone="idle">{w.handle}</Pill>
                        <button aria-label={`Remove ${w.handle}`} onClick={async () => { await videoRemoveWatch(w.handle); setList(await videoWatchlist()); }}
                            style={{ background: "none", border: 0, color: "var(--text-muted)", cursor: "pointer" }}><X size={12} /></button>
                    </span>
                ))}
                {!list.length && <span style={{ color: "var(--text-muted)" }}>None yet.</span>}
            </div>
            <form style={{ display: "flex", gap: 8 }} onSubmit={async e => {
                e.preventDefault();
                try { await videoAddWatch(h); setList(await videoWatchlist()); setH(""); } catch (err) { toast("Could not add", errMsg(err), true); }
            }}>
                <input value={h} onChange={e => setH(e.target.value)} placeholder="@channelhandle" style={INPUT} />
                <Btn type="submit" disabled={!h.trim()}>Add</Btn>
            </form>
        </div>
    );
}

// ── Data ────────────────────────────────────────────────────────────────────

/**
 * Library status, ideas and plans, polled while the server is busy (indexing or
 * rendering). Every YouTube tab that shows video work reads through this.
 */
export function useVideo(toast: ToastFn) {
    const [status, setStatus] = useState<VideoStatus | null>(null);
    const [ideas, setIdeas] = useState<VideoIdea[] | null>(null);
    const [plans, setPlans] = useState<VideoPlan[]>([]);

    const load = useCallback(() =>
        Promise.all([videoStatus(), videoIdeas(), videoPlans()])
            .then(([s, i, p]) => { setStatus(s); setIdeas(i); setPlans(p); })
            .catch(e => toast("Could not load YouTube work", errMsg(e), true)), [toast]);
    useEffect(() => { void load(); }, [load]);
    const busyServer = !!status?.active_run || !!status?.render.active || plans.some(p => p.render_status === "rendering");
    useVisibleInterval(load, 15_000, busyServer);

    const replacePlan = useCallback((p: VideoPlan) => setPlans(ps => ps.map(x => (x.id === p.id ? p : x))), []);
    return { status, ideas, plans, load, replacePlan };
}

export const NOTHING_PUBLISHES = (
    <Callout tone="info" title="Nothing here publishes">
        Approved plans render to an MP4 in Drive ({`"Social Studio renders"`}). Watch it there and upload to YouTube by hand for now.
    </Callout>
);
