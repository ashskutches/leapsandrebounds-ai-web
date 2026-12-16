"use client";
/**
 * Marketing → Facebook → Ad Studio.
 *
 * The agency's loop: research competitors and other brands, collect ads that work,
 * drop them in here with a note on what to take from them, and get a batch of our
 * own image ads back.
 *
 * The examples are never sent to the image model. gravity-claw reads them (layout,
 * light, setting, people, text placement), writes one scene per image in words, and
 * generates each through the product identity pipeline, so the rebounder is drawn
 * from our labelled product photos. Sending a competitor's ad as a reference image
 * is exactly how you get the competitor's trampoline back. Every image is then
 * checked by the reviewer agent; see the batch page.
 */
import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Link2, Loader2, Minus, Plus, Sparkles, Upload, X, Images } from "lucide-react";
import { Panel, CARD } from "@/components/MarketingShared";
import {
  api, postJson, timeAgo, Segmented, BatchStatusPill, BTN, PRIMARY_BTN, INPUT, ASPECT_LABEL,
  type Aspect, type Batch,
} from "../shared";

const MAX_EXAMPLES = 8;
const MAX_COUNT = 12;
const MAX_EDGE = 1600;

interface Example {
  key: string;
  /** Local preview (data URL or the remote URL) shown while uploading. */
  preview: string;
  /** Our stored copy, once uploaded. */
  url: string | null;
  error: string | null;
}

const FORMAT_OPTIONS: { key: Aspect; label: string }[] = (["1:1", "4:5", "9:16"] as Aspect[])
  .map((key) => ({ key, label: ASPECT_LABEL[key] }));

export default function StudioPage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <Studio />
    </Suspense>
  );
}

function Studio() {
  const params = useSearchParams();
  const [examples, setExamples] = useState<Example[]>([]);
  const [guidance, setGuidance] = useState("");
  const [headline, setHeadline] = useState("");
  const [aspect, setAspect] = useState<Aspect>("4:5");
  const [count, setCount] = useState(4);
  const [urlDraft, setUrlDraft] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [batches, setBatches] = useState<Batch[] | null>(null);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const seeded = useRef(false);

  const loadBatches = useCallback(async () => {
    try {
      const d = await api<{ batches: Batch[] }>("/batches?limit=30");
      setBatches(d.batches ?? []);
      setBatchesError(null);
    } catch (e) {
      setBatchesError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => { loadBatches(); }, [loadBatches]);

  // Keep the list fresh while anything in it is still working.
  useEffect(() => {
    if (!batches?.some((b) => b.status === "analyzing" || b.status === "generating")) return;
    const t = setInterval(loadBatches, 6000);
    return () => clearInterval(t);
  }, [batches, loadBatches]);

  const patch = (key: string, p: Partial<Example>) =>
    setExamples((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const addRemote = useCallback(async (raw: string) => {
    const url = raw.trim();
    if (!/^https?:\/\//i.test(url)) { setFormError("That does not look like an image link."); return; }
    const key = `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setExamples((xs) => (xs.length >= MAX_EXAMPLES ? xs : [...xs, { key, preview: url, url: null, error: null }]));
    try {
      const d = await postJson<{ url: string }>("/uploads", { url });
      patch(key, { url: d.url });
    } catch (e) {
      patch(key, { error: e instanceof Error ? e.message : "Upload failed" });
    }
  }, []);

  const addFiles = useCallback(async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) return;
    setFormError(null);
    const room = MAX_EXAMPLES - examples.length;
    if (room <= 0) { setFormError(`Up to ${MAX_EXAMPLES} examples per batch.`); return; }
    for (const file of images.slice(0, room)) {
      const key = `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      let dataUrl: string;
      try {
        dataUrl = await downscale(file);
      } catch {
        setFormError(`Could not read ${file.name}.`);
        continue;
      }
      setExamples((xs) => [...xs, { key, preview: dataUrl, url: null, error: null }]);
      postJson<{ url: string }>("/uploads", { data_url: dataUrl, name: file.name })
        .then((d) => patch(key, { url: d.url }))
        .catch((e) => patch(key, { error: e instanceof Error ? e.message : "Upload failed" }));
    }
    if (images.length > room) setFormError(`Only the first ${room} were added. Up to ${MAX_EXAMPLES} examples per batch.`);
  }, [examples.length]);

  // ?example=<url> from the Dashboard's "Use as example".
  useEffect(() => {
    const ex = params.get("example");
    if (ex && !seeded.current) {
      seeded.current = true;
      addRemote(ex);
    }
  }, [params, addRemote]);

  // Paste an image anywhere on the page (a screenshot from the Ad Library, say).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (files.length) { e.preventDefault(); addFiles(files); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  const uploading = examples.some((x) => !x.url && !x.error);
  const ready = examples.filter((x) => x.url).map((x) => x.url!) as string[];
  const canSubmit = !submitting && !uploading && (guidance.trim().length > 0 || ready.length > 0);

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const d = await postJson<{ batch: Batch }>("/batches", {
        examples: ready,
        guidance: guidance.trim(),
        count,
        aspect,
        headline: headline.trim() || null,
      });
      window.location.href = `/marketing/facebook/studio/${d.batch.id}`;
      return;
    } catch (e) {
      setFormError(e instanceof Error ? e.message : String(e));
    }
    setSubmitting(false);
  }

  return (
    <div>
      <Panel title="New batch" note="Your examples guide the look. They are never copied, and the product is always drawn from our real product photos.">
        {/* Drop zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const files = Array.from(e.dataTransfer.files ?? []);
            if (files.length) { addFiles(files); return; }
            const uri = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
            if (uri) addRemote(uri.split("\n")[0]!);
          }}
          onClick={() => fileInput.current?.click()}
          style={{
            border: `1.5px dashed ${dragging ? "#e98d20" : "rgba(255,255,255,0.12)"}`,
            background: dragging ? "rgba(233,141,32,0.06)" : "rgba(0,0,0,0.15)",
            borderRadius: 12, padding: "1.25rem", cursor: "pointer", textAlign: "center",
            transition: "all 0.15s",
          }}
        >
          <Upload size={20} color="#64748b" style={{ marginBottom: 6 }} />
          <div style={{ fontSize: 13, color: "#cbd5e1", fontWeight: 600 }}>Drop example ads here, click to choose, or paste a screenshot</div>
          <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>Competitor ads, other brands, our own winners. Up to {MAX_EXAMPLES}.</div>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }}
          />
        </div>

        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginTop: "0.6rem", flexWrap: "wrap" }}>
          {showUrl ? (
            <>
              <input
                style={{ ...INPUT, flex: 1, minWidth: 220 }}
                placeholder="https://... image link"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (urlDraft) { addRemote(urlDraft); setUrlDraft(""); } } }}
                autoFocus
              />
              <button style={BTN} type="button" onClick={() => { if (urlDraft) { addRemote(urlDraft); setUrlDraft(""); } }}>Add</button>
              <button style={BTN} type="button" onClick={() => setShowUrl(false)}>Cancel</button>
            </>
          ) : (
            <button style={BTN} type="button" onClick={() => setShowUrl(true)}><Link2 size={12} /> Add image URL</button>
          )}
        </div>

        {examples.length > 0 && (
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.85rem" }}>
            {examples.map((x) => (
              <div key={x.key} style={{ position: "relative", width: 92, height: 92, borderRadius: 8, overflow: "hidden", border: `1px solid ${x.error ? "#f43f5e" : "rgba(255,255,255,0.1)"}` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.url ?? x.preview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: x.url ? 1 : 0.5 }} />
                {!x.url && !x.error && (
                  <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Loader2 size={18} color="#e2e8f0" className="spin" />
                  </div>
                )}
                {x.error && (
                  <div title={x.error} style={{ position: "absolute", left: 0, right: 0, bottom: 0, background: "rgba(244,63,94,0.85)", color: "white", fontSize: 9, fontWeight: 700, padding: "2px 4px" }}>
                    Upload failed
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setExamples((xs) => xs.filter((y) => y.key !== x.key))}
                  aria-label="Remove example"
                  style={{ position: "absolute", top: 4, right: 4, width: 20, height: 20, borderRadius: "50%", border: "none", background: "rgba(0,0,0,0.65)", color: "white", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <label style={{ display: "block", marginTop: "1.1rem" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Guidance</span>
          <textarea
            style={{ ...INPUT, minHeight: 96, marginTop: 6, resize: "vertical" }}
            placeholder="What should we take from the examples? For example: the bright kitchen setting and the before/after split, a woman in her 50s, warm morning light, keep it clean and uncluttered."
            value={guidance}
            onChange={(e) => setGuidance(e.target.value)}
            maxLength={2000}
          />
        </label>

        <label style={{ display: "block", marginTop: "0.9rem" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Text on the image (optional)</span>
          <input
            style={{ ...INPUT, marginTop: 6 }}
            placeholder="Leave blank for no text. Otherwise the exact words, e.g. Low impact. High results."
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            maxLength={120}
          />
        </label>

        <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", marginTop: "1rem", alignItems: "flex-end" }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>Format</div>
            <Segmented<Aspect> options={FORMAT_OPTIONS} value={aspect} onChange={setAspect} />
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>How many</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button type="button" style={BTN} onClick={() => setCount((c) => Math.max(1, c - 1))} aria-label="Fewer"><Minus size={12} /></button>
              <span style={{ minWidth: 28, textAlign: "center", fontSize: 15, fontWeight: 800, color: "#e2e8f0" }}>{count}</span>
              <button type="button" style={BTN} onClick={() => setCount((c) => Math.min(MAX_COUNT, c + 1))} aria-label="More"><Plus size={12} /></button>
            </div>
          </div>
          <div style={{ marginLeft: "auto" }}>
            <button type="button" style={{ ...PRIMARY_BTN, opacity: canSubmit ? 1 : 0.5, cursor: canSubmit ? "pointer" : "default" }} disabled={!canSubmit} onClick={submit}>
              {submitting ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              {submitting ? "Starting..." : `Start batch of ${count}`}
            </button>
          </div>
        </div>

        {uploading && <p style={{ fontSize: 11, color: "#64748b", marginTop: "0.6rem" }}>Waiting for examples to finish uploading...</p>}
        {!guidance.trim() && ready.length === 0 && !uploading && (
          <p style={{ fontSize: 11, color: "#64748b", marginTop: "0.6rem" }}>Add at least one example or some guidance.</p>
        )}
        {formError && <p style={{ fontSize: 12, color: "#f43f5e", marginTop: "0.6rem" }}>{formError}</p>}
      </Panel>

      <Panel title="Recent batches">
        {batchesError && <p style={{ fontSize: 12, color: "#f43f5e" }}>Could not load batches: {batchesError}</p>}
        {!batches && !batchesError && <p style={{ fontSize: 12, color: "#64748b" }}>Loading...</p>}
        {batches && batches.length === 0 && (
          <p style={{ fontSize: 12, color: "#64748b" }}>No batches yet. Start one above.</p>
        )}
        {batches && batches.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {batches.map((b) => <BatchRow key={b.id} b={b} />)}
          </div>
        )}
      </Panel>
    </div>
  );
}

function BatchRow({ b }: { b: Batch }) {
  const counts = [
    `${b.ready_count ?? 0} of ${b.count} ready`,
    b.approved_count ? `${b.approved_count} approved` : null,
    b.flagged_count ? `${b.flagged_count} flagged` : null,
    b.failed_count ? `${b.failed_count} failed` : null,
  ].filter(Boolean).join(" · ");
  return (
    <Link
      href={`/marketing/facebook/studio/${b.id}`}
      style={{ ...CARD, padding: "0.6rem", display: "flex", gap: "0.75rem", alignItems: "center", textDecoration: "none" }}
    >
      <div style={{ width: 56, height: 56, borderRadius: 8, overflow: "hidden", flexShrink: 0, background: "rgba(0,0,0,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {b.cover_url
          /* eslint-disable-next-line @next/next/no-img-element */
          ? <img src={b.cover_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          : <Images size={18} color="#334155" />}
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13, color: "#e2e8f0", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {b.guidance?.trim() || (b.examples.length ? `${b.examples.length} example${b.examples.length === 1 ? "" : "s"}, no guidance` : "Untitled batch")}
        </div>
        <div style={{ fontSize: 11, color: "#64748b", marginTop: 3 }}>
          {counts} · {ASPECT_LABEL[b.aspect] ?? b.aspect} · {b.created_by ?? "Someone"} · {timeAgo(b.created_at)}
        </div>
      </div>
      <BatchStatusPill status={b.status} />
    </Link>
  );
}

/**
 * Read an image file and shrink it to at most MAX_EDGE on its long side, as a JPEG
 * data URL. Screenshots from a retina display are routinely 5 to 10 MB, and the
 * examples are only ever read for their composition.
 */
function downscale(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("not an image"));
      img.onload = () => {
        const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) { reject(new Error("no canvas")); return; }
        ctx.fillStyle = "#ffffff"; // transparent PNGs would otherwise go black as JPEG
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
