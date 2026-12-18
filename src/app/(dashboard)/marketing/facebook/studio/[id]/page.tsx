"use client";
/**
 * Marketing → Facebook → Ad Studio → one batch.
 *
 * Three tabs (?tab= in the URL, so a link can open straight onto one):
 *   Images        the images as they arrive, thumbs up or down, redo. The default.
 *   Deliverables  what to hand over: tick images, download them as one zip.
 *   Brief         the guidance, the examples, and the concepts read from them.
 * Polls while anything is still working.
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
import React, { Suspense, use, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive, ArchiveRestore, Check, CheckSquare, ChevronDown, ChevronRight, ClipboardCopy, Download, FileText,
  Clock, Images, Loader2, Package, Sparkles, Pencil, RotateCcw, ShieldAlert, ShieldCheck, Square, ThumbsDown, ThumbsUp, ImageOff, Trash2, X,
} from "lucide-react";
import { Panel, CARD } from "@/components/MarketingShared";
import { useRole } from "@/app/lib/useRole";
import {
  api, postJson, patchJson, downloadImage, downloadZip, batchTitle, productLabel, isRunning,
  useTiming, estimateSeconds, remainingSeconds, fmtDuration, timeAgo, BackLink, BatchStatusPill,
  Segmented, BTN, PRIMARY_BTN, INPUT, ASPECT_CSS, ASPECT_LABEL, FB_BLUE,
  PreviewImg, type AdImage, type Batch, type Baseline,
} from "../../shared";

const LIVE_IMAGE: AdImage["status"][] = ["pending", "generating", "reviewing"];

type Tab = "images" | "deliverables" | "brief";

export default function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <BatchView id={id} />
    </Suspense>
  );
}

function BatchView({ id }: { id: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const tab: Tab = (["images", "deliverables", "brief"] as Tab[]).find((t) => t === search.get("tab")) ?? "images";
  const setTab = (t: Tab) => router.replace(`/marketing/facebook/studio/${id}${t === "images" ? "" : `?tab=${t}`}`, { scroll: false });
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

  const working = !!batch && (isRunning(batch) || images.some((i) => LIVE_IMAGE.includes(i.status)));
  // ChatGPT's comparison image can still be drawing after the batch is done.
  const baselineDrawing = batch?.baseline?.status === "generating"
    && Date.now() - new Date(batch.baseline.started_at).getTime() < 10 * 60_000;
  const polling = working || baselineDrawing;
  useEffect(() => {
    if (!polling) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [polling, load]);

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

  const ready = images.filter((i) => i.status === "ready" && i.url);
  // When the reviewer flagged everything, the flagged images are all there is to look at.
  const flaggedOpen = showFlagged || main.length === 0;
  const approvedCount = images.filter((i) => i.verdict === "approved").length;

  return (
    <div>
      <BackLink />

      <BatchHeader batch={batch} images={images} working={working} approvedCount={approvedCount} onChange={(b) => setBatch((x) => (x ? { ...x, ...b } : x))} />

      <div role="tablist" style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        <TabButton active={tab === "images"} onClick={() => setTab("images")} icon={Images} label="Images" count={`${ready.length}/${batch.count}`} />
        <TabButton active={tab === "deliverables"} onClick={() => setTab("deliverables")} icon={Package} label="Deliverables" count={approvedCount ? String(approvedCount) : undefined} />
        <TabButton active={tab === "brief"} onClick={() => setTab("brief")} icon={FileText} label="Brief" />
      </div>

      {tab === "images" && (
        <>
          {batch.status === "analyzing" && !batch.analysis && (
            <Panel title="Reading your examples">
              <p style={{ fontSize: 12, color: "#94a3b8", display: "flex", alignItems: "center", gap: 8 }}>
                <Loader2 size={14} className="spin" /> Working out what makes them work, then writing one concept per image.
              </p>
            </Panel>
          )}

          {images.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(230px, 100%), 1fr))", gap: "0.85rem", marginBottom: "1.25rem" }}>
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
                {flaggedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                Flagged by the reviewer ({flagged.length})
              </button>
              {flaggedOpen && (
                <>
                  <p style={{ fontSize: 11, color: "#64748b", marginBottom: "0.75rem", lineHeight: 1.5 }}>
                    The reviewer thinks the product in these does not match the real one. It can be wrong: if one looks right to you, give it a thumbs up and it learns from that.
                  </p>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(230px, 100%), 1fr))", gap: "0.85rem" }}>
                    {flagged.map((img) => <ImageCard key={img.id} img={img} aspect={batch.aspect} onChange={replace} />)}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}

      {tab === "images" && batch.analysis && <BaselineCard batch={batch} onStart={load} />}

      {tab === "deliverables" && <Deliverables batch={batch} images={images} onReview={() => setTab("images")} />}

      {tab === "brief" && <Brief batch={batch} />}
    </div>
  );
}

function TabButton({ active, onClick, icon: Icon, label, count }: {
  active: boolean; onClick: () => void; icon: React.ComponentType<{ size?: number }>; label: string; count?: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        background: active ? `${FB_BLUE}22` : "rgba(255,255,255,0.03)",
        color: active ? "#93c5fd" : "#94a3b8",
        border: `1px solid ${active ? `${FB_BLUE}55` : "rgba(255,255,255,0.07)"}`,
        borderRadius: 9, padding: "0.45rem 0.85rem", cursor: "pointer",
        fontSize: 12, fontWeight: 700,
      }}
    >
      <Icon size={13} /> {label}
      {count && (
        <span style={{ fontSize: 10, fontWeight: 800, background: "rgba(255,255,255,0.08)", borderRadius: 999, padding: "1px 7px", color: active ? "#bfdbfe" : "#64748b" }}>{count}</span>
      )}
    </button>
  );
}

// ── Header: title, rename, archive, delete ───────────────────────────────────

function BatchHeader({ batch, images, working, approvedCount, onChange }: {
  batch: Batch; images: AdImage[]; working: boolean; approvedCount: number; onChange: (b: Partial<Batch>) => void;
}) {
  const router = useRouter();
  const timing = useTiming();
  const elapsed = (Date.now() - new Date(batch.created_at).getTime()) / 1000;
  const left = remainingSeconds(batch, timing, images);
  // Well past the whole-batch estimate: say so rather than count down to nothing.
  const slow = elapsed > estimateSeconds(timing, batch.count, batch.product?.mode ?? "rebounder") * 1.5 && left <= 20;
  const { role } = useRole();
  const canDelete = role === "admin" || role === "teammate";
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(batch.name ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "archive" | "delete" | "zip" | "more">(null);
  // "Generate more": new concepts for this batch, told what it already has.
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreCount, setMoreCount] = useState(4);
  const [moreNote, setMoreNote] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function run(kind: NonNullable<typeof busy>, fn: () => Promise<void>) {
    setBusy(kind);
    setErr(null);
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(null);
  }

  const save = () => run("save", async () => {
    const d = await patchJson<{ batch: Batch }>(`/batches/${batch.id}`, { name: draft.trim() || null });
    onChange({ name: d.batch.name });
    setRenaming(false);
  });
  const toggleArchive = () => run("archive", async () => {
    const d = await patchJson<{ batch: Batch }>(`/batches/${batch.id}`, { archived: !batch.archived_at });
    onChange({ archived_at: d.batch.archived_at });
  });
  const more = () => run("more", async () => {
    await postJson(`/batches/${batch.id}/more`, { count: moreCount, guidance_extra: moreNote.trim() || undefined });
    // Back to generating: the page's polling picks it up and the new cards appear as they render.
    onChange({ status: "generating", error: null });
    setMoreOpen(false);
    setMoreNote("");
  });
  const del = () => run("delete", async () => {
    await api(`/batches/${batch.id}`, { method: "DELETE" });
    router.push("/marketing/facebook/studio");
  });

  return (
    <div style={{ ...CARD, marginBottom: "1rem" }}>
      <div style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          {renaming ? (
            <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <input
                style={{ ...INPUT, fontSize: 15, fontWeight: 700, flex: "1 1 200px", minWidth: 0 }}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") { setRenaming(false); setDraft(batch.name ?? ""); } }}
                placeholder={batchTitle({ ...batch, name: null })}
                maxLength={120}
                autoFocus
              />
              <button type="submit" style={BTN} disabled={busy === "save"} aria-label="Save name">{busy === "save" ? <Loader2 size={13} className="spin" /> : <Check size={13} />}</button>
              <button type="button" style={BTN} onClick={() => { setRenaming(false); setDraft(batch.name ?? ""); }} aria-label="Cancel rename"><X size={13} /></button>
            </form>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <h2 style={{ fontSize: 17, fontWeight: 800, color: "#f1f5f9", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{batchTitle(batch)}</h2>
              <button type="button" onClick={() => { setDraft(batch.name ?? ""); setRenaming(true); }} title="Rename" aria-label="Rename"
                style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", padding: 2, display: "flex", flexShrink: 0 }}>
                <Pencil size={13} />
              </button>
            </div>
          )}
          <p style={{ fontSize: 11, color: "#64748b", marginTop: 6 }}>
            {productLabel(batch)} · {ASPECT_LABEL[batch.aspect] ?? batch.aspect} · {batch.count} image{batch.count === 1 ? "" : "s"} · {batch.created_by ?? "Someone"} · {timeAgo(batch.created_at)}
            {batch.archived_at ? " · Archived" : ""}
          </p>
          {working && (
            <p style={{ fontSize: 12, color: "#38bdf8", marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
              <Clock size={12} />
              {slow ? "Taking longer than usual. Images appear below as they finish." : `${fmtDuration(left)} left. Images appear below as they finish; you can leave this page.`}
            </p>
          )}
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <BatchStatusPill status={batch.status} />
          <button type="button" style={PRIMARY_BTN} disabled={working || busy === "more"} onClick={() => setMoreOpen((o) => !o)}
            title={working ? "Wait until this batch finishes" : "Make more images from the same brief"}>
            <Sparkles size={13} /> Generate more
          </button>
          {approvedCount > 0 && (
            <button type="button" style={BTN} disabled={busy === "zip"} onClick={() => run("zip", () => downloadZip(batch.id))} title="Download every approved image as a zip">
              {busy === "zip" ? <Loader2 size={13} className="spin" /> : <Download size={13} />} {approvedCount} approved
            </button>
          )}
          <button type="button" style={BTN} disabled={busy === "archive"} onClick={toggleArchive} title={batch.archived_at ? "Back into the library" : "Hide from the library without deleting"}>
            {busy === "archive" ? <Loader2 size={13} className="spin" /> : batch.archived_at ? <ArchiveRestore size={13} /> : <Archive size={13} />}
            {batch.archived_at ? "Restore" : "Archive"}
          </button>
          {canDelete && !confirmDelete && (
            <button type="button" style={{ ...BTN, color: "#f87171" }} disabled={isRunning(batch)} onClick={() => setConfirmDelete(true)}
              title={isRunning(batch) ? "Wait until the batch finishes" : "Delete this batch"} aria-label="Delete batch">
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
      {moreOpen && !working && (
        <form onSubmit={(e) => { e.preventDefault(); more(); }}
          style={{ marginTop: 10, padding: "0.6rem 0.75rem", borderRadius: 8, background: "rgba(24,119,242,0.08)", border: "1px solid rgba(24,119,242,0.25)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: "#cbd5e1" }}>How many?</span>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button type="button" style={BTN} onClick={() => setMoreCount((n) => Math.max(1, n - 1))} aria-label="Fewer">-</button>
            <span style={{ minWidth: 22, textAlign: "center", fontWeight: 700, color: "#f1f5f9", fontVariantNumeric: "tabular-nums" }}>{moreCount}</span>
            <button type="button" style={BTN} onClick={() => setMoreCount((n) => Math.min(12, n + 1))} aria-label="More">+</button>
          </div>
          <input
            id="more-note"
            style={{ ...INPUT, flex: "1 1 220px", minWidth: 0 }}
            value={moreNote}
            onChange={(e) => setMoreNote(e.target.value)}
            placeholder="Anything to change? (optional, e.g. more outdoor scenes)"
            maxLength={500}
          />
          <button type="submit" style={PRIMARY_BTN} disabled={busy === "more"}>
            {busy === "more" ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />} Make {moreCount}
          </button>
          <button type="button" style={BTN} onClick={() => setMoreOpen(false)} aria-label="Cancel"><X size={13} /></button>
          <span style={{ fontSize: 11, color: "#64748b", flexBasis: "100%" }}>New ideas from the same brief, different from the images already here. Your current images stay.</span>
        </form>
      )}
      {confirmDelete && (
        <div style={{ marginTop: 10, padding: "0.6rem 0.75rem", borderRadius: 8, background: "rgba(244,63,94,0.08)", border: "1px solid rgba(244,63,94,0.25)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: "#fecdd3", flex: "1 1 200px" }}>Delete this batch and its images from the library? This cannot be undone. Archive keeps it out of the way instead.</span>
          <button type="button" style={{ ...BTN, color: "#f43f5e", borderColor: "rgba(244,63,94,0.4)" }} disabled={busy === "delete"} onClick={del}>
            {busy === "delete" ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />} Delete
          </button>
          <button type="button" style={BTN} onClick={() => setConfirmDelete(false)}>Keep</button>
        </div>
      )}
      {batch.error && !working && <p style={{ fontSize: 12, color: "#f43f5e", marginTop: "0.75rem" }}>{batch.error}</p>}
      {err && <p style={{ fontSize: 12, color: "#f43f5e", marginTop: "0.6rem" }}>{err}</p>}
    </div>
  );
}

// ── ChatGPT's attempt, for comparison ───────────────────────────────────────

/**
 * One image from GPT Image 2 (ChatGPT's image model) given the plain brief and
 * the example ads, the way the agency used to work. Not a deliverable and takes
 * no thumbs: it is a yardstick, and a verdict on it would teach the reviewer
 * about an image that never went through our pipeline. See leapsandrebounds-ai-api
 * utils/fb-ads/baseline.ts.
 */
function BaselineCard({ batch, onStart }: { batch: Batch; onStart: () => void }) {
  const b: Baseline | null | undefined = batch.baseline;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  // A restart mid-generation leaves it "generating" forever; past ten minutes it is gone.
  const stuck = b?.status === "generating" && Date.now() - new Date(b.started_at).getTime() > 10 * 60_000;
  const failed = b?.status === "failed" || stuck;

  async function start() {
    setBusy(true);
    setErr(null);
    try { await postJson(`/batches/${batch.id}/baseline`, {}); onStart(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }

  // Made automatically for every batch: opening one without a comparison starts
  // it. A failure is retried by the server; only one that has run out of tries
  // offers a button.
  const outOfTries = failed && (b?.attempts ?? 1) >= 3;
  if (!b) {
    return (
      <div style={{ ...CARD, marginBottom: "1.25rem", padding: "0.7rem 0.85rem", fontSize: 12, color: "#94a3b8", display: "flex", gap: 8, alignItems: "center" }}>
        <Loader2 size={13} className="spin" /> ChatGPT is drawing its version of this brief, for comparison.
      </div>
    );
  }
  if (failed && !outOfTries) {
    return (
      <div style={{ ...CARD, marginBottom: "1.25rem", padding: "0.7rem 0.85rem", fontSize: 12, color: "#94a3b8" }}>
        ChatGPT&apos;s comparison failed{b?.error ? ` (${b.error})` : ""}. It will try again in a few minutes.
      </div>
    );
  }
  if (failed) {
    return (
      <div style={{ ...CARD, marginBottom: "1.25rem", padding: "0.7rem 0.85rem", display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 12, color: "#94a3b8", flex: "1 1 260px" }}>
          <b style={{ color: "#cbd5e1" }}>Compare with ChatGPT.</b>{" "}
          ChatGPT&apos;s comparison failed three times{b?.error ? `: ${b.error}` : "."}
        </span>
        <button type="button" style={BTN} disabled={busy} onClick={start}>
          {busy ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />} Try again
        </button>
        {err && <span style={{ fontSize: 11, color: "#f43f5e", flexBasis: "100%" }}>{err}</span>}
      </div>
    );
  }

  return (
    <Panel
      title="Compare: ChatGPT on its own"
      note="The same brief and example ads given straight to ChatGPT's image model, with none of our product photos. A yardstick for ours, not something to use."
    >
      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ width: 220, maxWidth: "100%", aspectRatio: ASPECT_CSS[batch.aspect] ?? "1 / 1", borderRadius: 10, overflow: "hidden", background: "rgba(0,0,0,0.3)", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", flexShrink: 0 }}>
          {b?.status === "ready" && b.url ? (
            <a href={b.url} target="_blank" rel="noreferrer" style={{ display: "block", width: "100%", height: "100%" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <PreviewImg src={b.url} alt="ChatGPT's version" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </a>
          ) : b?.status === "generating" && !stuck ? (
            <div style={{ textAlign: "center", color: "#64748b" }}>
              <Loader2 size={18} className="spin" />
              <div style={{ fontSize: 11, marginTop: 6 }}>ChatGPT is drawing...</div>
            </div>
          ) : (
            <div style={{ textAlign: "center", color: failed ? "#f43f5e" : "#64748b", padding: "0.75rem" }}>
              <ImageOff size={20} />
              <div style={{ fontSize: 11, marginTop: 6, lineHeight: 1.4 }}>{failed ? (stuck ? "This one stopped part-way." : b?.error || "ChatGPT's attempt failed.") : "No comparison for this batch yet."}</div>
            </div>
          )}
          <span style={{ position: "absolute", top: 6, left: 6, fontSize: 9.5, fontWeight: 800, letterSpacing: "0.05em", textTransform: "uppercase", background: "rgba(0,0,0,0.7)", color: "#e2e8f0", borderRadius: 6, padding: "2px 6px" }}>ChatGPT</span>
        </div>
        <div style={{ flex: "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          <p style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.55, margin: 0 }}>
            Look at the product: the legs, the frame, the mat and the logo. That is the part a general tool gets wrong, and the reason ours are drawn from real product photos.
          </p>
          {b?.prompt && (
            <div>
              <button type="button" onClick={() => setShowPrompt((x) => !x)} style={{ background: "none", border: "none", padding: 0, color: "#64748b", fontSize: 11, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                {showPrompt ? <ChevronDown size={11} /> : <ChevronRight size={11} />} What ChatGPT was asked
              </button>
              {showPrompt && <p style={{ fontSize: 11, color: "#94a3b8", lineHeight: 1.5, marginTop: 6 }}>{b.prompt}{batch.examples.length ? ` (with ${batch.examples.length} example ad${batch.examples.length === 1 ? "" : "s"} attached)` : ""}</p>}
            </div>
          )}
          {err && <p style={{ fontSize: 11, color: "#f43f5e", margin: 0 }}>{err}</p>}
        </div>
      </div>
    </Panel>
  );
}

// ── Deliverables ─────────────────────────────────────────────────────────────

type DeliverableSet = "approved" | "passed" | "all";

/**
 * What gets handed over. Approved images by default; "Passed check" for a batch
 * nobody has picked through yet. Ticked images download as one zip with each file
 * named for its concept and format.
 */
function Deliverables({ batch, images, onReview }: { batch: Batch; images: AdImage[]; onReview: () => void }) {
  const ready = useMemo(
    () => images.filter((i) => i.status === "ready" && i.url).sort((a, b) => a.concept_index - b.concept_index),
    [images],
  );
  const sets: Record<DeliverableSet, AdImage[]> = useMemo(() => ({
    approved: ready.filter((i) => i.verdict === "approved"),
    passed: ready.filter((i) => i.verdict !== "rejected" && i.agent_review?.verdict !== "fail"),
    all: ready,
  }), [ready]);
  const [which, setWhich] = useState<DeliverableSet>(() => (sets.approved.length ? "approved" : "passed"));
  const list = sets[which];
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Unticked, not ticked: everything starts ticked, images still arriving join
  // ticked, and switching the filter starts over.
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const selected = useMemo(() => new Set(list.filter((i) => !unticked.has(i.id)).map((i) => i.id)), [list, unticked]);
  const picked = list.filter((i) => selected.has(i.id));
  const toggle = (id: string) => setUnticked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOn = picked.length === list.length && list.length > 0;
  const choose = (w: DeliverableSet) => { setWhich(w); setUnticked(new Set()); };

  async function zip() {
    if (!picked.length) return;
    setBusy(true);
    setErr(null);
    try { await downloadZip(batch.id, picked.map((i) => i.id)); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }

  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(null), 1500); }
    catch { /* clipboard blocked: nothing useful to say */ }
  }

  return (
    <>
      <Panel
        title="Deliverables"
        note="Tick what you want and download it as one zip. Files are named by concept number, title and format, ready to upload to Ads Manager."
      >
        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.9rem" }}>
          <Segmented<DeliverableSet>
            options={[
              { key: "approved", label: `Approved (${sets.approved.length})` },
              { key: "passed", label: `Passed check (${sets.passed.length})` },
              { key: "all", label: `All ready (${sets.all.length})` },
            ]}
            value={which}
            onChange={choose}
          />
          <div style={{ display: "flex", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
            {list.length > 0 && (
              <button type="button" style={BTN} onClick={() => setUnticked(allOn ? new Set(list.map((i) => i.id)) : new Set())}>
                {allOn ? <Square size={13} /> : <CheckSquare size={13} />} {allOn ? "Select none" : "Select all"}
              </button>
            )}
            <button type="button" style={{ ...PRIMARY_BTN, opacity: picked.length ? 1 : 0.5, cursor: picked.length ? "pointer" : "default" }} disabled={!picked.length || busy} onClick={zip}>
              {busy ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
              {busy ? "Zipping..." : `Download ${picked.length} (.zip)`}
            </button>
          </div>
        </div>

        {err && <p style={{ fontSize: 12, color: "#f43f5e", marginBottom: "0.75rem" }}>{err}</p>}

        {list.length === 0 ? (
          <p style={{ fontSize: 12, color: "#64748b", lineHeight: 1.6 }}>
            {which === "approved"
              ? <>Nothing approved yet. Give the good ones a thumbs up on the <button type="button" onClick={onReview} style={{ background: "none", border: "none", padding: 0, color: "#e98d20", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>Images</button> tab, or switch to Passed check.</>
              : isRunning(batch) ? "Images are still being made. They show up here as they finish." : "No ready images in this batch."}
          </p>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(170px, 100%), 1fr))", gap: "0.7rem" }}>
            {list.map((img) => {
              const on = selected.has(img.id);
              return (
                <div key={img.id} style={{ ...CARD, padding: 0, overflow: "hidden", border: on ? `1px solid ${FB_BLUE}88` : CARD.border }}>
                  <button type="button" onClick={() => toggle(img.id)} aria-pressed={on} aria-label={`${on ? "Untick" : "Tick"} ${img.concept_title ?? "image"}`}
                    style={{ display: "block", width: "100%", padding: 0, border: "none", background: "rgba(0,0,0,0.3)", cursor: "pointer", position: "relative", aspectRatio: ASPECT_CSS[batch.aspect] ?? "1 / 1" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <PreviewImg src={img.url} width={360} alt={img.concept_title ?? "Generated ad"} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: on ? 1 : 0.55, display: "block" }} />
                    <span style={{
                      position: "absolute", top: 6, left: 6, width: 22, height: 22, borderRadius: 6,
                      background: on ? FB_BLUE : "rgba(0,0,0,0.55)", border: on ? "none" : "1px solid rgba(255,255,255,0.4)",
                      display: "flex", alignItems: "center", justifyContent: "center", color: "white",
                    }}>
                      {on && <Check size={14} />}
                    </span>
                  </button>
                  <div style={{ padding: "0.5rem 0.55rem", display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#e2e8f0", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={img.concept_title ?? undefined}>
                      {img.concept_index + 1}. {img.concept_title || "Concept"}
                    </span>
                    <button type="button" style={{ ...BTN, padding: "0.3rem 0.4rem" }} onClick={() => copy(img.url!, img.id)} title="Copy image link" aria-label="Copy image link">
                      {copied === img.id ? <Check size={12} /> : <ClipboardCopy size={12} />}
                    </button>
                    <button type="button" style={{ ...BTN, padding: "0.3rem 0.4rem" }} onClick={() => downloadImage(img, batch.aspect)} title="Download this one" aria-label="Download this image">
                      <Download size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {batch.headline && (
        <Panel title="Text on the images">
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 14, color: "#e2e8f0", fontWeight: 600, flex: "1 1 200px" }}>{batch.headline}</span>
            <button type="button" style={BTN} onClick={() => copy(batch.headline!, "headline")}>
              {copied === "headline" ? <Check size={12} /> : <ClipboardCopy size={12} />} Copy
            </button>
          </div>
        </Panel>
      )}
    </>
  );
}

// ── Brief ────────────────────────────────────────────────────────────────────

function Brief({ batch }: { batch: Batch }) {
  const p = batch.product;
  return (
    <>
      <Panel title="Product">
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          {p?.thumbnail && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={p.thumbnail} alt="" style={{ width: 52, height: 52, borderRadius: 8, objectFit: "contain", background: "rgba(255,255,255,0.92)", flexShrink: 0 }} />
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#e2e8f0" }}>{productLabel(batch)}</div>
            <div style={{ fontSize: 11, color: "#64748b", marginTop: 3, lineHeight: 1.45 }}>
              {!p || p.mode === "rebounder"
                ? "Drawn from our labelled product photos and checked by the reviewer."
                : "Made from this product's photos in the store. The reviewer only checks rebounders, so look these over."}
            </div>
          </div>
        </div>
      </Panel>

      <Panel title="Guidance">
        <p style={{ fontSize: 14, color: "#e2e8f0", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
          {batch.guidance?.trim() || <span style={{ color: "#64748b" }}>No guidance given.</span>}
        </p>
        {batch.headline && (
          <p style={{ fontSize: 12, color: "#94a3b8", marginTop: 8 }}>Text on the image: <b style={{ color: "#e2e8f0" }}>{batch.headline}</b></p>
        )}
      </Panel>

      <Panel title={`Examples (${batch.examples.length})`} note={batch.examples.length ? "Read for layout, light and setting only. Never sent to the image model." : undefined}>
        {batch.examples.length === 0 ? (
          <p style={{ fontSize: 12, color: "#64748b" }}>No examples on this batch.</p>
        ) : (
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {batch.examples.map((u) => (
              <a key={u} href={u} target="_blank" rel="noreferrer" style={{ width: 96, height: 96, borderRadius: 8, overflow: "hidden", border: "1px solid rgba(255,255,255,0.1)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <PreviewImg src={u} width={200} alt="Example" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </a>
            ))}
          </div>
        )}
      </Panel>

      {batch.analysis ? (
        <Panel title="What we took from the examples" note={batch.analysis.summary}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))", gap: "0.6rem" }}>
            {batch.analysis.concepts.map((c, i) => (
              <div key={i} style={{ ...CARD, padding: "0.7rem" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0" }}>{i + 1}. {c.title}</div>
                {c.why && <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4, lineHeight: 1.45 }}>{c.why}</div>}
                {c.scene && <div style={{ fontSize: 11, color: "#64748b", marginTop: 6, lineHeight: 1.45 }}>{c.scene}</div>}
              </div>
            ))}
          </div>
        </Panel>
      ) : batch.status === "analyzing" ? (
        <Panel title="Concepts">
          <p style={{ fontSize: 12, color: "#94a3b8", display: "flex", alignItems: "center", gap: 8 }}>
            <Loader2 size={14} className="spin" /> Reading the examples and writing one concept per image.
          </p>
        </Panel>
      ) : null}
    </>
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
    setBusy("download");
    await downloadImage(img, aspect);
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
            <PreviewImg src={img.url} alt={img.concept_title ?? "Generated ad"} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: img.verdict === "rejected" ? 0.45 : 1 }} />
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
