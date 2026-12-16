"use client";
/**
 * Marketing → Facebook → Ad Studio → one batch.
 *
 * What the examples were read as, the concepts that came out of them, and the
 * images as they arrive. Polls while anything is still working.
 *
 * Every image has been through the reviewer agent, which compares it with our
 * real product photos. Images it flagged are not hidden or deleted, only moved
 * below the rest: the reviewer is a model and can be wrong, and a person seeing
 * the flag and disagreeing is exactly the signal it learns from.
 *
 * The thumbs up and down are the human verdict on the image, recorded on the same
 * generated_assets row Content → Agent Content shows. So the people picking ads
 * here are also the people teaching the reviewer, with no extra step.
 */
import React, { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ChevronDown, ChevronRight, Download, Loader2, RotateCcw,
  ShieldAlert, ShieldCheck, ThumbsDown, ThumbsUp, ImageOff,
} from "lucide-react";
import { Panel, CARD } from "@/components/MarketingShared";
import {
  api, postJson, timeAgo, BatchStatusPill, BTN, INPUT, ASPECT_CSS, ASPECT_LABEL,
  type AdImage, type Batch,
} from "../../shared";

const LIVE_IMAGE: AdImage["status"][] = ["pending", "generating", "reviewing"];

export default function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [images, setImages] = useState<AdImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showFlagged, setShowFlagged] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<{ batch: Batch; images: AdImage[] }>(`/batches/${encodeURIComponent(id)}`);
      setBatch(d.batch);
      setImages(d.images ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const working = !!batch && (batch.status === "analyzing" || batch.status === "generating" || images.some((i) => LIVE_IMAGE.includes(i.status)));
  useEffect(() => {
    if (!working) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [working, load]);

  const replace = (img: AdImage) => setImages((xs) => xs.map((x) => (x.id === img.id ? img : x)));

  const { main, flagged } = useMemo(() => {
    const sorted = [...images].sort((a, b) => a.concept_index - b.concept_index);
    const isFlagged = (i: AdImage) => i.status === "ready" && i.agent_review?.verdict === "fail";
    return { main: sorted.filter((i) => !isFlagged(i)), flagged: sorted.filter(isFlagged) };
  }, [images]);

  if (error && !batch) {
    return (
      <div>
        <BackLink />
        <p style={{ fontSize: 13, color: "#f43f5e" }}>Could not load this batch: {error}</p>
      </div>
    );
  }
  if (!batch) return <div><BackLink /><p style={{ fontSize: 13, color: "#64748b" }}>Loading...</p></div>;

  return (
    <div>
      <BackLink />

      <Panel
        title={`Batch · ${ASPECT_LABEL[batch.aspect] ?? batch.aspect} · ${batch.count} image${batch.count === 1 ? "" : "s"}`}
        right={<BatchStatusPill status={batch.status} />}
      >
        <p style={{ fontSize: 14, color: "#e2e8f0", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
          {batch.guidance?.trim() || <span style={{ color: "#64748b" }}>No guidance given.</span>}
        </p>
        {batch.headline && (
          <p style={{ fontSize: 12, color: "#94a3b8", marginTop: 8 }}>Text on the image: <b style={{ color: "#e2e8f0" }}>{batch.headline}</b></p>
        )}
        <p style={{ fontSize: 11, color: "#64748b", marginTop: 8 }}>
          {batch.created_by ?? "Someone"} · {timeAgo(batch.created_at)}
        </p>

        {batch.examples.length > 0 && (
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.9rem" }}>
            {batch.examples.map((u) => (
              <a key={u} href={u} target="_blank" rel="noreferrer" style={{ width: 64, height: 64, borderRadius: 8, overflow: "hidden", border: "1px solid rgba(255,255,255,0.1)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="Example" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </a>
            ))}
          </div>
        )}

        {batch.status === "failed" && batch.error && (
          <p style={{ fontSize: 12, color: "#f43f5e", marginTop: "0.9rem" }}>{batch.error}</p>
        )}
      </Panel>

      {batch.status === "analyzing" && !batch.analysis && (
        <Panel title="Reading your examples">
          <p style={{ fontSize: 12, color: "#94a3b8", display: "flex", alignItems: "center", gap: 8 }}>
            <Loader2 size={14} className="spin" /> Working out what makes them work, then writing one concept per image.
          </p>
        </Panel>
      )}

      {batch.analysis && (
        <Panel title="What we took from the examples" note={batch.analysis.summary}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "0.6rem" }}>
            {batch.analysis.concepts.map((c, i) => (
              <div key={i} style={{ ...CARD, padding: "0.7rem" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0" }}>{i + 1}. {c.title}</div>
                {c.why && <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4, lineHeight: 1.45 }}>{c.why}</div>}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {images.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "0.85rem", marginBottom: "1.25rem" }}>
          {main.map((img) => <ImageCard key={img.id} img={img} aspect={batch.aspect} onChange={replace} />)}
        </div>
      )}

      {flagged.length > 0 && (
        <div style={{ marginBottom: "1.25rem" }}>
          <button
            type="button"
            onClick={() => setShowFlagged((s) => !s)}
            style={{ ...BTN, background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.25)", color: "#fbbf24", marginBottom: "0.75rem" }}
          >
            {showFlagged ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            Flagged by the reviewer ({flagged.length})
          </button>
          {showFlagged && (
            <>
              <p style={{ fontSize: 11, color: "#64748b", marginBottom: "0.75rem", lineHeight: 1.5 }}>
                The reviewer thinks the product in these does not match the real one. It can be wrong: if one looks right to you, give it a thumbs up and it learns from that.
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "0.85rem" }}>
                {flagged.map((img) => <ImageCard key={img.id} img={img} aspect={batch.aspect} onChange={replace} />)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/marketing/facebook/studio" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#94a3b8", marginBottom: "1rem", textDecoration: "none" }}>
      <ArrowLeft size={13} /> Ad Studio
    </Link>
  );
}

// ── One image ────────────────────────────────────────────────────────────────

function ImageCard({ img, aspect, onChange }: { img: AdImage; aspect: Batch["aspect"]; onChange: (i: AdImage) => void }) {
  const [askReason, setAskReason] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<null | "verdict" | "redo" | "download">(null);
  const [err, setErr] = useState<string | null>(null);
  const [openChecks, setOpenChecks] = useState(false);

  async function setVerdict(verdict: AdImage["verdict"], note?: string) {
    const before = img;
    onChange({ ...img, verdict, verdict_note: note ?? null }); // optimistic
    setBusy("verdict");
    setErr(null);
    try {
      const d = await postJson<{ image: AdImage }>(`/images/${img.id}/verdict`, { verdict, ...(note ? { note } : {}) });
      if (d.image) onChange(d.image);
    } catch (e) {
      onChange(before);
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  }

  async function redo() {
    setBusy("redo");
    setErr(null);
    try {
      const d = await postJson<{ image: AdImage }>(`/images/${img.id}/redo`, {});
      if (d.image) onChange(d.image);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(null);
  }

  async function download() {
    if (!img.url) return;
    setBusy("download");
    try {
      const res = await fetch(img.url);
      const blob = await res.blob();
      const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${slug(img.concept_title || "facebook-ad")}-${aspect.replace(":", "x")}-${img.id.slice(0, 6)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch {
      // Cross-origin without CORS: open it and let the person save it.
      window.open(img.url, "_blank", "noopener");
    }
    setBusy(null);
  }

  const review = img.agent_review;

  return (
    <div style={{
      ...CARD, padding: 0, overflow: "hidden", display: "flex", flexDirection: "column",
      border: img.verdict === "approved" ? "1px solid rgba(34,197,94,0.45)"
        : img.verdict === "rejected" ? "1px solid rgba(244,63,94,0.35)" : CARD.border,
    }}>
      <div style={{ aspectRatio: ASPECT_CSS[aspect] ?? "1 / 1", background: "rgba(0,0,0,0.3)", position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {img.status === "ready" && img.url ? (
          <a href={img.url} target="_blank" rel="noreferrer" style={{ display: "block", width: "100%", height: "100%" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={img.concept_title ?? "Generated ad"} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: img.verdict === "rejected" ? 0.45 : 1 }} />
          </a>
        ) : img.status === "failed" ? (
          <div style={{ textAlign: "center", padding: "1rem" }}>
            <ImageOff size={22} color="#f43f5e" />
            <div style={{ fontSize: 11, color: "#f43f5e", marginTop: 6, lineHeight: 1.4 }}>{img.error || "This one failed."}</div>
          </div>
        ) : (
          <div style={{ textAlign: "center", color: "#64748b" }}>
            <Loader2 size={20} className="spin" />
            <div style={{ fontSize: 11, marginTop: 6 }}>
              {img.status === "reviewing" ? "Checking the product..." : img.status === "generating" ? "Making the image..." : "Queued"}
              {img.attempts > 1 ? ` (try ${img.attempts})` : ""}
            </div>
          </div>
        )}
      </div>

      <div style={{ padding: "0.65rem", display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0", lineHeight: 1.35 }}>
          {img.concept_index + 1}. {img.concept_title || "Concept"}
        </div>

        {review && (
          <div>
            <button
              type="button"
              onClick={() => setOpenChecks((o) => !o)}
              style={{
                display: "flex", alignItems: "flex-start", gap: 6, width: "100%", textAlign: "left",
                background: review.verdict === "pass" ? "rgba(34,197,94,0.07)" : "rgba(245,158,11,0.08)",
                border: `1px solid ${review.verdict === "pass" ? "rgba(34,197,94,0.22)" : "rgba(245,158,11,0.25)"}`,
                borderRadius: 7, padding: "5px 7px", cursor: "pointer",
                color: review.verdict === "pass" ? "#86efac" : "#fbbf24", fontSize: 11, lineHeight: 1.4,
              }}
              title="Show the reviewer's checks"
            >
              {review.verdict === "pass" ? <ShieldCheck size={13} style={{ flexShrink: 0, marginTop: 1 }} /> : <ShieldAlert size={13} style={{ flexShrink: 0, marginTop: 1 }} />}
              <span style={{ flex: 1 }}>{review.verdict === "pass" ? "Product check passed" : `Flagged: ${review.summary || "product may not match"}`}</span>
              {openChecks ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
            {openChecks && (
              <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                {review.verdict === "pass" && review.summary && (
                  <li style={{ fontSize: 10.5, color: "#94a3b8", lineHeight: 1.4 }}>{review.summary}</li>
                )}
                {review.checks.map((c, i) => (
                  <li key={i} style={{ fontSize: 10.5, color: c.ok ? "#94a3b8" : "#fbbf24", lineHeight: 1.4 }}>
                    {c.ok ? "✓" : "✗"} {c.name}{c.note ? `: ${c.note}` : ""}
                  </li>
                ))}
                {review.score != null && <li style={{ fontSize: 10, color: "#64748b" }}>Score {review.score}</li>}
              </ul>
            )}
          </div>
        )}

        {img.status === "ready" && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: "auto" }}>
            <button
              type="button"
              style={{ ...BTN, color: img.verdict === "approved" ? "#22c55e" : BTN.color, borderColor: img.verdict === "approved" ? "rgba(34,197,94,0.4)" : undefined }}
              disabled={busy === "verdict"}
              onClick={() => setVerdict(img.verdict === "approved" ? null : "approved")}
              title="Good ad, product looks right"
              aria-label="Thumbs up"
            >
              <ThumbsUp size={13} />
            </button>
            <button
              type="button"
              style={{ ...BTN, color: img.verdict === "rejected" ? "#f43f5e" : BTN.color, borderColor: img.verdict === "rejected" ? "rgba(244,63,94,0.4)" : undefined }}
              disabled={busy === "verdict"}
              onClick={() => (img.verdict === "rejected" ? setVerdict(null) : setAskReason((a) => !a))}
              title="Not usable"
              aria-label="Thumbs down"
            >
              <ThumbsDown size={13} />
            </button>
            <button type="button" style={BTN} onClick={download} disabled={busy === "download"} title="Download">
              {busy === "download" ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
            </button>
            <button type="button" style={{ ...BTN, marginLeft: "auto" }} onClick={redo} disabled={busy === "redo"} title="Make this concept again">
              {busy === "redo" ? <Loader2 size={13} className="spin" /> : <RotateCcw size={13} />} Redo
            </button>
          </div>
        )}
        {img.status === "failed" && (
          <button type="button" style={{ ...BTN, alignSelf: "flex-start", marginTop: "auto" }} onClick={redo} disabled={busy === "redo"}>
            {busy === "redo" ? <Loader2 size={13} className="spin" /> : <RotateCcw size={13} />} Try again
          </button>
        )}

        {askReason && (
          <form
            onSubmit={(e) => { e.preventDefault(); setAskReason(false); setVerdict("rejected", reason.trim() || undefined); setReason(""); }}
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
          >
            <input
              style={{ ...INPUT, fontSize: 12, padding: "0.45rem 0.6rem" }}
              placeholder="What is wrong? (optional) e.g. legs too short, springs showing"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              autoFocus
              maxLength={300}
            />
            <div style={{ display: "flex", gap: 6 }}>
              <button type="submit" style={{ ...BTN, color: "#f43f5e" }}>Reject</button>
              <button type="button" style={BTN} onClick={() => { setAskReason(false); setReason(""); }}>Cancel</button>
            </div>
          </form>
        )}

        {img.verdict && (
          <div style={{ fontSize: 10.5, color: "#64748b" }}>
            {img.verdict === "approved" ? "Approved" : "Rejected"}{img.verdict_by ? ` by ${img.verdict_by}` : ""}{img.verdict_note ? `: ${img.verdict_note}` : ""}
          </div>
        )}
        {err && <div style={{ fontSize: 11, color: "#f43f5e" }}>{err}</div>}
      </div>
    </div>
  );
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "facebook-ad";
}
