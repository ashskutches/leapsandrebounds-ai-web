"use client";

/**
 * Ideas: ranked, researched content ideas. Opens as a gallery of pictures
 * (IdeaGallery.tsx), the way the social manager browses them; the list below is
 * one toggle away for sorting through text.
 *
 * Ideas: ranked, researched content ideas. What the old Google Sheet held, but
 * live, with the evidence one click away and two actions that turn an idea
 * into work (Draft post, Make images).
 *
 * Dismissing asks for a reason because the reason is fed to the next research
 * run. That is the main way the social manager steers what research brings back.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Lightbulb, PenLine, Image as ImageIcon, Bookmark, BookmarkCheck, XCircle, ChevronDown,
    ExternalLink, RotateCcw, AlertTriangle, RefreshCw, Play, MessageSquare, Clock,
    ChevronsDownUp, ChevronsUpDown, Search, LayoutGrid, List, Wand2,
} from "lucide-react";
import { IdeaGallery, IdeaDetail } from "./IdeaGallery";
import * as api from "./api";
import { aspectChipLabel, aspectLabel, defaultMakeAspect } from "./aspect";
import type { ResearchState } from "./StatusStrip";
import {
    Btn, CARD, Callout, Chip, Empty, INPUT, LABEL, Loading, MONO, Modal, Pill, TONE,
    fmtDate, platformLabel, PUBLISHABLE, useVisibleInterval, type Tone, type ToastFn,
} from "./ui";

type Filter = "new" | "saved" | "used" | "dismissed" | "archived";
const FILTERS: { k: Filter; label: string }[] = [
    { k: "new", label: "New" },
    { k: "saved", label: "Saved" },
    { k: "used", label: "Used" },
    { k: "dismissed", label: "Dismissed" },
    { k: "archived", label: "Old sheet" },
];

type Sort = "best" | "soonest" | "newest";
const SORTS: { k: Sort; label: string }[] = [
    { k: "best", label: "Best first" },
    { k: "soonest", label: "Ending soonest" },
    { k: "newest", label: "Newest" },
];

const PRIORITY_TONE: Record<string, Tone> = { CRITICAL: "crit", HIGH: "warn", MEDIUM: "info" };
const PRIORITY_LABEL: Record<string, string> = { CRITICAL: "Urgent", HIGH: "High", MEDIUM: "Medium" };
const CLASS_LABEL: Record<string, string> = {
    current_trend: "Current trend", seasonal: "Seasonal", evergreen: "Evergreen", inspiration: "Inspiration",
};

export default function IdeasTab({
    research, me, toast, refreshKey, onOpenPost, onOpenCreative,
}: {
    research: ResearchState;
    me: string | undefined;
    toast: ToastFn;
    refreshKey: number;
    onOpenPost: (post: api.Post) => void;
    onOpenCreative: (ideaId: string) => void;
}) {
    const [ideas, setIdeas] = useState<api.Idea[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<Filter>("new");
    const [busy, setBusy] = useState<Record<string, "draft" | "images" | undefined>>({});
    const [dismissing, setDismissing] = useState<api.Idea | null>(null);
    // Ideas start collapsed so a long list can be scanned; open ones stay open across filters.
    const [open, setOpen] = useState<Set<string>>(() => new Set());
    const [query, setQuery] = useState("");
    const [sort, setSort] = useState<Sort>("best");
    const [view, setViewState] = useState<"gallery" | "list">(() => {
        try { return localStorage.getItem("social.ideas.view") === "list" ? "list" : "gallery"; } catch { return "gallery"; }
    });
    const setView = (v: "gallery" | "list") => {
        setViewState(v);
        try { localStorage.setItem("social.ideas.view", v); } catch { /* per-viewer convenience only */ }
    };
    const [detailId, setDetailId] = useState<string | null>(null);
    const [preparing, setPreparing] = useState(false);

    const load = useCallback(async () => {
        setError(null);
        try {
            const { ideas } = await api.getIdeas({ status: api.ALL_IDEA_STATUSES, limit: 200 });
            setIdeas(ideas ?? []);
        } catch (e) {
            setError(api.errMsg(e));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load, refreshKey]);

    // Pictures and captions are made on the server after research lands an idea;
    // keep the gallery in step while any are still on their way.
    const [now] = useState(() => Date.now());
    const inFlight = ideas.some((i) => (i.status === "new" || i.status === "saved") &&
        (i.image_status === "pending" ||
         // a caption being written for an idea that just landed
         (!i.caption && !i.copy_error && now - new Date(i.created_at).getTime() < 10 * 60_000)));
    useVisibleInterval(() => { void load(); }, 10000, inFlight);

    /**
     * New or saved ideas missing a picture or a caption: from before research made
     * them, or where making one failed. A caption is written in seconds, so one
     * still absent with no image on its way is not coming on its own.
     */
    const unprepared = ideas.filter((i) => {
        if (i.status !== "new" && i.status !== "saved") return false;
        const noImage = i.image_status === "none" || i.image_status === "failed";
        const noCopy = !i.caption && (!!i.copy_error || i.image_status !== "pending");
        return noImage || noCopy;
    });
    const prepareAll = async () => {
        setPreparing(true);
        try {
            const { started } = await api.prepareMissing(me);
            toast(started ? `Making pictures and captions for ${started} idea${started === 1 ? "" : "s"}` : "Every idea already has both",
                started ? "Each takes about a minute. They fill in as they finish." : undefined);
            void load();
        } catch (e) {
            toast("Couldn't start that", api.errMsg(e), true);
        } finally { setPreparing(false); }
    };

    const merge = useCallback((fresh: Partial<api.Idea> & { id: string }) =>
        setIdeas((list) => list.map((i) => (i.id === fresh.id ? { ...i, ...fresh } as api.Idea : i))), []);

    const counts = useMemo(() => {
        const c: Record<Filter, number> = { new: 0, saved: 0, used: 0, dismissed: 0, archived: 0 };
        ideas.forEach((i) => { if (i.status in c) c[i.status as Filter]++; });
        return c;
    }, [ideas]);

    // The server returns ideas best first, so rank is position within the status, before search or sort.
    const inFilter = useMemo(() => ideas.filter((i) => i.status === filter), [ideas, filter]);
    const rankOf = useMemo(() => new Map(inFilter.map((i, n) => [i.id, n + 1])), [inFilter]);

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        const list = q
            ? inFilter.filter((i) => [i.title, i.copy_angle, i.audience, i.format, i.observed, i.platforms.join(" ")]
                .join(" ").toLowerCase().includes(q))
            : inFilter;
        if (sort === "soonest") return [...list].sort((a, b) => ascNullsLast(a.days_left, b.days_left));
        if (sort === "newest") return [...list].sort((a, b) => (b.research_date || b.created_at).localeCompare(a.research_date || a.created_at));
        return list;
    }, [inFilter, query, sort]);

    const allOpen = shown.length > 0 && shown.every((i) => open.has(i.id));
    const toggle = (id: string) => setOpen((s) => {
        const next = new Set(s);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
    const toggleAll = () => setOpen((s) => {
        const next = new Set(s);
        shown.forEach((i) => (allOpen ? next.delete(i.id) : next.add(i.id)));
        return next;
    });

    /** Optimistic status change; rolls back if the server says no. */
    const setStatus = async (idea: api.Idea, b: Parameters<typeof api.updateIdea>[1], done: string) => {
        const before = ideas;
        setIdeas((list) => list.map((i) => (i.id === idea.id ? { ...i, ...b } as api.Idea : i)));
        try {
            const { idea: fresh } = await api.updateIdea(idea.id, b);
            if (fresh) setIdeas((list) => list.map((i) => (i.id === idea.id ? { ...i, ...fresh } : i)));
            toast(done);
        } catch (e) {
            setIdeas(before);
            toast("That didn't save", api.errMsg(e), true);
        }
    };

    const draft = async (idea: api.Idea) => {
        setBusy((b) => ({ ...b, [idea.id]: "draft" }));
        try {
            const platforms = idea.platforms.filter((p) => PUBLISHABLE.includes(p));
            const { post } = await api.draftFromIdea(idea.id, {
                platforms: platforms.length ? platforms : undefined,
                created_by: me,
            });
            setIdeas((list) => list.map((i) => (i.id === idea.id ? { ...i, post_count: (i.post_count ?? 0) + 1 } : i)));
            toast("Draft ready", "Images are being made too. The first one is added to the post automatically.");
            onOpenPost(post);
        } catch (e) {
            toast("Couldn't write a draft", api.errMsg(e), true);
        } finally {
            setBusy((b) => ({ ...b, [idea.id]: undefined }));
        }
    };

    const images = async (idea: api.Idea, aspect: api.Aspect) => {
        setBusy((b) => ({ ...b, [idea.id]: "images" }));
        try {
            const { creatives } = await api.makeCreatives(idea.id, { count: 2, aspect, created_by: me });
            setIdeas((list) => list.map((i) => (i.id === idea.id ? { ...i, creative_count: (i.creative_count ?? 0) + (creatives?.length ?? 2) } : i)));
            toast("Making images", "They usually take a minute or two. Opening Creative.");
            onOpenCreative(idea.id);
        } catch (e) {
            toast("Couldn't start images", api.errMsg(e), true);
        } finally {
            setBusy((b) => ({ ...b, [idea.id]: undefined }));
        }
    };

    if (loading) return <Loading>Loading ideas</Loading>;

    if (error) {
        return (
            <Callout tone="crit" title="Couldn't load ideas" action={<Btn small icon={RefreshCw} onClick={() => { setLoading(true); void load(); }}>Try again</Btn>}>
                {error}
            </Callout>
        );
    }

    return (
        <div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
                {FILTERS.map((f) => (
                    <Chip key={f.k} on={filter === f.k} onClick={() => setFilter(f.k)}>
                        {f.label}
                        <span style={{ fontFamily: MONO, fontSize: 10, opacity: 0.75 }}>{counts[f.k]}</span>
                    </Chip>
                ))}
            </div>

            {inFilter.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
                    <div style={{ position: "relative", flex: "1 1 200px", maxWidth: 340 }}>
                        <Search size={13} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search ideas"
                            aria-label="Search ideas" style={{ ...INPUT, padding: "7px 10px 7px 30px", fontSize: 12.5 }} />
                    </div>
                    <select aria-label="Sort ideas" value={sort} onChange={(e) => setSort(e.target.value as Sort)}
                        title="Best first uses the rank score, which weighs urgency, evidence and fit."
                        style={SELECT}>
                        {SORTS.map((s) => <option key={s.k} value={s.k}>{s.label}</option>)}
                    </select>
                    <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text-muted)" }}>
                        {query ? `${shown.length} of ${inFilter.length}` : `${inFilter.length} idea${inFilter.length === 1 ? "" : "s"}`}
                        {view === "list" ? " · ↑ ↓ to move, Enter to open" : ""}
                    </span>
                    {view === "list" && (
                        <Btn small icon={allOpen ? ChevronsDownUp : ChevronsUpDown} disabled={!shown.length} onClick={toggleAll}>
                            {allOpen ? "Collapse all" : "Expand all"}
                        </Btn>
                    )}
                    <div role="group" aria-label="View" style={{ display: "inline-flex", gap: 2, background: "rgba(0,0,0,.25)", borderRadius: 8, padding: 2 }}>
                        {([["gallery", LayoutGrid, "Pictures"], ["list", List, "List"]] as const).map(([k, Icon, label]) => (
                            <button key={k} onClick={() => setView(k)} aria-pressed={view === k} title={label}
                                style={{
                                    appearance: "none", border: 0, cursor: "pointer", borderRadius: 6, padding: "5px 9px",
                                    display: "inline-flex", alignItems: "center", gap: 5, fontFamily: "inherit", fontSize: 11.5, fontWeight: 700,
                                    background: view === k ? "rgba(233,141,32,.18)" : "transparent",
                                    color: view === k ? "var(--accent-amber)" : "var(--text-muted)",
                                }}><Icon size={13} />{label}</button>
                        ))}
                    </div>
                </div>
            )}

            {unprepared.length > 0 && (filter === "new" || filter === "saved") && (
                <div style={{ marginBottom: 14 }}>
                    <Callout tone="info" title={`${unprepared.length} idea${unprepared.length === 1 ? " is" : "s are"} missing a picture or caption`}
                        action={<Btn small kind="primary" icon={Wand2} busy={preparing} onClick={() => void prepareAll()}>Make them</Btn>}>
                        New ideas get both automatically. These came in before that, or their image didn&apos;t come out.
                    </Callout>
                </div>
            )}

            {shown.length === 0 && query && inFilter.length > 0 ? (
                <Empty icon={Search} title="No ideas match that search" action={<Btn onClick={() => setQuery("")}>Clear search</Btn>}>
                    Nothing in {FILTERS.find((f) => f.k === filter)?.label} mentions &ldquo;{query.trim()}&rdquo;.
                </Empty>
            ) : shown.length === 0 ? (
                filter === "new" ? (
                    <Empty
                        icon={Lightbulb}
                        title={counts.saved ? "No new ideas right now" : "No ideas yet"}
                        action={
                            <>
                                <Btn kind="primary" icon={Play} busy={research.starting || research.running}
                                     disabled={research.status ? !research.status.research.ready : false}
                                     onClick={() => void research.start()}>
                                    {research.running ? "Researching" : "Run research now"}
                                </Btn>
                                {counts.saved > 0 && <Btn onClick={() => setFilter("saved")}>See saved ideas</Btn>}
                            </>
                        }
                    >
                        Research looks for fresh trends and timely moments
                        {research.status?.schedule ? ` on its own (${research.status.schedule})` : " on its own every Monday and Thursday morning"}
                        , and adds up to five ideas each time. You can also run it now.
                    </Empty>
                ) : (
                    <Empty icon={Lightbulb} title={filter === "archived" ? "Nothing from the old sheet" : `Nothing ${FILTERS.find((f) => f.k === filter)?.label.toLowerCase()} yet`}>
                        {filter === "saved" && "Press Save on an idea to keep it here for later."}
                        {filter === "used" && "Ideas move here once a post made from them is sent for approval."}
                        {filter === "dismissed" && "Ideas you dismiss land here, with the reason you gave."}
                        {filter === "archived" && "Concepts imported from the old trend spreadsheet land here, with their images. Research avoids repeating them."}
                    </Empty>
                )
            ) : view === "gallery" ? (
                <IdeaGallery ideas={shown} onOpen={(i) => setDetailId(i.id)} />
            ) : (
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
                    <AnimatePresence initial={false}>
                        {shown.map((idea) => (
                            <motion.div
                                key={idea.id} layout="position" style={{ minWidth: 0 }}
                                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginBottom: -10 }}
                                transition={{ duration: 0.2 }}
                            >
                                <IdeaCard
                                    idea={idea} rank={filter === "new" || filter === "saved" ? rankOf.get(idea.id) : undefined}
                                    open={open.has(idea.id)} onToggle={() => toggle(idea.id)}
                                    busy={busy[idea.id]}
                                    onDraft={() => void draft(idea)}
                                    onImages={(aspect) => void images(idea, aspect)}
                                    onSave={() => void setStatus(idea, { status: idea.status === "saved" ? "new" : "saved" },
                                        idea.status === "saved" ? "Moved back to New" : "Saved for later")}
                                    onDismiss={() => setDismissing(idea)}
                                    onRestore={() => void setStatus(idea, { status: "new" }, "Moved back to New")}
                                    onFeedback={(feedback) => setStatus(idea, { feedback }, "Thanks. Research will take that into account.")}
                                />
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            )}

            {(() => {
                const idx = shown.findIndex((i) => i.id === detailId);
                const idea = idx >= 0 ? shown[idx]! : null;
                return (
                    <IdeaDetail
                        idea={idea} me={me} toast={toast}
                        onClose={() => setDetailId(null)}
                        onPrev={idx > 0 ? () => setDetailId(shown[idx - 1]!.id) : undefined}
                        onNext={idx >= 0 && idx < shown.length - 1 ? () => setDetailId(shown[idx + 1]!.id) : undefined}
                        onChanged={merge}
                        onSave={() => idea && void setStatus(idea, { status: idea.status === "saved" ? "new" : "saved" },
                            idea.status === "saved" ? "Moved back to New" : "Saved for later")}
                        onDismiss={() => idea && setDismissing(idea)}
                        onRestore={() => idea && void setStatus(idea, { status: "new" }, "Moved back to New")}
                        onFeedback={(feedback) => (idea ? setStatus(idea, { feedback }, "Thanks. Research will take that into account.") : Promise.resolve())}
                        onDraft={() => { if (idea) { setDetailId(null); void draft(idea); } }}
                        drafting={!!idea && busy[idea.id] === "draft"}
                    />
                );
            })()}

            <DismissModal
                key={dismissing?.id ?? "none"}
                idea={dismissing}
                onClose={() => setDismissing(null)}
                onConfirm={(reason) => {
                    const idea = dismissing!;
                    setDismissing(null);
                    if (detailId === idea.id) setDetailId(null);
                    void setStatus(idea, { status: "dismissed", dismissed_reason: reason || null }, "Dismissed. Research will learn from your reason.");
                }}
            />
        </div>
    );
}

// ── One idea ────────────────────────────────────────────────────────────────

function IdeaCard({
    idea, rank, open, onToggle, busy, onDraft, onImages, onSave, onDismiss, onRestore, onFeedback,
}: {
    idea: api.Idea; rank?: number; open: boolean; onToggle: () => void; busy?: "draft" | "images";
    onDraft: () => void; onImages: (aspect: api.Aspect) => void; onSave: () => void; onDismiss: () => void;
    onRestore: () => void; onFeedback: (f: string) => Promise<void>;
}) {
    const [why, setWhy] = useState(false);
    const [brief, setBrief] = useState(false);
    const [shape, setShape] = useState<api.Aspect>(() => defaultMakeAspect(idea));
    const pTone = PRIORITY_TONE[idea.priority] ?? "idle";
    const stripe = idea.status === "dismissed" ? "rgba(255,255,255,.12)" : TONE[pTone].fg;
    const warnings = [...(idea.lint?.blocking ?? []), ...(idea.lint?.warnings ?? [])];
    const days = idea.days_left;
    const closed = idea.status === "used" || idea.status === "dismissed";

    const counts = [idea.post_count ? `${idea.post_count} post${idea.post_count === 1 ? "" : "s"}` : null,
        idea.creative_count ? `${idea.creative_count} image${idea.creative_count === 1 ? "" : "s"}` : null]
        .filter(Boolean).join(" · ");

    return (
        <div style={{ ...CARD, padding: 0, borderLeft: `3px solid ${stripe}`, opacity: idea.status === "dismissed" ? 0.75 : 1 }}>
            {/* Header: everything needed to sort through ideas while collapsed. Click or Enter opens it. */}
            <div
                role="button" tabIndex={0} aria-expanded={open} data-idea-head=""
                onClick={onToggle} onKeyDown={(e) => onHeadKey(e, open, onToggle)}
                style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: open ? "16px 20px 4px 14px" : "13px 20px 13px 14px", cursor: "pointer", borderRadius: 14 }}
            >
                <motion.span animate={{ rotate: open ? 0 : -90 }} transition={{ duration: 0.15 }}
                    style={{ display: "inline-flex", color: "var(--text-muted)", marginTop: 4, flexShrink: 0 }}>
                    <ChevronDown size={16} />
                </motion.span>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                        {idea.status === "archived" ? <Pill tone="idle">From the old sheet</Pill> : <ScoreBadge score={idea.score} rank={rank} />}
                        <Pill tone={pTone}>{PRIORITY_LABEL[idea.priority] ?? idea.priority}</Pill>
                        <Pill tone="idle">{CLASS_LABEL[idea.classification] ?? idea.classification}</Pill>
                        {days !== null && days !== undefined && (
                            <span style={{
                                display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700,
                                color: days <= 7 ? TONE.crit.fg : days <= 14 ? TONE.warn.fg : "var(--text-secondary)",
                            }}>
                                <Clock size={12} />
                                {days < 0 ? "Moment has passed" : days === 0 ? "Last day" : `${days} day${days === 1 ? "" : "s"} left`}
                            </span>
                        )}
                        {idea.status === "saved" && <Pill tone="ok">Saved</Pill>}
                        {idea.status === "used" && <Pill tone="info">Used</Pill>}
                        {!open && warnings.length > 0 && (
                            <span title="Has wording to check" style={{ display: "inline-flex", color: TONE.warn.fg }}><AlertTriangle size={12} /></span>
                        )}
                        <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text-muted)" }}>{counts}</span>
                    </div>

                    <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: 0, letterSpacing: "-0.01em" }}>{idea.title}</h3>

                    {!open && (
                        <>
                            <div style={{ ...ONE_LINE, fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
                                &ldquo;{idea.copy_angle}&rdquo;
                            </div>
                            <div style={{ ...ONE_LINE, fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>
                                {[idea.platforms.length ? idea.platforms.map(platformLabel).join(", ") : "Any platform", idea.format, idea.audience]
                                    .filter(Boolean).join(" · ")}
                                {idea.status === "dismissed" && idea.dismissed_reason ? ` · Dismissed: ${idea.dismissed_reason}` : ""}
                            </div>
                        </>
                    )}
                </div>
            </div>

            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }} style={{ overflow: "hidden" }}
                    >
                        <div style={{ padding: "10px 20px 18px 40px" }}>
                            {idea.rank_reason && (
                                <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginBottom: 10 }}>{idea.rank_reason}</div>
                            )}

                            <blockquote style={{
                                margin: "0 0 12px", padding: "10px 14px", borderLeft: "3px solid var(--accent-orange)",
                                background: "rgba(233,141,32,.06)", borderRadius: "0 10px 10px 0",
                                fontSize: 18, lineHeight: 1.35, fontWeight: 600, color: "var(--text-primary)",
                            }}>
                                &ldquo;{idea.copy_angle}&rdquo;
                            </blockquote>

                            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 12 }}>
                                <span><Muted>For</Muted> {idea.audience}</span>
                                <span><Muted>On</Muted> {idea.platforms.length ? idea.platforms.map(platformLabel).join(", ") : "Any platform"}</span>
                                <span><Muted>As</Muted> {idea.format}</span>
                            </div>

                            {warnings.length > 0 && (
                                <div style={{ display: "flex", gap: 7, alignItems: "flex-start", fontSize: 11.5, color: TONE.warn.fg, marginBottom: 12, opacity: 0.9 }}>
                                    <AlertTriangle size={12} style={{ flexShrink: 0, marginTop: 2 }} />
                                    <span>Wording to check: {warnings.join(" ")}</span>
                                </div>
                            )}

                            {idea.status === "dismissed" && idea.dismissed_reason && (
                                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
                                    <Muted>Dismissed because</Muted> {idea.dismissed_reason}
                                </div>
                            )}

                            {/* Collapsibles */}
                            <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
                                <Disclosure open={why} onToggle={() => setWhy(!why)} title="Why this, and the evidence">
                                    <Detail k="What we saw">{idea.observed}</Detail>
                                    <Detail k="Why it fits us">{idea.fit}</Detail>
                                    <Detail k="Sources">
                                        {idea.sources?.length ? (
                                            <ul style={{ margin: 0, paddingLeft: 16, display: "grid", gap: 5 }}>
                                                {idea.sources.map((s, i) => (
                                                    <li key={s.url + i}>
                                                        <a href={s.url} target="_blank" rel="noopener noreferrer"
                                                           style={{ color: "#4a9eff", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                                                            {s.title || hostOf(s.url)} <ExternalLink size={11} />
                                                        </a>
                                                        <span style={{ color: "var(--text-muted)", fontSize: 11.5 }}>
                                                            {" · "}{s.platform ? `${s.platform} · ` : ""}
                                                            {s.published_at ? fmtDate(s.published_at) : "Publication date unavailable"}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : <span style={{ color: "var(--text-muted)" }}>No sources recorded.</span>}
                                    </Detail>
                                    <Detail k="Researched">{fmtDate(idea.research_date)}</Detail>
                                    {idea.window_ends && <Detail k="Relevant until">{fmtDate(idea.window_ends)}</Detail>}
                                    {idea.limitations && <Detail k="Worth knowing">{idea.limitations}</Detail>}
                                    <FeedbackBox initial={idea.feedback ?? ""} onSave={onFeedback} />
                                </Disclosure>

                                <Disclosure open={brief} onToggle={() => setBrief(!brief)} title="Visual brief">
                                    <Detail k="Brief"><span style={{ whiteSpace: "pre-wrap" }}>{idea.visual_brief}</span></Detail>
                                    <Detail k="Shape">{aspectLabel(idea.aspect)}</Detail>
                                    <Detail k="Text on image">{idea.overlay_text ? <>&ldquo;{idea.overlay_text}&rdquo;</> : "No text on the image"}</Detail>
                                </Disclosure>
                            </div>

                            {/* Actions */}
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                                {idea.status !== "dismissed" && (
                                    <>
                                        <Btn kind="primary" icon={PenLine} busy={busy === "draft"} disabled={Boolean(busy)} onClick={onDraft}>
                                            {busy === "draft" ? "Writing a draft" : "Draft post"}
                                        </Btn>
                                        <span style={{ display: "inline-flex", alignItems: "center", gap: 0 }}>
                                            <Btn icon={ImageIcon} busy={busy === "images"} disabled={Boolean(busy)} onClick={() => onImages(shape)}
                                                style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}>
                                                Make images
                                            </Btn>
                                            <select aria-label="Image shape" title="Image shape" value={shape} disabled={Boolean(busy)}
                                                onChange={(e) => setShape(e.target.value as api.Aspect)}
                                                style={{
                                                    appearance: "auto", fontFamily: "inherit", fontSize: 12, fontWeight: 600, colorScheme: "dark",
                                                    height: 33, padding: "0 8px", borderRadius: "0 8px 8px 0", cursor: "pointer",
                                                    background: "rgba(255,255,255,.04)", color: "var(--text-secondary)",
                                                    border: "1px solid rgba(255,255,255,.09)", borderLeft: 0,
                                                }}>
                                                {api.ASPECTS.map((a) => <option key={a} value={a}>{aspectChipLabel(a)}</option>)}
                                            </select>
                                        </span>
                                    </>
                                )}
                                {!closed && (
                                    <Btn kind="subtle" icon={idea.status === "saved" ? BookmarkCheck : Bookmark} onClick={onSave}>
                                        {idea.status === "saved" ? "Saved" : "Save"}
                                    </Btn>
                                )}
                                {idea.status === "dismissed" ? (
                                    <Btn kind="subtle" icon={RotateCcw} onClick={onRestore}>Bring back</Btn>
                                ) : idea.status !== "used" && idea.status !== "archived" && (
                                    <Btn kind="subtle" icon={XCircle} onClick={onDismiss} style={{ marginLeft: "auto" }}>Dismiss</Btn>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

/** Enter or Space opens and closes; ↑ ↓ move between ideas; → opens, ← closes. */
function onHeadKey(e: React.KeyboardEvent<HTMLDivElement>, open: boolean, toggle: () => void) {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " " || (e.key === "ArrowRight" && !open) || (e.key === "ArrowLeft" && open)) {
        e.preventDefault();
        toggle();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const heads = Array.from(document.querySelectorAll<HTMLElement>("[data-idea-head]"));
        const next = heads[heads.indexOf(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1)];
        if (next) {
            e.preventDefault();
            next.focus();
            next.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
    }
}

function ascNullsLast(a: number | null | undefined, b: number | null | undefined) {
    if (a == null) return b == null ? 0 : 1;
    if (b == null) return -1;
    return a - b;
}

const ONE_LINE: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };

const SELECT: React.CSSProperties = {
    appearance: "auto", fontFamily: "inherit", fontSize: 12, fontWeight: 600, colorScheme: "dark",
    height: 33, padding: "0 8px", borderRadius: 8, cursor: "pointer",
    background: "rgba(255,255,255,.04)", color: "var(--text-secondary)", border: "1px solid rgba(255,255,255,.09)",
};

function ScoreBadge({ score, rank }: { score: number; rank?: number }) {
    const s = Math.max(0, Math.min(100, Math.round(score ?? 0)));
    const color = s >= 70 ? TONE.ok.fg : s >= 50 ? "var(--accent-amber)" : "var(--text-secondary)";
    return (
        <span title="Rank score out of 100" style={{
            display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px 3px 4px", borderRadius: 20,
            background: "rgba(0,0,0,.3)", border: "1px solid rgba(255,255,255,.08)",
        }}>
            <span style={{
                width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center",
                fontFamily: MONO, fontSize: 10.5, fontWeight: 800, color: "#1a1a1c",
                background: `conic-gradient(${color} ${s * 3.6}deg, rgba(255,255,255,.08) 0deg)`,
            }}>
                <span style={{ width: 16, height: 16, borderRadius: "50%", background: "var(--bg-darker, #141416)", display: "grid", placeItems: "center", color, fontSize: 9 }}>
                    {rank ?? ""}
                </span>
            </span>
            <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 700, color }}>{s}</span>
        </span>
    );
}

function Disclosure({ open, onToggle, title, children }: {
    open: boolean; onToggle: () => void; title: string; children: React.ReactNode;
}) {
    return (
        <div style={{ border: "1px solid rgba(255,255,255,.07)", borderRadius: 10, background: "rgba(0,0,0,.15)" }}>
            <button onClick={onToggle} aria-expanded={open} style={{
                appearance: "none", width: "100%", background: "none", border: 0, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", fontFamily: "inherit",
                color: "var(--text-secondary)", fontSize: 12.5, fontWeight: 600, textAlign: "left",
            }}>
                <motion.span animate={{ rotate: open ? 0 : -90 }} style={{ display: "inline-flex" }}><ChevronDown size={14} /></motion.span>
                {title}
            </button>
            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }} style={{ overflow: "hidden" }}
                    >
                        <div style={{ padding: "2px 14px 14px", display: "grid", gap: 10 }}>{children}</div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function Detail({ k, children }: { k: string; children: React.ReactNode }) {
    return (
        <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>
            <div style={{ ...LABEL, marginBottom: 3 }}>{k}</div>
            <div style={{ color: "var(--text-secondary)" }}>{children}</div>
        </div>
    );
}

function FeedbackBox({ initial, onSave }: { initial: string; onSave: (f: string) => Promise<void> }) {
    const [v, setV] = useState(initial);
    const [saving, setSaving] = useState(false);
    const changed = v.trim() !== initial.trim();
    return (
        <div>
            <label style={{ ...LABEL, marginBottom: 3 }}>
                <MessageSquare size={10} style={{ verticalAlign: -1, marginRight: 4 }} />
                Your notes for research
            </label>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <textarea rows={2} value={v} onChange={(e) => setV(e.target.value)}
                    placeholder="What do you like or not like about this? Research reads it next time."
                    style={{ ...INPUT, fontSize: 12.5 }} />
                <Btn small kind={changed ? "primary" : "ghost"} disabled={!changed} busy={saving}
                     onClick={async () => { setSaving(true); await onSave(v.trim()); setSaving(false); }}>
                    Save note
                </Btn>
            </div>
        </div>
    );
}

function DismissModal({ idea, onClose, onConfirm }: {
    idea: api.Idea | null; onClose: () => void; onConfirm: (reason: string) => void;
}) {
    // Remounted per idea (keyed by the parent), so the reason starts empty each time.
    const [reason, setReason] = useState("");
    const quick = ["Not our audience", "Too similar to something we posted", "Off brand", "Moment has passed", "Makes claims we can't make"];
    return (
        <Modal open={Boolean(idea)} onClose={onClose} title="Dismiss this idea?">
            <p style={{ fontSize: 12.5, color: "var(--text-secondary)", margin: "0 0 12px", lineHeight: 1.55 }}>
                A short reason helps a lot. Research reads it before its next run, so you see fewer ideas like this one.
            </p>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                {quick.map((q) => <Chip key={q} on={reason === q} onClick={() => setReason(q)}>{q}</Chip>)}
            </div>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus
                placeholder="Or say it in your own words" style={INPUT} />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
                <Btn kind="subtle" onClick={onClose}>Cancel</Btn>
                <Btn kind="primary" icon={XCircle} onClick={() => onConfirm(reason.trim())}>Dismiss</Btn>
            </div>
        </Modal>
    );
}

const Muted = ({ children }: { children: React.ReactNode }) => (
    <span style={{ fontSize: 10.5, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700, color: "rgba(184,180,174,.45)", marginRight: 4 }}>{children}</span>
);

function hostOf(url: string) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

