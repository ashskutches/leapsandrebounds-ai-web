"use client";

/**
 * The strip across the top of Social: is research, image making and
 * publishing set up, when research last ran, and a "Run research now" button.
 *
 * Research state lives in useResearch() so the Ideas tab's empty state can
 * start a run with the same button logic and see the same running indicator.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Search, Image as ImageIcon, Send, Play, Loader, RefreshCw, CalendarClock, Compass } from "lucide-react";
import { motion } from "framer-motion";
import * as api from "./api";
import { Btn, INPUT, LABEL, MONO, Modal, TONE, relTime, useVisibleInterval, type ToastFn } from "./ui";

export interface ResearchState {
    status: api.Status | null;
    loading: boolean;
    error: string | null;
    running: boolean;
    latestRun: api.Run | null;
    starting: boolean;
    start: (focus?: string) => Promise<void>;
    reload: () => Promise<void>;
}

export function useResearch(me: string | undefined, toast: ToastFn, onFinished: () => void): ResearchState {
    const [status, setStatus] = useState<api.Status | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [running, setRunning] = useState(false);
    const [latestRun, setLatestRun] = useState<api.Run | null>(null);
    const [starting, setStarting] = useState(false);
    const watchedRun = useRef<string | null>(null);

    const reload = useCallback(async () => {
        try {
            const s = await api.getStatus();
            setStatus(s);
            setRunning(Boolean(s.running));
            setLatestRun(s.last_run ?? null);
            if (s.running && s.last_run) watchedRun.current = s.last_run.id;
            setError(null);
        } catch (e) {
            setError(api.errMsg(e));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void reload(); }, [reload]);

    // While a run is going, check on it every 5 seconds.
    const poll = useCallback(async () => {
        try {
            const { runs } = await api.getRuns(5);
            const run = (watchedRun.current && runs.find((r) => r.id === watchedRun.current)) || runs[0] || null;
            if (!run) return;
            setLatestRun(run);
            if (run.status !== "running") {
                setRunning(false);
                watchedRun.current = null;
                if (run.status === "done") {
                    const n = run.ideas_added ?? 0;
                    toast("Research finished", n === 1 ? "1 new idea is waiting in Ideas." : `${n} new ideas are waiting in Ideas.`);
                } else if (run.status === "no_new") {
                    toast("Research finished", "Nothing new this time. Everything it found was already on your list.");
                } else {
                    toast("Research did not finish", run.error ?? "Something went wrong. Try again in a few minutes.", true);
                }
                onFinished();
                void reload();
            }
        } catch {
            // A missed poll is not worth a message; the next one will try again.
        }
    }, [onFinished, reload, toast]);

    useVisibleInterval(poll, 5000, running);

    const start = useCallback(async (focus?: string) => {
        setStarting(true);
        try {
            const { run } = await api.runResearch({ focus: focus?.trim() || undefined, requested_by: me });
            watchedRun.current = run.id;
            setLatestRun(run);
            setRunning(true);
            toast("Research started", "This usually takes a few minutes. You can keep working.");
        } catch (e) {
            if (e instanceof api.ApiError && e.status === 409) {
                const run = e.body?.run as api.Run | undefined;
                if (run) { watchedRun.current = run.id; setLatestRun(run); }
                setRunning(true);
                toast("Research is already running", "We'll let you know when it's done.");
            } else {
                toast("Couldn't start research", api.errMsg(e), true);
            }
        } finally {
            setStarting(false);
        }
    }, [me, toast]);

    return { status, loading, error, running, latestRun, starting, start, reload };
}

export default function StatusStrip({ research, toast }: { research: ResearchState; toast: ToastFn }) {
    const { status, loading, error, running, latestRun, starting, start, reload } = research;
    const [focus, setFocus] = useState("");
    const [showFocus, setShowFocus] = useState(false);
    const [showGuidance, setShowGuidance] = useState(false);

    const lastLine = (() => {
        if (running) return latestRun?.focus ? `Researching "${latestRun.focus}"` : "Researching now";
        if (!latestRun) return "No research has run yet";
        const when = relTime(latestRun.finished_at ?? latestRun.started_at);
        if (latestRun.status === "failed") return `Last run didn't finish, ${when}`;
        if (latestRun.status === "no_new") return `Last run ${when}, nothing new`;
        const n = latestRun.ideas_added ?? 0;
        return `Last run ${when}, ${n} new idea${n === 1 ? "" : "s"}`;
    })();

    return (
        <div style={{
            display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap",
            background: "linear-gradient(100deg, rgba(233,141,32,.08), rgba(255,255,255,.015) 60%)",
            border: "1px solid var(--border)", borderRadius: 14, padding: "12px 16px", marginBottom: 20,
        }}>
            {/* Setup detail, hidden on phones where the strip would otherwise be taller than the page's first screen. */}
            <div className="is-hidden-mobile" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {loading ? (
                    <span style={{ fontSize: 12, color: "var(--text-muted)", display: "inline-flex", gap: 7, alignItems: "center" }}>
                        <Loader size={13} className="spin" /> Checking setup
                    </span>
                ) : error ? (
                    <span style={{ fontSize: 12, color: TONE.crit.fg, display: "inline-flex", gap: 7, alignItems: "center" }}>
                        Couldn&apos;t check setup: {error}
                        <Btn small kind="subtle" icon={RefreshCw} onClick={() => void reload()}>Retry</Btn>
                    </span>
                ) : status && (
                    <>
                        <Ready icon={Search} label="Research" r={status.research} />
                        <Ready icon={ImageIcon} label="Images" r={status.images} />
                        <Ready icon={Send} label="Publishing" r={status.publishing} />
                    </>
                )}
            </div>

            <div style={{ flexGrow: 1, minWidth: 200, fontSize: 12, color: "var(--text-muted)", display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7, color: running ? "var(--accent-amber)" : undefined, fontWeight: running ? 600 : 400 }}>
                    {running && (
                        <motion.span
                            animate={{ opacity: [0.35, 1, 0.35] }} transition={{ duration: 1.6, repeat: Infinity }}
                            style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--accent-orange)" }}
                        />
                    )}
                    {lastLine}
                </span>
                {status?.schedule && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, opacity: 0.8 }}>
                        <CalendarClock size={11} /> Runs on its own: {status.schedule}
                    </span>
                )}
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                {showFocus && !running && (
                    <input
                        autoFocus value={focus} onChange={(e) => setFocus(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { void start(focus); setShowFocus(false); setFocus(""); } }}
                        placeholder="Optional focus, e.g. Valentine's Day"
                        aria-label="Research focus"
                        style={{ ...INPUT, width: 240, padding: "7px 11px", fontSize: 12.5 }}
                    />
                )}
                <Btn small kind="subtle" icon={Compass} onClick={() => setShowGuidance(true)}
                    title="Standing guidance research follows on every run, scheduled ones included">
                    Guidance
                </Btn>
                {!running && !showFocus && (
                    <Btn small kind="subtle" onClick={() => setShowFocus(true)} disabled={status ? !status.research.ready : false}
                        title="Steers just the next run">
                        Add a focus
                    </Btn>
                )}
                <Btn
                    kind="primary" icon={Play} busy={starting || running}
                    disabled={status ? !status.research.ready : false}
                    title={status && !status.research.ready ? status.research.detail : undefined}
                    onClick={() => { void start(focus); setShowFocus(false); setFocus(""); }}
                >
                    {running ? "Researching" : "Run research now"}
                </Btn>
            </div>
            <GuidanceModal open={showGuidance} onClose={() => setShowGuidance(false)} toast={toast} />
        </div>
    );
}

/**
 * Standing guidance: what the social manager would otherwise retype as a focus
 * every time. Saved on the server and given to every research run, scheduled
 * ones included (leapsandrebounds-ai-api social/guidance.ts).
 */
function GuidanceModal({ open, onClose, toast }: { open: boolean; onClose: () => void; toast: ToastFn }) {
    const [text, setText] = useState("");
    const [saved, setSaved] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setErr(null);
        api.getGuidance()
            .then(({ guidance }) => { setText(guidance); setSaved(guidance); })
            .catch((e) => setErr(api.errMsg(e)));
    }, [open]);

    const save = async () => {
        setSaving(true);
        try {
            const { guidance } = await api.setGuidance(text);
            setText(guidance); setSaved(guidance);
            toast("Guidance saved", "Research will follow it from the next run.");
            onClose();
        } catch (e) {
            toast("Couldn't save guidance", api.errMsg(e), true);
        } finally { setSaving(false); }
    };

    return (
        <Modal open={open} onClose={onClose} title="Guidance for research" width={560}>
            <p style={{ fontSize: 12.5, color: "var(--text-muted)", margin: "0 0 12px", lineHeight: 1.55 }}>
                Tell research what you want more of and what to stop doing. It follows this on every run, including the
                automatic ones. Use <strong>Add a focus</strong> for a one-off, like a holiday.
            </p>
            <label style={LABEL}>Your guidance</label>
            {saved === null && !err ? (
                <div style={{ fontSize: 12.5, color: "var(--text-muted)", display: "flex", gap: 8, alignItems: "center", padding: "10px 0" }}>
                    <Loader size={13} className="spin" /> Loading
                </div>
            ) : (
                <textarea
                    value={text} onChange={(e) => setText(e.target.value)} rows={8} maxLength={2000}
                    placeholder={"e.g.\nMore humour and relatable everyday moments.\nFewer gym-style workout shots.\nShow women who look like our customers, 50s and 60s, not models.\nLean on Facebook-friendly ideas my audience would share with a friend."}
                    style={{ ...INPUT, fontSize: 13, lineHeight: 1.5 }}
                />
            )}
            {err && <div style={{ fontSize: 12, color: TONE.crit.fg, marginTop: 8 }}>Couldn&apos;t load your guidance: {err}</div>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14, alignItems: "center" }}>
                <span style={{ fontSize: 11, color: "var(--text-muted)", marginRight: "auto", fontFamily: MONO }}>{text.length} / 2000</span>
                <Btn onClick={onClose}>Cancel</Btn>
                <Btn kind="primary" busy={saving} disabled={!!err || text === (saved ?? "")} onClick={() => void save()}>Save guidance</Btn>
            </div>
        </Modal>
    );
}

function Ready({ icon: Icon, label, r }: { icon: React.ElementType; label: string; r: api.Readiness }) {
    const t = r.ready ? TONE.ok : TONE.warn;
    return (
        <span title={r.detail} style={{
            display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 20,
            background: t.bg, color: t.fg, fontSize: 11.5, fontWeight: 700,
        }}>
            <Icon size={12} />
            {label}
            <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, opacity: 0.85 }}>
                {r.ready ? "ready" : "not set up"}
            </span>
        </span>
    );
}
