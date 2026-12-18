"use client";
/**
 * Content → Agent Content → Review rounds
 *
 * A round is a batch of random product images made to be judged: a person
 * approves or rejects each one, and the agent reviewer's verdict sits under the
 * picture so the two can be compared. It replaces the accuracy rounds Claude ran
 * by hand on 2026-12-16 in throwaway pages, which only Claude could start.
 *
 * ── Blind by default ───────────────────────────────────────────────────────────
 * The reviewer's verdict stays hidden on a card until the person has voted on it.
 * Seeing "pass 88" first anchors the human verdict, and the human verdict is the
 * thing the reviewer is being measured (and calibrated) against.
 *
 * ── Two numbers, not one ───────────────────────────────────────────────────────
 * Agreement with people is only half the measurement. On 2026-12-16 a tuned
 * reviewer agreed with 23 of 23 rejections and failed 5 of 5 real product
 * photographs: it failed everything. The self-test runs it on the product's own
 * photos, which must pass. Read the two together.
 *
 * Votes go through the ordinary verdict route, so a round vote calibrates the
 * reviewer exactly like a vote in the queue.
 */
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  ThumbsUp, ThumbsDown, Loader2, RefreshCw, Play, ShieldCheck, ShieldAlert, Eye, EyeOff,
  ArrowLeft, FlaskConical, X,
} from "lucide-react";
import { WEB_ACTOR } from "@/app/lib/apiIdentity";

const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL || "http://localhost:3001";
const API = `${BOT_URL}/admin/agent-content`;

// ── Types ──────────────────────────────────────────────────────────────────────

interface Agreement { n: number; agreed: number; falsePass: number; falseFail: number }

interface Round {
  id: string;
  created_at: string;
  created_by: string | null;
  note: string | null;
  count: number;
  sizes: string[];
  status: "generating" | "ready" | "failed";
  progress: { total?: number; done?: number; failed?: number; rereview?: { running?: boolean; total?: number; done?: number } } | null;
  error: string | null;
  images?: number;
  reviewed?: number;
  approved?: number;
  agentPass?: number;
  agreement?: Agreement | null;
}

interface Check { name: string; ok: boolean; note?: string }

interface Item {
  id: string;
  image_url: string;
  prompt: string | null;
  size_label: string | null;
  verdict: "approved" | "rejected" | null;
  verdict_note: string | null;
  agent_verdict: "pass" | "fail" | null;
  agent_score: number | null;
  agent_review: { summary?: string; checks?: Check[] } | null;
}

interface SelftestResult {
  n?: number;
  passed?: number;
  results?: { url: string; view: string; verdict: string | null; score: number | null; failedChecks: { name: string; note: string }[] }[];
}

// ── Helpers ────────────────────────────────────────────────────────────────────

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

function pct(a: Agreement | null | undefined): string {
  return a && a.n ? `${Math.round((a.agreed / a.n) * 100)}%` : "n/a";
}

function agreementOf(items: Item[]): Agreement {
  const both = items.filter(i => i.verdict && i.agent_verdict);
  return {
    n: both.length,
    agreed: both.filter(i => (i.agent_verdict === "pass") === (i.verdict === "approved")).length,
    falsePass: both.filter(i => i.agent_verdict === "pass" && i.verdict === "rejected").length,
    falseFail: both.filter(i => i.agent_verdict === "fail" && i.verdict === "approved").length,
  };
}

/** "a woman in her 50s bouncing on a blue 40 inch rebounder…" → "blue". */
function colorOf(prompt: string | null): string {
  const m = (prompt ?? "").match(/\b(blue|orange|grey|gray|purple|green|red|pink|black)\b/i);
  return m ? m[1]!.toLowerCase() : "";
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function ReviewRounds() {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Start form
  const [count, setCount] = useState(30);
  const [sizes, setSizes] = useState<string[]>(["40", "48"]);
  const [note, setNote] = useState("");
  const [starting, setStarting] = useState(false);

  // Self-test
  const [selftest, setSelftest] = useState<SelftestResult | null>(null);
  const [selftesting, setSelftesting] = useState(false);

  const loadRounds = useCallback(async () => {
    try {
      const d = await getJson<{ rounds: Round[] }>(`${API}/rounds`);
      setRounds(d.rounds ?? []);
      setError(null);
    } catch (e: unknown) {
      setError(`Could not load rounds: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRounds();
  }, [loadRounds]);

  // Poll the list while anything is still generating.
  useEffect(() => {
    if (openId || !rounds.some(r => r.status === "generating")) return;
    const t = setInterval(() => void loadRounds(), 8000);
    return () => clearInterval(t);
  }, [rounds, openId, loadRounds]);

  const start = useCallback(async () => {
    setStarting(true);
    try {
      const d = await getJson<{ round: Round }>(`${API}/rounds`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count, sizes, note: note.trim() || null, created_by: WEB_ACTOR }),
      });
      setNote("");
      await loadRounds();
      setOpenId(d.round.id);
    } catch (e: unknown) {
      setError(`Could not start a round: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setStarting(false);
    }
  }, [count, sizes, note, loadRounds]);

  const runSelftest = useCallback(async () => {
    setSelftesting(true);
    setSelftest(null);
    try {
      setSelftest(await getJson<SelftestResult>(`${API}/reviewer-selftest`, { method: "POST" }));
    } catch (e: unknown) {
      setError(`Self-test failed: ${e instanceof Error ? e.message : "unknown error"}`);
    } finally {
      setSelftesting(false);
    }
  }, []);

  if (openId) return <RoundView id={openId} onBack={() => { setOpenId(null); void loadRounds(); }} />;

  return (
    <div>
      {error && <Banner text={error} onClose={() => setError(null)} />}

      {/* ── Start a round ─────────────────────────────────────────────────── */}
      <div style={panel}>
        <div style={{ fontWeight: 700, color: "#e2e8f0", fontSize: 13, marginBottom: 4 }}>Start a review round</div>
        <p style={{ color: "#64748b", fontSize: 12, margin: "0 0 0.75rem" }}>
          Makes random rebounder images to judge. Approve what you would run as is, reject the rest with a reason.
          The reviewer&apos;s verdict appears under each image once you have voted on it.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "flex-end" }}>
          <label style={lbl}>
            Images
            <input id="round-count" type="number" min={6} max={40} value={count}
              onChange={e => setCount(Math.max(6, Math.min(40, Number(e.target.value) || 6)))}
              style={{ ...input, width: 80 }} />
          </label>
          <div style={lbl}>
            Sizes
            <div style={{ display: "flex", gap: "0.35rem" }}>
              {["40", "48"].map(s => {
                const on = sizes.includes(s);
                return (
                  <button key={s} type="button"
                    onClick={() => setSizes(cur => on ? (cur.length > 1 ? cur.filter(x => x !== s) : cur) : [...cur, s])}
                    style={chip("#38bdf8", on)}>{s}&Prime;</button>
                );
              })}
            </div>
          </div>
          <label style={{ ...lbl, flex: "1 1 220px" }}>
            Note (optional)
            <input id="round-note" type="text" value={note} placeholder="What changed since the last round?"
              onChange={e => setNote(e.target.value)} style={input} />
          </label>
          <button onClick={() => void start()} disabled={starting} style={btn("#10b981")}>
            {starting ? <Loader2 size={12} className="spin" /> : <Play size={12} />} Start round
          </button>
        </div>
      </div>

      {/* ── Self-test ─────────────────────────────────────────────────────── */}
      <div style={{ ...panel, display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <div style={{ fontWeight: 700, color: "#e2e8f0", fontSize: 13 }}>Reviewer self-test</div>
          <p style={{ color: "#64748b", fontSize: 12, margin: "2px 0 0" }}>
            Runs the reviewer on our own product photos. They are correct, so it should pass nearly all of them.
            A reviewer that agrees with every rejection but fails real photos is just failing everything.
          </p>
        </div>
        <button onClick={() => void runSelftest()} disabled={selftesting} style={btn("#a78bfa")}>
          {selftesting ? <Loader2 size={12} className="spin" /> : <FlaskConical size={12} />}
          {selftesting ? "Testing (a minute or two)" : "Run self-test"}
        </button>
        {selftest && (
          <div style={{ flexBasis: "100%" }}>
            <div style={{ fontWeight: 800, fontSize: 15, color: (selftest.passed ?? 0) >= (selftest.n ?? 1) * 0.8 ? "#10b981" : "#ef4444" }}>
              Passed {selftest.passed ?? 0} of {selftest.n ?? 0} real photos
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "0.5rem", marginTop: "0.5rem" }}>
              {(selftest.results ?? []).map(r => (
                <div key={r.url} style={{ background: "rgba(0,0,0,0.25)", borderRadius: 8, overflow: "hidden", minWidth: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.url} alt="" style={{ width: "100%", aspectRatio: "1/1", objectFit: "cover", display: "block" }} />
                  <div style={{ padding: "0.35rem 0.5rem", fontSize: 11 }}>
                    <span style={{ color: r.verdict === "pass" ? "#10b981" : "#ef4444", fontWeight: 700 }}>
                      {r.verdict ?? "not assessed"}{r.score != null ? ` · ${r.score}` : ""}
                    </span>
                    {r.failedChecks.length > 0 && (
                      <div style={{ color: "#94a3b8", marginTop: 2 }}>
                        {r.failedChecks.map(c => c.name.replace(/_/g, " ")).join(", ")}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Rounds ────────────────────────────────────────────────────────── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "1rem 0 0.5rem" }}>
        <div style={{ fontWeight: 700, color: "#e2e8f0", fontSize: 13 }}>Rounds</div>
        <button onClick={() => void loadRounds()} style={btn("#64748b")}><RefreshCw size={12} /> Refresh</button>
      </div>
      {loading ? (
        <div style={{ color: "#64748b", fontSize: 12 }}><Loader2 size={12} className="spin" /> Loading</div>
      ) : rounds.length === 0 ? (
        <div style={{ color: "#64748b", fontSize: 12 }}>No rounds yet. Start one above.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
          {rounds.map(r => (
            <button key={r.id} onClick={() => setOpenId(r.id)} style={roundRow}>
              <span style={{ color: "#e2e8f0", fontWeight: 700, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "1 1 200px", textAlign: "left" }}>
                {new Date(r.created_at).toLocaleString()} · {(r.sizes ?? []).map(s => `${s}″`).join(" + ")}
                {r.note ? ` · ${r.note}` : ""}
              </span>
              <StatusPill round={r} />
              <span style={small}>{r.reviewed ?? 0}/{r.images ?? 0} reviewed</span>
              <span style={small}>{r.approved ?? 0} approved</span>
              <span style={small}>reviewer passes {r.agentPass ?? 0}</span>
              <span style={small}>agrees {pct(r.agreement)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── One round ──────────────────────────────────────────────────────────────────

function RoundView({ id, onBack }: { id: string; onBack: () => void }) {
  const [round, setRound] = useState<Round | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [blind, setBlind] = useState(true);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);
  // Optimistic verdicts survive a poll that lands before the server has them.
  const pending = useRef<Record<string, { verdict: Item["verdict"]; note: string | null }>>({});

  const load = useCallback(async () => {
    try {
      const d = await getJson<{ round: Round; items: Item[] }>(`${API}/rounds/${id}`);
      setRound(d.round);
      setItems((d.items ?? []).map(i => {
        const p = pending.current[i.id];
        if (!p) return i;
        if (i.verdict === p.verdict) { delete pending.current[i.id]; return i; }
        return { ...i, verdict: p.verdict, verdict_note: p.note };
      }));
      setError(null);
    } catch (e: unknown) {
      setError(`Could not load this round: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const working = round?.status === "generating" || Boolean(round?.progress?.rereview?.running);
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [working, load]);

  const vote = useCallback(async (item: Item, verdict: "approved" | "rejected", note?: string) => {
    pending.current[item.id] = { verdict, note: note ?? null };
    setItems(list => list.map(i => i.id === item.id ? { ...i, verdict, verdict_note: note ?? null } : i));
    try {
      const res = await fetch(`${API}/${item.id}/verdict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verdict, note: note ?? null, by: `${WEB_ACTOR} (review round)` }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (e: unknown) {
      delete pending.current[item.id];
      setItems(list => list.map(i => i.id === item.id ? item : i));
      setError(`Could not save that verdict: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  }, []);

  const rereview = useCallback(async () => {
    try {
      await getJson(`${API}/rounds/${id}/rereview`, { method: "POST" });
      await load();
    } catch (e: unknown) {
      setError(`Could not re-run the reviewer: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  }, [id, load]);

  const ag = agreementOf(items);
  const reviewed = items.filter(i => i.verdict).length;
  const approvedBy = (size: string) => {
    const mine = items.filter(i => i.size_label === size);
    return `${mine.filter(i => i.verdict === "approved").length}/${mine.length}`;
  };
  const p = round?.progress;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        <button onClick={onBack} style={btn("#64748b")}><ArrowLeft size={12} /> All rounds</button>
        {round && <StatusPill round={round} />}
        {round?.note && <span style={{ color: "#94a3b8", fontSize: 12 }}>{round.note}</span>}
        <span style={{ flex: 1 }} />
        <button onClick={() => setBlind(b => !b)} style={chip("#a78bfa", blind)}
          title="When on, the reviewer's verdict stays hidden on a card until you vote on it">
          {blind ? <EyeOff size={11} /> : <Eye size={11} />} {blind ? " Hide reviewer until I vote" : " Showing reviewer"}
        </button>
        <button onClick={() => void rereview()} disabled={Boolean(p?.rereview?.running)} style={btn("#38bdf8")}>
          {p?.rereview?.running ? <Loader2 size={12} className="spin" /> : <RefreshCw size={12} />}
          {p?.rereview?.running ? ` Re-running ${p.rereview.done ?? 0}/${p.rereview.total ?? 0}` : " Re-run reviewer"}
        </button>
      </div>

      {error && <Banner text={error} onClose={() => setError(null)} />}

      {/* ── Tally ───────────────────────────────────────────────────────────── */}
      <div style={{ ...panel, display: "flex", flexWrap: "wrap", gap: "0.5rem 1.25rem", fontSize: 12, color: "#94a3b8", fontVariantNumeric: "tabular-nums" }}>
        {round?.status === "generating" && (
          <span style={{ color: "#f59e0b" }}>
            <Loader2 size={11} className="spin" /> Generating {p?.done ?? 0}/{p?.total ?? round.count}
            {p?.failed ? ` (${p.failed} failed)` : ""}
          </span>
        )}
        <span>Reviewed <b style={num}>{reviewed}/{items.length}</b></span>
        <span>Approved <b style={num}>{items.filter(i => i.verdict === "approved").length}</b></span>
        {(round?.sizes ?? []).map(s => <span key={s}>{s}&Prime; approved <b style={num}>{approvedBy(s)}</b></span>)}
        <span>Reviewer agrees <b style={{ ...num, color: ag.n ? (ag.agreed / ag.n >= 0.8 ? "#10b981" : ag.agreed / ag.n >= 0.6 ? "#f59e0b" : "#ef4444") : "#e2e8f0" }}>{pct(ag)}</b>{ag.n ? ` (${ag.agreed}/${ag.n})` : ""}</span>
        <span title="The reviewer passed an image you rejected">Passed a reject <b style={num}>{ag.falsePass}</b></span>
        <span title="The reviewer failed an image you approved">Failed an approve <b style={num}>{ag.falseFail}</b></span>
      </div>

      {/* ── Cards ───────────────────────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "0.85rem" }}>
        {items.map((item, idx) => {
          const showReviewer = !blind || Boolean(item.verdict);
          const failed = (item.agent_review?.checks ?? []).filter(c => !c.ok);
          return (
            <div key={item.id} style={{
              ...card,
              borderColor: item.verdict === "approved" ? "#10b98160" : item.verdict === "rejected" ? "#ef444460" : "rgba(255,255,255,0.06)",
            }}>
              <button onClick={() => setZoom(item.image_url)} style={{ padding: 0, border: 0, background: "none", cursor: "zoom-in", display: "block", width: "100%" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.image_url} alt={item.prompt ?? ""} style={{ width: "100%", aspectRatio: "1/1", objectFit: "cover", display: "block" }} />
              </button>
              <div style={{ padding: "0.6rem 0.7rem", display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>
                  #{idx + 1}{item.size_label ? ` · ${item.size_label}″` : ""}{colorOf(item.prompt) ? ` · ${colorOf(item.prompt)}` : ""}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                  <button onClick={() => void vote(item, "approved")}
                    style={{ ...voteBtn("#10b981"), ...(item.verdict === "approved" ? pressed("#10b981") : {}) }}>
                    <ThumbsUp size={13} /> Approve
                  </button>
                  <button onClick={() => { setNoteFor(item.id); setNoteText(item.verdict_note ?? ""); }}
                    style={{ ...voteBtn("#ef4444"), ...(item.verdict === "rejected" ? pressed("#ef4444") : {}) }}>
                    <ThumbsDown size={13} /> Reject
                  </button>
                </div>
                {noteFor === item.id && (
                  <form onSubmit={e => { e.preventDefault(); setNoteFor(null); void vote(item, "rejected", noteText.trim() || undefined); }}
                    style={{ display: "flex", gap: "0.35rem" }}>
                    <input id={`reason-${item.id}`} autoFocus value={noteText} onChange={e => setNoteText(e.target.value)}
                      placeholder="Why? e.g. legs short by 20%" style={{ ...input, flex: 1 }} />
                    <button type="submit" style={btn("#ef4444")}>Save</button>
                  </form>
                )}
                {item.verdict === "rejected" && item.verdict_note && noteFor !== item.id && (
                  <div style={{ fontSize: 11, color: "#fca5a5" }}>You: {item.verdict_note}</div>
                )}

                {/* The reviewer, under the picture. Hidden until voted when blind. */}
                <div style={{ borderTop: "1px dashed rgba(255,255,255,0.08)", paddingTop: "0.45rem", fontSize: 11 }}>
                  {!item.agent_verdict ? (
                    <span style={{ color: "#64748b" }}>Reviewer has not looked at this yet.</span>
                  ) : !showReviewer ? (
                    <span style={{ color: "#64748b" }}><EyeOff size={10} /> Reviewer verdict shows after you vote.</span>
                  ) : (
                    <>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                        <span style={{
                          display: "inline-flex", alignItems: "center", gap: 3, fontWeight: 700,
                          color: item.agent_verdict === "pass" ? "#10b981" : "#ef4444",
                        }}>
                          {item.agent_verdict === "pass" ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}
                          Reviewer {item.agent_verdict === "pass" ? "approves" : "rejects"}{item.agent_score != null ? ` · ${item.agent_score}` : ""}
                        </span>
                        {item.verdict && (
                          <span style={{ color: (item.agent_verdict === "pass") === (item.verdict === "approved") ? "#64748b" : "#f59e0b" }}>
                            {(item.agent_verdict === "pass") === (item.verdict === "approved") ? "agrees with you" : "disagrees with you"}
                          </span>
                        )}
                      </div>
                      {item.agent_review?.summary && <p style={{ color: "#94a3b8", margin: "0.3rem 0 0" }}>{item.agent_review.summary}</p>}
                      {item.agent_verdict === "fail" && failed.length > 0 && (
                        <ul style={{ margin: "0.3rem 0 0", paddingLeft: "1rem", color: "#cbd5e1" }}>
                          {failed.map(c => (
                            <li key={c.name}><b>{c.name.replace(/_/g, " ")}</b>{c.note ? `: ${c.note}` : ""}</li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {items.length === 0 && round?.status === "generating" && (
          <div style={{ color: "#64748b", fontSize: 12 }}>The first images take a minute or two.</div>
        )}
      </div>

      {zoom && (
        <div onClick={() => setZoom(null)} style={{
          position: "fixed", inset: 0, background: "rgba(2,6,23,0.88)", zIndex: 50,
          display: "flex", alignItems: "center", justifyContent: "center", cursor: "zoom-out", padding: 16,
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" style={{ maxWidth: "100%", maxHeight: "100%", borderRadius: 8 }} />
        </div>
      )}
    </div>
  );
}

// ── Bits ───────────────────────────────────────────────────────────────────────

function StatusPill({ round }: { round: Round }) {
  const color = round.status === "ready" ? "#10b981" : round.status === "failed" ? "#ef4444" : "#f59e0b";
  const label = round.status === "generating"
    ? `Generating ${round.progress?.done ?? 0}/${round.progress?.total ?? round.count}`
    : round.status === "ready" ? "Ready" : "Failed";
  return (
    <span style={{
      background: `${color}18`, color, border: `1px solid ${color}30`, borderRadius: 5,
      padding: "0.1rem 0.45rem", fontSize: 10, fontWeight: 700, whiteSpace: "nowrap",
    }}>{label}</span>
  );
}

function Banner({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div style={{ ...panel, borderColor: "#ef444440", color: "#fca5a5", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: 12 }}>
      <span style={{ flex: 1 }}>{text}</span>
      <button onClick={onClose} style={{ background: "none", border: 0, color: "#fca5a5", cursor: "pointer" }}><X size={12} /></button>
    </div>
  );
}

const panel: React.CSSProperties = {
  background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
  borderRadius: 10, padding: "0.75rem 0.9rem", marginBottom: "0.75rem",
};
const card: React.CSSProperties = {
  background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)",
  borderRadius: 10, overflow: "hidden", minWidth: 0,
};
const roundRow: React.CSSProperties = {
  ...panel, marginBottom: 0, display: "flex", flexWrap: "wrap", gap: "0.4rem 0.9rem", alignItems: "center",
  cursor: "pointer", fontSize: 12, width: "100%",
};
const lbl: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 11, color: "#94a3b8" };
const input: React.CSSProperties = {
  background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 7,
  color: "#e2e8f0", padding: "0.35rem 0.55rem", fontSize: 12, minWidth: 0,
};
const small: React.CSSProperties = { color: "#64748b", whiteSpace: "nowrap" };
const num: React.CSSProperties = { color: "#e2e8f0", fontWeight: 700 };

const btn = (color: string): React.CSSProperties => ({
  display: "inline-flex", alignItems: "center", gap: "0.35rem",
  background: `${color}15`, color, border: `1px solid ${color}30`,
  borderRadius: 8, padding: "0.35rem 0.75rem", fontSize: 11, fontWeight: 600, cursor: "pointer",
});
const voteBtn = (color: string): React.CSSProperties => ({
  ...btn(color), justifyContent: "center", padding: "0.45rem", fontSize: 12, fontWeight: 700,
});
const pressed = (color: string): React.CSSProperties => ({ background: `${color}35`, borderColor: color });
const chip = (color: string, active: boolean): React.CSSProperties => ({
  display: "inline-flex", alignItems: "center",
  background: active ? `${color}18` : "rgba(255,255,255,0.04)",
  color: active ? color : "#64748b",
  border: active ? `1px solid ${color}30` : "1px solid rgba(255,255,255,0.06)",
  borderRadius: 8, padding: "0.3rem 0.8rem", fontSize: 11, fontWeight: 700, cursor: "pointer",
});
