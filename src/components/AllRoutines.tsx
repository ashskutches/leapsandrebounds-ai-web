"use client";
/**
 * AllRoutines — every scheduled routine across every agent, in one place.
 *
 * The per-agent view (AgentRoutines, on /agents/[id]) only shows a routine if you already
 * know which agent owns it. This tab exists because on 2026-11-18 the only way to see all
 * 55 enabled routines was a curl — and 22 of them turned out to belong to agents that had
 * been deleted, so they had silently never run. Those are flagged "Agent missing" here.
 *
 * Writes go through the same leapsandrebounds-ai-api endpoints the per-agent view uses:
 *   PATCH /admin/routines/:id/toggle · POST /admin/routines (upsert) ·
 *   POST /admin/routines/:id/run · DELETE /admin/routines/:id
 * The runner re-reads cron and prompt on its 5-minute sync, so an edit takes effect
 * without a restart.
 */
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Clock, Play, Pencil, Trash2, Loader2, Search, AlertTriangle, CheckCircle2, XCircle, RefreshCw } from "lucide-react";

const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL || "http://localhost:3000";

interface Routine {
    id: string;
    agent_id: string;
    name: string;
    description: string | null;
    cron: string;
    prompt: string;
    enabled: boolean;
    report_to_discord: boolean;
    last_run_at: string | null;
    last_status: "success" | "error" | "running" | null;
    approval_status: "approved" | "pending" | "rejected" | null;
    created_at: string;
    [k: string]: unknown;
}
interface AgentLite { id: string; name: string; emoji?: string }

type Filter = "active" | "paused" | "missing" | "all";

const CRON_PRESETS = [
    { label: "Every 2 hrs",  value: "0 */2 * * *" },
    { label: "Every 4 hrs",  value: "0 */4 * * *" },
    { label: "Daily 9am",    value: "0 9 * * *" },
    { label: "Mon–Fri 9am",  value: "0 9 * * 1-5" },
    { label: "Weekly Mon",   value: "0 9 * * 1" },
    { label: "1st of month", value: "0 9 1 * *" },
];

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Plain-English reading of the cron shapes this app actually uses; falls back to the raw expression. */
export function describeCron(expr: string): string {
    const p = expr.trim().split(/\s+/);
    if (p.length !== 5) return expr;
    const [min, hour, dom, mon, dow] = p as [string, string, string, string, string];
    const time = /^\d+$/.test(hour) && /^\d+$/.test(min)
        ? (() => { const h = +hour; const ampm = h >= 12 ? "pm" : "am"; const h12 = h % 12 || 12; return `${h12}${+min ? `:${min.padStart(2, "0")}` : ""}${ampm}`; })()
        : null;
    const every = hour.match(/^\*\/(\d+)$/);
    if (every && dom === "*" && mon === "*" && dow === "*") return `Every ${every[1]} hrs`;
    if (hour === "*" && dom === "*" && dow === "*" && /^\d+$/.test(min)) return "Hourly";
    if (!time || mon !== "*") return expr;
    if (dom === "*" && dow === "*") return `Daily ${time}`;
    if (dom === "*" && dow === "1-5") return `Weekdays ${time}`;
    if (dom === "*") {
        const names = dow.toUpperCase().split(",").map(d => /^\d$/.test(d) ? DAYS[+d] : d.charAt(0) + d.slice(1).toLowerCase());
        return `${names.join(", ")} ${time}`;
    }
    if (dow === "*" && /^\d+$/.test(dom)) return `Monthly on the ${dom}${["th","st","nd","rd"][(+dom % 10 > 3 || [11,12,13].includes(+dom)) ? 0 : +dom % 10]} · ${time}`;
    if (dow === "*" && /^\d+-\d+$/.test(dom)) return `Days ${dom} of the month · ${time}`;
    return expr;
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

function relative(ts: string | null) {
    if (!ts) return "Never run";
    const m = Math.floor((Date.now() - new Date(ts).getTime()) / 60000);
    if (m < 1) return "Just now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
}

const label: React.CSSProperties = { display: "block", fontSize: 10, fontWeight: 800, color: "#64748b", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 4 };
const input: React.CSSProperties = { width: "100%", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#e2e8f0", padding: "7px 10px", fontSize: 12, fontFamily: "inherit" };

function StatusPill({ status }: { status: Routine["last_status"] }) {
    if (status === "success") return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10, color: "#34d399" }}><CheckCircle2 size={11} />success</span>;
    if (status === "error")   return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10, color: "#ef4444" }}><XCircle size={11} />error</span>;
    if (status === "running") return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10, color: "#06b6d4" }}><Loader2 size={11} style={{ animation: "spin 1s linear infinite" }} />running</span>;
    return <span style={{ fontSize: 10, color: "#475569" }}>—</span>;
}

function Toggle({ on, busy, onClick, title }: { on: boolean; busy: boolean; onClick: () => void; title: string }) {
    return (
        <button onClick={onClick} disabled={busy} title={title} aria-label={title} style={{
            width: 34, height: 18, borderRadius: 9, border: "none", cursor: busy ? "wait" : "pointer", flexShrink: 0,
            background: on ? "#22c55e" : "rgba(255,255,255,0.12)", position: "relative", transition: "background 0.15s", opacity: busy ? 0.5 : 1,
        }}>
            <span style={{ position: "absolute", top: 2, left: on ? 18 : 2, width: 14, height: 14, borderRadius: "50%", background: "#fff", transition: "left 0.15s" }} />
        </button>
    );
}

// ── Editor ────────────────────────────────────────────────────────────────────
function EditRoutine({ routine, agents, onClose, onSaved }: { routine: Routine; agents: AgentLite[]; onClose: () => void; onSaved: () => void }) {
    const [form, setForm] = useState<Routine>(routine);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const set = <K extends keyof Routine>(k: K, v: Routine[K]) => setForm(f => ({ ...f, [k]: v }));
    const agentKnown = agents.some(a => a.id === form.agent_id);

    const save = async () => {
        setSaving(true); setError(null);
        try {
            const res = await fetch(`${BOT_URL}/admin/routines`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: form.id, agent_id: form.agent_id, name: form.name.trim(), description: form.description,
                    cron: form.cron.trim(), prompt: form.prompt, enabled: form.enabled, report_to_discord: form.report_to_discord,
                }),
            });
            if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || `Error ${res.status}`); }
            onSaved();
        } catch (e) { setError(errMsg(e)); } finally { setSaving(false); }
    };

    return (
        <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}>
            <motion.div onClick={e => e.stopPropagation()} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                style={{ background: "#12121a", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, width: "100%", maxWidth: 640, padding: "1.25rem", maxHeight: "90vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <p style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, color: "#fff", fontWeight: 900, fontSize: 14 }}><Clock size={15} color="#e98d20" />Edit routine</p>
                    <button className="delete" onClick={onClose} aria-label="Close" />
                </div>

                <div><span style={label}>Name</span><input style={input} value={form.name} onChange={e => set("name", e.target.value)} /></div>

                <div>
                    <span style={label}>Agent</span>
                    <select style={input} value={form.agent_id} onChange={e => set("agent_id", e.target.value)}>
                        {!agentKnown && <option value={form.agent_id}>⚠ {form.agent_id} (deleted)</option>}
                        {agents.map(a => <option key={a.id} value={a.id}>{a.emoji ?? "🤖"} {a.name}</option>)}
                    </select>
                    {!agentKnown && <p style={{ fontSize: 11, color: "#f59e0b", margin: "4px 0 0" }}>This agent no longer exists, so the routine cannot run. Pick a live agent to revive it.</p>}
                </div>

                <div>
                    <span style={label}>Schedule <span style={{ color: "#94a3b8", textTransform: "none", letterSpacing: 0, fontWeight: 600 }}>— {describeCron(form.cron)} (Eastern)</span></span>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                        {CRON_PRESETS.map(p => (
                            <button key={p.value} type="button" onClick={() => set("cron", p.value)} style={{
                                fontSize: 11, padding: "3px 8px", borderRadius: 6, cursor: "pointer",
                                background: form.cron === p.value ? "rgba(233,141,32,0.15)" : "rgba(255,255,255,0.05)",
                                border: form.cron === p.value ? "1px solid rgba(233,141,32,0.4)" : "1px solid transparent",
                                color: form.cron === p.value ? "#e98d20" : "#94a3b8",
                            }}>{p.label}</button>
                        ))}
                    </div>
                    <input style={{ ...input, fontFamily: "monospace" }} value={form.cron} onChange={e => set("cron", e.target.value)} />
                </div>

                <div>
                    <span style={label}>Prompt</span>
                    <textarea style={{ ...input, minHeight: 260, resize: "vertical", lineHeight: 1.5 }} value={form.prompt} onChange={e => set("prompt", e.target.value)} />
                </div>

                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#cbd5e1", cursor: "pointer" }}>
                    <input type="checkbox" checked={form.enabled} onChange={e => set("enabled", e.target.checked)} /> Active
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#cbd5e1", cursor: "pointer" }}>
                    <input type="checkbox" checked={!!form.report_to_discord} onChange={e => set("report_to_discord", e.target.checked)} /> Post each run&apos;s output to the agent&apos;s Discord channel
                </label>

                {error && <p style={{ color: "#ef4444", fontSize: 12, margin: 0 }}>{error}</p>}
                <div style={{ display: "flex", gap: 10 }}>
                    <button className="button is-dark is-fullwidth" onClick={onClose}>Cancel</button>
                    <button className={`button is-warning is-fullwidth ${saving ? "is-loading" : ""}`} disabled={!form.name.trim() || !form.cron.trim() || !form.prompt.trim()} onClick={save}>Save changes</button>
                </div>
            </motion.div>
        </div>
    );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export function AllRoutines() {
    const [routines, setRoutines] = useState<Routine[]>([]);
    const [agents, setAgents] = useState<AgentLite[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [filter, setFilter] = useState<Filter>("active");
    const [query, setQuery] = useState("");
    const [busy, setBusy] = useState<Record<string, boolean>>({});
    const [notice, setNotice] = useState<string | null>(null);
    const [editing, setEditing] = useState<Routine | null>(null);
    const [expanded, setExpanded] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoadError(null);
        try {
            const [r, a] = await Promise.all([
                fetch(`${BOT_URL}/admin/routines`).then(x => { if (!x.ok) throw new Error(`routines ${x.status}`); return x.json(); }),
                fetch(`${BOT_URL}/admin/agents`).then(x => { if (!x.ok) throw new Error(`agents ${x.status}`); return x.json(); }),
            ]);
            setRoutines(Array.isArray(r) ? r : []);
            const list: AgentLite[] = Array.isArray(a) ? a : (a.agents ?? []);
            setAgents(list.map(x => ({ id: x.id, name: x.name, emoji: x.emoji })).sort((p, q) => p.name.localeCompare(q.name)));
        } catch (e) {
            setLoadError(errMsg(e));
        } finally { setLoading(false); }
    }, []);
    useEffect(() => { load(); }, [load]);

    const agentById = useMemo(() => new Map(agents.map(a => [a.id, a])), [agents]);
    // Only call an agent missing once the agent list has actually loaded.
    const isMissing = useCallback((r: Routine) => agents.length > 0 && !agentById.has(r.agent_id), [agents, agentById]);

    const counts = useMemo(() => ({
        active:  routines.filter(r => r.enabled && !isMissing(r)).length,
        paused:  routines.filter(r => !r.enabled && !isMissing(r)).length,
        missing: routines.filter(isMissing).length,
        all:     routines.length,
    }), [routines, isMissing]);

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        return routines
            .filter(r => filter === "all" ? true : filter === "missing" ? isMissing(r) : !isMissing(r) && (filter === "active" ? r.enabled : !r.enabled))
            .filter(r => !q || r.name.toLowerCase().includes(q) || r.prompt.toLowerCase().includes(q) || (agentById.get(r.agent_id)?.name ?? r.agent_id).toLowerCase().includes(q))
            .sort((a, b) => (agentById.get(a.agent_id)?.name ?? "~" + a.agent_id).localeCompare(agentById.get(b.agent_id)?.name ?? "~" + b.agent_id) || a.name.localeCompare(b.name));
    }, [routines, filter, query, isMissing, agentById]);

    const withBusy = async (id: string, fn: () => Promise<void>) => {
        setBusy(b => ({ ...b, [id]: true }));
        try { await fn(); } catch (e) { setNotice(`⚠ ${errMsg(e)}`); } finally { setBusy(b => ({ ...b, [id]: false })); }
    };

    const toggle = (r: Routine) => withBusy(r.id, async () => {
        const res = await fetch(`${BOT_URL}/admin/routines/${r.id}/toggle`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !r.enabled }) });
        if (!res.ok) throw new Error(`Could not ${r.enabled ? "pause" : "enable"} "${r.name}" (${res.status})`);
        setRoutines(rs => rs.map(x => x.id === r.id ? { ...x, enabled: !r.enabled } : x));
    });

    const runNow = (r: Routine) => {
        if (!confirm(`Run "${r.name}" now?\n\nIt runs exactly as scheduled — including any emails, DMs or posts its prompt asks for.`)) return;
        return withBusy(r.id, async () => {
            const res = await fetch(`${BOT_URL}/admin/routines/${r.id}/run`, { method: "POST" });
            const b = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(b.error || `Run failed (${res.status})`);
            setNotice(`▶ Started "${r.name}"`);
            setRoutines(rs => rs.map(x => x.id === r.id ? { ...x, last_status: "running", last_run_at: new Date().toISOString() } : x));
        });
    };

    const remove = (r: Routine) => {
        if (!confirm(`Delete "${r.name}" permanently?\n\nPausing keeps it; deleting cannot be undone.`)) return;
        return withBusy(r.id, async () => {
            const res = await fetch(`${BOT_URL}/admin/routines/${r.id}`, { method: "DELETE" });
            if (!res.ok) throw new Error(`Delete failed (${res.status})`);
            setRoutines(rs => rs.filter(x => x.id !== r.id));
        });
    };

    const FILTERS: { id: Filter; label: string; color: string }[] = [
        { id: "active",  label: "Active",        color: "#22c55e" },
        { id: "paused",  label: "Paused",        color: "#94a3b8" },
        { id: "missing", label: "Agent missing", color: "#f59e0b" },
        { id: "all",     label: "All",           color: "#e98d20" },
    ];

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                {FILTERS.map(f => (
                    <button key={f.id} onClick={() => setFilter(f.id)} style={{
                        display: "flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 700, padding: "5px 11px", borderRadius: 999, cursor: "pointer",
                        border: `1px solid ${filter === f.id ? f.color : "rgba(255,255,255,0.08)"}`,
                        background: filter === f.id ? `${f.color}1a` : "transparent", color: filter === f.id ? f.color : "#64748b",
                    }}>
                        {f.label}<span style={{ opacity: 0.8 }}>{counts[f.id]}</span>
                    </button>
                ))}
                <div style={{ position: "relative", flex: "1 1 200px", maxWidth: 320, marginLeft: "auto" }}>
                    <Search size={12} color="#475569" style={{ position: "absolute", left: 9, top: 9 }} />
                    <input placeholder="Search name, agent or prompt" value={query} onChange={e => setQuery(e.target.value)} style={{ ...input, paddingLeft: 27 }} />
                </div>
                <button onClick={() => { setLoading(true); load(); }} title="Refresh" aria-label="Refresh" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, color: "#64748b", padding: "6px 8px", cursor: "pointer" }}><RefreshCw size={12} /></button>
            </div>

            {filter === "missing" && counts.missing > 0 && (
                <div style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "10px 12px", borderRadius: 10, background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.25)", fontSize: 12, color: "#fbbf24" }}>
                    <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>These routines point at agents that were deleted, so they never run — even when marked active. Edit one to move it to a live agent, or delete it.</span>
                </div>
            )}
            {notice && <div onClick={() => setNotice(null)} style={{ fontSize: 12, color: "#cbd5e1", padding: "8px 12px", borderRadius: 8, background: "rgba(255,255,255,0.04)", cursor: "pointer" }}>{notice}</div>}
            {loadError && <p style={{ color: "#ef4444", fontSize: 12 }}>Could not load routines: {loadError}</p>}

            {loading ? (
                <p style={{ color: "#475569", fontSize: 12 }}>Loading routines…</p>
            ) : shown.length === 0 ? (
                <p style={{ color: "#475569", fontSize: 12, padding: "2rem 0", textAlign: "center" }}>No routines here.</p>
            ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {shown.map(r => {
                        const agent = agentById.get(r.agent_id);
                        const missing = isMissing(r);
                        const open = expanded === r.id;
                        return (
                            <div key={r.id} style={{ border: "1px solid rgba(255,255,255,0.06)", borderLeft: `3px solid ${missing ? "#f59e0b" : r.enabled ? "#22c55e" : "#334155"}`, borderRadius: 10, background: "rgba(255,255,255,0.02)" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", flexWrap: "wrap" }}>
                                    <Toggle on={r.enabled} busy={!!busy[r.id]} onClick={() => toggle(r)} title={r.enabled ? "Pause" : "Enable"} />
                                    <button onClick={() => setExpanded(open ? null : r.id)} style={{ flex: "1 1 240px", minWidth: 0, textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit" }}>
                                        <p style={{ margin: 0, color: "#e2e8f0", fontWeight: 800, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</p>
                                        <p style={{ margin: "2px 0 0", fontSize: 11, color: missing ? "#f59e0b" : "#64748b" }}>
                                            {missing ? <>⚠ Agent missing · {r.agent_id}</> : <>{agent?.emoji ?? "🤖"} {agent?.name ?? r.agent_id}</>}
                                            <span style={{ color: "#475569" }}> · {describeCron(r.cron)}{r.report_to_discord ? " · Discord" : ""}</span>
                                        </p>
                                    </button>
                                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, minWidth: 90 }}>
                                        <StatusPill status={r.last_status} />
                                        <span style={{ fontSize: 10, color: "#475569" }}>{relative(r.last_run_at)}</span>
                                    </div>
                                    <div style={{ display: "flex", gap: 4 }}>
                                        <button onClick={() => runNow(r)} disabled={!!busy[r.id] || missing} title={missing ? "Agent missing — cannot run" : "Run now"} aria-label="Run now" style={iconBtn(missing)}><Play size={12} /></button>
                                        <button onClick={() => setEditing(r)} title="Edit" aria-label="Edit" style={iconBtn(false)}><Pencil size={12} /></button>
                                        <button onClick={() => remove(r)} disabled={!!busy[r.id]} title="Delete" aria-label="Delete" style={{ ...iconBtn(false), color: "#ef4444" }}><Trash2 size={12} /></button>
                                    </div>
                                </div>
                                <AnimatePresence>
                                    {open && (
                                        <motion.pre initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                                            style={{ margin: 0, padding: "0 12px 12px 58px", whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 11, lineHeight: 1.5, color: "#94a3b8", background: "none", fontFamily: "inherit", overflow: "hidden" }}>
                                            {r.prompt}
                                        </motion.pre>
                                    )}
                                </AnimatePresence>
                            </div>
                        );
                    })}
                </div>
            )}

            {editing && <EditRoutine routine={editing} agents={agents} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setNotice(`✓ Saved — the scheduler picks it up within 5 minutes`); load(); }} />}
        </div>
    );
}

function iconBtn(disabled: boolean): React.CSSProperties {
    return {
        display: "flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 7,
        background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
        color: disabled ? "#334155" : "#94a3b8", cursor: disabled ? "not-allowed" : "pointer",
    };
}
