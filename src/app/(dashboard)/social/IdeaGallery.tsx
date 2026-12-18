"use client";

/**
 * The Ideas gallery and an idea's detail view.
 *
 * Built around how the social manager actually works (2026-12-14): she browses
 * the proposed posts as pictures, opens one that catches her eye to learn what
 * it is about, and if she likes it downloads the image and copies the caption
 * to post it herself. So a card is mostly picture (about 80% of it) with just
 * enough beneath to place the idea, and the detail view leads with the image and
 * the three things she takes away: the file, the caption, the hashtags.
 *
 * Research prepares every idea it lands with one image and a caption
 * (leapsandrebounds-ai-api social/prepare.ts). Ideas from before that, or whose image
 * failed, show what is missing and can be prepared from here.
 */

import React, { useCallback, useEffect, useState } from "react";
import {
    Download, Copy, Check, Clock, Bookmark, BookmarkCheck, XCircle, RotateCcw, ImagePlus, RefreshCw,
    ExternalLink, Star, Loader, ImageOff, Send, ChevronLeft, ChevronRight, MessageSquare,
} from "lucide-react";
import * as api from "./api";
import { Btn, CARD, Callout, INPUT, LABEL, MONO, Pill, TONE, platformLabel, useVisibleInterval, type Tone, type ToastFn } from "./ui";

const PRIORITY_TONE: Record<string, Tone> = { CRITICAL: "crit", HIGH: "warn", MEDIUM: "info" };
const PRIORITY_LABEL: Record<string, string> = { CRITICAL: "Urgent", HIGH: "High", MEDIUM: "Medium" };
const CLASS_LABEL: Record<string, string> = {
    current_trend: "Current trend", seasonal: "Seasonal", evergreen: "Evergreen", inspiration: "Inspiration",
};

/** CSS aspect-ratio for a creative's stored aspect ("4:5" → "4 / 5"). */
const ratio = (a: string | null | undefined) => (a && /^\d+:\d+$/.test(a) ? a.replace(":", " / ") : "4 / 5");

function daysText(days: number | null | undefined): { text: string; color: string } | null {
    if (days === null || days === undefined) return null;
    const color = days <= 7 ? TONE.crit.fg : days <= 14 ? TONE.warn.fg : "var(--text-secondary)";
    return { text: days < 0 ? "Moment has passed" : days === 0 ? "Last day" : `${days} day${days === 1 ? "" : "s"} left`, color };
}

// ── Gallery ─────────────────────────────────────────────────────────────────

export function IdeaGallery({ ideas, onOpen }: { ideas: api.Idea[]; onOpen: (idea: api.Idea) => void }) {
    return (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 16 }}>
            {ideas.map((idea) => <GalleryCard key={idea.id} idea={idea} onOpen={() => onOpen(idea)} />)}
        </div>
    );
}

function GalleryCard({ idea, onOpen }: { idea: api.Idea; onOpen: () => void }) {
    const d = daysText(idea.days_left);
    const pTone = PRIORITY_TONE[idea.priority] ?? "idle";
    return (
        <button
            onClick={onOpen}
            className="idea-card"
            style={{
                appearance: "none", textAlign: "left", fontFamily: "inherit", color: "inherit", cursor: "pointer",
                background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 14, padding: 0,
                overflow: "hidden", display: "flex", flexDirection: "column",
                opacity: idea.status === "dismissed" ? 0.6 : 1,
                transition: "transform .15s, border-color .15s, box-shadow .15s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.borderColor = "rgba(233,141,32,.45)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = "none"; e.currentTarget.style.borderColor = "var(--border)"; }}
        >
            <Picture url={idea.image_url} status={idea.image_status} aspect="4:5" alt={idea.alt_text ?? idea.title} />
            <div style={{ padding: "10px 12px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{
                    fontSize: 13, fontWeight: 700, lineHeight: 1.3,
                    display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
                }}>{idea.title}</div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 11 }}>
                    {idea.status === "archived" ? <Pill tone="idle">Old sheet</Pill> : <Pill tone={pTone}>{PRIORITY_LABEL[idea.priority] ?? idea.priority}</Pill>}
                    {idea.status === "saved" && <Pill tone="ok">Saved</Pill>}
                    {d && <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: d.color, fontWeight: 700 }}><Clock size={11} />{d.text}</span>}
                    {!idea.caption && idea.status !== "archived" && <span style={{ color: "var(--text-muted)" }}>caption coming</span>}
                </div>
            </div>
        </button>
    );
}

/** The image, or a placeholder that says why there is none. Fixed shape so the grid never jumps. */
function Picture({ url, status, aspect, alt, radius = 0 }: {
    url: string | null | undefined; status?: api.Idea["image_status"]; aspect: string; alt: string; radius?: number;
}) {
    const box: React.CSSProperties = {
        width: "100%", aspectRatio: ratio(aspect), background: "rgba(255,255,255,.035)",
        borderRadius: radius, overflow: "hidden", display: "grid", placeItems: "center",
    };
    if (url) {
        // eslint-disable-next-line @next/next/no-img-element
        return <div style={box}><img src={url} alt={alt} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /></div>;
    }
    const pending = status === "pending";
    return (
        <div style={{ ...box, color: "var(--text-muted)", fontSize: 11.5, textAlign: "center", padding: 16 }}>
            <div style={{ display: "grid", justifyItems: "center", gap: 8 }}>
                {pending ? <Loader size={20} className="spin" /> : <ImageOff size={20} />}
                {pending ? "Making the image" : status === "failed" ? "The image didn't come out" : "No image yet"}
            </div>
        </div>
    );
}

// ── Detail ──────────────────────────────────────────────────────────────────

export function IdeaDetail({
    idea, me, toast, onClose, onPrev, onNext, onChanged, onSave, onDismiss, onRestore, onFeedback, onDraft, drafting,
}: {
    idea: api.Idea | null; me: string | undefined; toast: ToastFn;
    onClose: () => void; onPrev?: () => void; onNext?: () => void;
    /** Server returned a fresher row (caption written, cover changed). */
    onChanged: (idea: Partial<api.Idea> & { id: string }) => void;
    onSave: () => void; onDismiss: () => void; onRestore: () => void;
    onFeedback: (f: string) => Promise<void>;
    onDraft: () => void; drafting: boolean;
}) {
    useEffect(() => {
        if (!idea) return;
        const onKey = (e: KeyboardEvent) => {
            if ((e.target as HTMLElement)?.tagName === "TEXTAREA" || (e.target as HTMLElement)?.tagName === "INPUT") return;
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowLeft" && onPrev) onPrev();
            if (e.key === "ArrowRight" && onNext) onNext();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [idea, onClose, onPrev, onNext]);

    if (!idea) return null;
    return (
        <div onClick={onClose} style={{
            position: "fixed", inset: 0, zIndex: 80, background: "rgba(0,0,0,.7)", backdropFilter: "blur(4px)",
            display: "grid", placeItems: "center", padding: 16,
        }}>
            {onPrev && <NavArrow side="left" onClick={onPrev} />}
            {onNext && <NavArrow side="right" onClick={onNext} />}
            <div
                role="dialog" aria-modal="true" aria-label={idea.title}
                onClick={(e) => e.stopPropagation()}
                style={{
                    ...CARD, background: "var(--bg-darker, #141416)", width: "100%", maxWidth: 1080,
                    maxHeight: "92vh", overflowY: "auto", padding: 0,
                }}
            >
                {/* Phones: the header's close button is below the image, so keep one pinned to the top. */}
                <div className="is-hidden-tablet" style={{ position: "sticky", top: 0, height: 0, zIndex: 3 }}>
                    <button onClick={onClose} aria-label="Close" style={{
                        position: "absolute", right: 10, top: 10, width: 36, height: 36, borderRadius: "50%",
                        border: "1px solid rgba(255,255,255,.15)", background: "rgba(10,10,12,.8)", color: "#fff",
                        fontSize: 20, lineHeight: 1, cursor: "pointer",
                    }}>×</button>
                </div>
                {/* key: a fresh body per idea, so its image list and copy state never leak to the next. */}
                <DetailBody key={idea.id} idea={idea} me={me} toast={toast} onClose={onClose} onChanged={onChanged}
                    onSave={onSave} onDismiss={onDismiss} onRestore={onRestore} onFeedback={onFeedback}
                    onDraft={onDraft} drafting={drafting} />
            </div>
        </div>
    );
}

function NavArrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
    const Icon = side === "left" ? ChevronLeft : ChevronRight;
    // Desktop only: on a phone they sit on top of the content. There, close and pick the next card.
    return (
        <button className="is-hidden-mobile"
            aria-label={side === "left" ? "Previous idea" : "Next idea"}
            onClick={(e) => { e.stopPropagation(); onClick(); }}
            style={{
                position: "fixed", top: "50%", [side]: 18, transform: "translateY(-50%)", zIndex: 81,
                width: 40, height: 40, borderRadius: "50%", border: "1px solid rgba(255,255,255,.12)",
                background: "rgba(20,20,22,.85)", color: "var(--text-primary)", cursor: "pointer",
                display: "grid", placeItems: "center",
            }}
        ><Icon size={18} /></button>
    );
}

function DetailBody({
    idea, me, toast, onClose, onChanged, onSave, onDismiss, onRestore, onFeedback, onDraft, drafting,
}: {
    idea: api.Idea; me: string | undefined; toast: ToastFn; onClose: () => void;
    onChanged: (idea: Partial<api.Idea> & { id: string }) => void;
    onSave: () => void; onDismiss: () => void; onRestore: () => void;
    onFeedback: (f: string) => Promise<void>; onDraft: () => void; drafting: boolean;
}) {
    const [images, setImages] = useState<api.Creative[] | null>(null);
    const [pick, setPick] = useState<string | null>(null);
    const [busy, setBusy] = useState<"image" | "copy" | null>(null);
    const [feedback, setFeedback] = useState(idea.feedback ?? "");

    const loadImages = useCallback(async () => {
        try {
            const { creatives } = await api.getCreatives({ idea_id: idea.id, status: ["favorite", "ready", "pending", "failed"], limit: 40 });
            setImages(creatives ?? []);
        } catch {
            setImages((x) => x ?? []);
        }
    }, [idea.id]);
    useEffect(() => { void loadImages(); }, [loadImages]);

    const pending = images?.some((c) => c.status === "pending") ?? false;
    const waitingCopy = !idea.caption && !idea.copy_error && idea.status !== "archived";
    useVisibleInterval(() => { void loadImages(); }, 6000, pending);
    useVisibleInterval(async () => {
        const { ideas } = await api.getIdeas({ status: [idea.status], limit: 200 }).catch(() => ({ ideas: [] as api.Idea[] }));
        const fresh = ideas.find((i) => i.id === idea.id);
        if (fresh?.caption) onChanged(fresh);
    }, 8000, waitingCopy);

    const usable = (images ?? []).filter((c) => c.url && (c.status === "ready" || c.status === "favorite"));
    const current = usable.find((c) => c.id === pick) ?? usable.find((c) => c.status === "favorite") ?? usable[0] ?? null;
    const caption = idea.caption ?? "";
    const tags = (idea.hashtags ?? []).map((t) => `#${t}`).join(" ");

    const copy = async (text: string, what: string) => {
        try { await navigator.clipboard.writeText(text); toast(`${what} copied`); }
        catch { toast("Couldn't copy", "Your browser blocked the clipboard. Select the text and copy it instead.", true); }
    };

    const download = async () => {
        if (!current?.url) return;
        const name = `${idea.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "idea"}-${(current.aspect ?? "4:5").replace(":", "x")}`;
        try {
            const res = await fetch(current.url);
            if (!res.ok) throw new Error(String(res.status));
            const blob = await res.blob();
            const ext = blob.type.includes("jpeg") ? "jpg" : blob.type.includes("webp") ? "webp" : "png";
            const href = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = href; a.download = `${name}.${ext}`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(href), 2000);
        } catch {
            // Storage refused a cross-site read: open it, where Save Image works.
            window.open(current.url, "_blank", "noopener");
        }
    };

    const anotherImage = async () => {
        setBusy("image");
        try {
            await api.makeCreatives(idea.id, { count: 1, aspect: (current?.aspect as api.Aspect) ?? "4:5", created_by: me });
            toast("Making another image", "It usually takes about a minute. It will appear here.");
            await loadImages();
        } catch (e) {
            toast("Couldn't start an image", api.errMsg(e), true);
        } finally { setBusy(null); }
    };

    const prepare = async (opts: { copy?: boolean }) => {
        setBusy("copy");
        try {
            const r = await api.prepareIdea(idea.id, { ...opts, requested_by: me });
            if (r.idea) onChanged(r.idea);
            if (r.image_started) void loadImages();
            toast(opts.copy ? "New caption written" : "On it", r.image_started ? "The image takes about a minute." : undefined);
        } catch (e) {
            toast("That didn't work", api.errMsg(e), true);
        } finally { setBusy(null); }
    };

    const favourite = async (c: api.Creative) => {
        try {
            await api.updateCreative(c.id, "favorite");
            setImages((list) => (list ?? []).map((x) => (x.id === c.id ? { ...x, status: "favorite" } : x.status === "favorite" ? { ...x, status: "ready" } : x)));
            onChanged({ id: idea.id, image_url: c.url, image_status: "ready" });
            toast("This is now the idea's main image");
        } catch (e) { toast("Couldn't set that", api.errMsg(e), true); }
    };

    const d = daysText(idea.days_left);
    const pTone = PRIORITY_TONE[idea.priority] ?? "idle";
    const closed = idea.status === "dismissed" || idea.status === "used";

    return (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))" }}>
            {/* ── Left: the picture ── */}
            <div style={{ padding: 18, background: "rgba(0,0,0,.25)", display: "flex", flexDirection: "column", gap: 12 }}>
                <Picture url={current?.url ?? null} status={pending ? "pending" : (usable.length ? "ready" : idea.image_status)}
                    aspect={current?.aspect ?? "4:5"} alt={idea.alt_text ?? idea.title} radius={10} />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Btn kind="primary" icon={Download} disabled={!current?.url} onClick={() => void download()}>Download image</Btn>
                    <Btn icon={ImagePlus} busy={busy === "image"} onClick={() => void anotherImage()}>Another image</Btn>
                </div>
                {(usable.length > 1 || pending) && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {usable.map((c) => (
                            <button key={c.id} onClick={() => setPick(c.id)} title="Show this one"
                                style={{
                                    appearance: "none", padding: 0, cursor: "pointer", position: "relative",
                                    width: 64, borderRadius: 7, overflow: "hidden", background: "none",
                                    border: `2px solid ${c.id === current?.id ? "var(--accent-orange)" : "transparent"}`,
                                }}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={c.url!} alt="" style={{ width: "100%", aspectRatio: ratio(c.aspect), objectFit: "cover", display: "block" }} />
                                {c.status === "favorite" && <Star size={12} fill="#f5a840" color="#f5a840" style={{ position: "absolute", top: 4, right: 4 }} />}
                            </button>
                        ))}
                        {pending && (
                            <div style={{ width: 64, aspectRatio: "4 / 5", borderRadius: 7, background: "rgba(255,255,255,.05)", display: "grid", placeItems: "center" }}>
                                <Loader size={14} className="spin" />
                            </div>
                        )}
                    </div>
                )}
                {current && current.status !== "favorite" && usable.length > 1 && (
                    <Btn small kind="subtle" icon={Star} onClick={() => void favourite(current)}>Make this the main image</Btn>
                )}
            </div>

            {/* ── Right: what it is, and the copy ── */}
            <div style={{ padding: "18px 22px 22px", display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
                            <Pill tone={pTone}>{PRIORITY_LABEL[idea.priority] ?? idea.priority}</Pill>
                            <Pill tone="idle">{CLASS_LABEL[idea.classification] ?? idea.classification}</Pill>
                            {d && <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: d.color, fontWeight: 700, fontSize: 11.5 }}><Clock size={12} />{d.text}</span>}
                            {idea.status === "saved" && <Pill tone="ok">Saved</Pill>}
                        </div>
                        <h2 style={{ fontSize: 19, fontWeight: 700, margin: 0, lineHeight: 1.25 }}>{idea.title}</h2>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                            {idea.platforms.map(platformLabel).join(" · ")} · {idea.format}
                        </div>
                    </div>
                    <button onClick={onClose} aria-label="Close" style={{ appearance: "none", background: "none", border: 0, color: "var(--text-muted)", cursor: "pointer", fontSize: 20, lineHeight: 1 }}>×</button>
                </div>

                {/* Caption */}
                <section>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                        <span style={LABEL}>Caption</span>
                        <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                            {caption && <Btn small icon={Copy} onClick={() => void copy(caption, "Caption")}>Copy</Btn>}
                            {caption && tags && <Btn small icon={Copy} onClick={() => void copy(`${caption}\n\n${tags}`, "Caption and hashtags")}>Copy with hashtags</Btn>}
                        </span>
                    </div>
                    {caption ? (
                        <div style={{ ...COPYBOX, whiteSpace: "pre-wrap" }}>{caption}</div>
                    ) : idea.copy_error ? (
                        <Callout tone="warn" title="The caption didn't get written"
                            action={<Btn small icon={RefreshCw} busy={busy === "copy"} onClick={() => void prepare({})}>Try again</Btn>}>
                            {idea.copy_error}
                        </Callout>
                    ) : idea.status === "archived" ? (
                        <div style={{ ...COPYBOX, color: "var(--text-muted)" }}>
                            No caption for old sheet ideas. <Btn small kind="subtle" busy={busy === "copy"} onClick={() => void prepare({ copy: true })}>Write one</Btn>
                        </div>
                    ) : (
                        <div style={{ ...COPYBOX, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 8 }}>
                            <Loader size={13} className="spin" /> Writing the caption…
                            <Btn small kind="subtle" busy={busy === "copy"} onClick={() => void prepare({})} style={{ marginLeft: "auto" }}>Write it now</Btn>
                        </div>
                    )}
                    {caption && (
                        <Btn small kind="subtle" icon={RefreshCw} busy={busy === "copy"} onClick={() => void prepare({ copy: true })} style={{ marginTop: 6 }}>
                            Write a different caption
                        </Btn>
                    )}
                </section>

                {tags && (
                    <section>
                        <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
                            <span style={LABEL}>Hashtags</span>
                            <span style={{ marginLeft: "auto" }}><Btn small icon={Copy} onClick={() => void copy(tags, "Hashtags")}>Copy</Btn></span>
                        </div>
                        <div style={{ ...COPYBOX, fontFamily: MONO, fontSize: 12 }}>{tags}</div>
                    </section>
                )}

                {idea.overlay_text && (
                    <Fact label="Text on the image"><span style={{ fontWeight: 600 }}>&ldquo;{idea.overlay_text}&rdquo;</span></Fact>
                )}

                {/* The idea behind the post: enough to pick it up and run with it. */}
                <section style={{ display: "grid", gap: 10, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,.06)" }}>
                    {idea.pain_point && <Fact label="What people are asking">{idea.pain_point}</Fact>}
                    <Fact label="The idea">{idea.copy_angle}</Fact>
                    <Fact label="What's happening">{idea.observed}</Fact>
                    <Fact label="Why it fits us">{idea.fit}</Fact>
                    <Fact label="Who it's for">{idea.audience}</Fact>
                    {idea.sources?.length > 0 && (
                        <Fact label="Where this came from">
                            <ul style={{ margin: 0, paddingLeft: 16, display: "grid", gap: 3 }}>
                                {idea.sources.slice(0, 5).map((s) => (
                                    <li key={s.url} style={{ fontSize: 12 }}>
                                        <a href={s.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-amber)" }}>
                                            {s.title} <ExternalLink size={10} />
                                        </a>
                                        {s.published_at && <span style={{ color: "var(--text-muted)" }}> · {s.published_at}</span>}
                                    </li>
                                ))}
                            </ul>
                        </Fact>
                    )}
                    {idea.limitations && <Fact label="Worth knowing"><span style={{ color: "var(--text-muted)" }}>{idea.limitations}</span></Fact>}
                </section>

                {/* Keep, pass, and tell research what to do differently. */}
                <section style={{ paddingTop: 12, borderTop: "1px solid rgba(255,255,255,.06)", display: "grid", gap: 10 }}>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {closed ? (
                            <Btn icon={RotateCcw} onClick={onRestore}>Move back to New</Btn>
                        ) : (
                            <>
                                <Btn icon={idea.status === "saved" ? BookmarkCheck : Bookmark} onClick={onSave}>
                                    {idea.status === "saved" ? "Saved" : "Save"}
                                </Btn>
                                <Btn kind="danger" icon={XCircle} onClick={onDismiss}>Not for us</Btn>
                            </>
                        )}
                        <Btn kind="subtle" icon={Send} busy={drafting} onClick={onDraft}
                            title="Makes a draft post in Posts, for someone to approve and schedule from here">
                            Send for approval instead
                        </Btn>
                    </div>
                    <div>
                        <label style={{ ...LABEL, display: "flex", alignItems: "center", gap: 6 }}><MessageSquare size={11} /> Note for research</label>
                        <div style={{ display: "flex", gap: 8 }}>
                            <input value={feedback} onChange={(e) => setFeedback(e.target.value)}
                                placeholder="e.g. love this look, more like it"
                                style={{ ...INPUT, flex: 1, padding: "7px 10px", fontSize: 12.5 }} />
                            <Btn small disabled={feedback.trim() === (idea.feedback ?? "").trim()} onClick={() => void onFeedback(feedback.trim())}>
                                <Check size={12} /> Save note
                            </Btn>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}

const COPYBOX: React.CSSProperties = {
    background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.07)", borderRadius: 9,
    padding: "11px 13px", fontSize: 13, lineHeight: 1.55,
};

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <div style={{ ...LABEL, marginBottom: 3 }}>{label}</div>
            <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>{children}</div>
        </div>
    );
}
