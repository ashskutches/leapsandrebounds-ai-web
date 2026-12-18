"use client";
/**
 * Marketing → Facebook → Ad Studio → New batch.
 *
 * The agency's loop: research competitors and other brands, collect ads that work,
 * drop them in here with a note on what to take from them, and get a batch of our
 * own image ads back.
 *
 * The examples are never sent to the image model. leapsandrebounds-ai-api reads them (layout,
 * light, setting, people, text placement), writes one scene per image in words, and
 * generates each through the product identity pipeline, so the rebounder is drawn
 * from our labelled product photos. Sending a competitor's ad as a reference image
 * is exactly how you get the competitor's trampoline back. Every image is then
 * checked by the reviewer agent; see the batch page.
 */
import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link2, Loader2, Minus, Plus, Sparkles, Upload, X } from "lucide-react";
import { Panel } from "@/components/MarketingShared";
import {
  api, postJson, useTiming, estimateSeconds, fmtDuration, Segmented, BackLink, BTN, PRIMARY_BTN, INPUT, ASPECT_LABEL,
  type Aspect, type Batch, type CatalogProduct,
} from "../../shared";
import ProductPicker from "./ProductPicker";

/** Last product picked here, per browser, so a run of batches does not start over. */
const LAST_PRODUCT_KEY = "fb-ads:last-product";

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

export default function NewBatchPage() {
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
  const [name, setName] = useState("");
  const [products, setProducts] = useState<CatalogProduct[] | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const timing = useTiming();
  const [guidance, setGuidance] = useState("");
  const [headline, setHeadline] = useState("");
  const [aspect, setAspect] = useState<Aspect>("4:5");
  const [count, setCount] = useState(4);
  const [urlDraft, setUrlDraft] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const seeded = useRef(false);

  useEffect(() => {
    api<{ products: CatalogProduct[] }>("/products")
      .then((d) => {
        const list = d.products ?? [];
        setProducts(list);
        let last: string | null = null;
        try { last = localStorage.getItem(LAST_PRODUCT_KEY); } catch { /* storage blocked */ }
        setProduct(list.find((p) => p.id === last) ?? list.find((p) => p.default) ?? list[0] ?? null);
      })
      .catch((e) => setProductsError(e instanceof Error ? e.message : String(e)));
  }, []);

  const chooseProduct = (p: CatalogProduct) => {
    setProduct(p);
    setColor(null);
    try { localStorage.setItem(LAST_PRODUCT_KEY, p.id); } catch { /* storage blocked */ }
  };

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
        name: name.trim() || null,
        product_id: product?.id ?? null,
        color,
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
      <BackLink />
      <Panel title="New batch" note="Pick the product, then drop in ads you like. Your examples guide the look and are never copied.">
        <div style={{ marginBottom: "1.1rem" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>Product</div>
          <ProductPicker products={products} error={productsError} value={product} color={color} onChange={chooseProduct} onColor={setColor} />
        </div>

        <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>Examples</div>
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
          <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Name (optional)</span>
          <input
            style={{ ...INPUT, marginTop: 6 }}
            placeholder="So you can find it later, e.g. Kitchen moms, January promo"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
          />
        </label>

        <label style={{ display: "block", marginTop: "0.9rem" }}>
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
          <div style={{ marginLeft: "auto", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
            <button type="button" style={{ ...PRIMARY_BTN, opacity: canSubmit ? 1 : 0.5, cursor: canSubmit ? "pointer" : "default" }} disabled={!canSubmit} onClick={submit}>
              {submitting ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              {submitting ? "Starting..." : `Start batch of ${count}`}
            </button>
            <span style={{ fontSize: 11, color: "#64748b" }} title={`${timing.concurrency} images are made at a time, and each is checked before it is shown.`}>
              Takes {fmtDuration(estimateSeconds(timing, count, product?.mode ?? "rebounder"))}
            </span>
          </div>
        </div>

        {uploading && <p style={{ fontSize: 11, color: "#64748b", marginTop: "0.6rem" }}>Waiting for examples to finish uploading...</p>}
        {!guidance.trim() && ready.length === 0 && !uploading && (
          <p style={{ fontSize: 11, color: "#64748b", marginTop: "0.6rem" }}>Add at least one example or some guidance.</p>
        )}
        {formError && <p style={{ fontSize: 12, color: "#f43f5e", marginTop: "0.6rem" }}>{formError}</p>}
      </Panel>

    </div>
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
