"use client";
/**
 * The product a batch puts in its images.
 *
 * Closed, it is one card: the chosen product, how accurately we can draw it, and
 * its colours. Open, it is a searchable grid with category chips, best matches
 * first. Typing filters at once, Enter takes the first result, Escape closes.
 *
 * The catalog is the store's (about 60 listings, many of them seasonal bundles and
 * bungee packs), and how each one is drawn differs; see leapsandrebounds-ai-api
 * utils/fb-ads/products.ts. The badge says which, in plain words, so nobody is
 * surprised that a yoga mat is not checked like a rebounder.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Package, Search, ShieldCheck, X } from "lucide-react";
import { CARD } from "@/components/MarketingShared";
import { INPUT, BTN, type CatalogProduct } from "../../shared";

const ACCENT = "#e98d20";

const SWATCH: Record<string, string> = {
  green: "#22c55e", red: "#ef4444", orange: "#f97316", gray: "#9ca3af", grey: "#9ca3af", blue: "#3b82f6",
  pink: "#ec4899", purple: "#a855f7", black: "#111827", white: "#f8fafc", beige: "#e7d7b9", yellow: "#facc15",
  silver: "#cbd5e1", navy: "#1e3a8a", teal: "#14b8a6", gold: "#d4a017",
};
const swatch = (v: string) => SWATCH[Object.keys(SWATCH).find((k) => v.toLowerCase().includes(k)) ?? ""] ?? null;

export function MatchBadge({ mode }: { mode: CatalogProduct["mode"] }) {
  const exact = mode === "rebounder";
  return (
    <span
      title={exact
        ? "Drawn from our labelled product photos, and checked by the reviewer."
        : "Made from this product's photos in the store. The reviewer only checks rebounders, so look these over."}
      style={{
        display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap",
        fontSize: 10, fontWeight: 700, borderRadius: 999, padding: "1px 7px",
        color: exact ? "#86efac" : "#94a3b8",
        background: exact ? "rgba(34,197,94,0.1)" : "rgba(148,163,184,0.1)",
        border: `1px solid ${exact ? "rgba(34,197,94,0.25)" : "rgba(148,163,184,0.2)"}`,
      }}
    >
      {exact && <ShieldCheck size={10} />}
      {exact ? "Exact match" : "Store photos"}
    </span>
  );
}

export default function ProductPicker({ products, error, value, color, onChange, onColor }: {
  products: CatalogProduct[] | null;
  error: string | null;
  value: CatalogProduct | null;
  color: string | null;
  onChange: (p: CatalogProduct) => void;
  onColor: (c: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) searchRef.current?.focus(); }, [open]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products ?? []) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    return [["All", products?.length ?? 0] as const, ...[...counts.entries()]];
  }, [products]);

  const shown = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (products ?? [])
      .filter((p) => cat === "All" || p.category === cat)
      .filter((p) => terms.every((t) => `${p.title} ${p.category} ${p.colors.map((c) => c.value).join(" ")}`.toLowerCase().includes(t)))
      // Best matches first, then the ones with curated photos, then A to Z.
      .sort((a, b) => Number(b.mode === "rebounder") - Number(a.mode === "rebounder")
        || Number(b.has_refs) - Number(a.has_refs)
        || a.name.localeCompare(b.name));
  }, [products, q, cat]);

  const pick = (p: CatalogProduct) => { onChange(p); setOpen(false); setQ(""); };

  if (error && !products) {
    return (
      <div style={{ ...CARD, padding: "0.7rem", fontSize: 12, color: "#94a3b8" }}>
        The product list did not load ({error}). The batch will use our standard rebounder.
      </div>
    );
  }

  const thumb = (value && color && value.colors.find((c) => c.value === color)?.image) || value?.thumbnail;

  return (
    <div>
      {/* Closed: the current pick */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        style={{
          ...CARD, width: "100%", padding: "0.6rem", display: "flex", gap: "0.75rem", alignItems: "center",
          cursor: products ? "pointer" : "default", textAlign: "left",
          border: open ? `1px solid ${ACCENT}66` : CARD.border,
        }}
        disabled={!products}
      >
        <div style={{ width: 52, height: 52, borderRadius: 8, overflow: "hidden", flexShrink: 0, background: "rgba(255,255,255,0.92)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {thumb
            /* eslint-disable-next-line @next/next/no-img-element */
            ? <img src={thumb} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
            : <Package size={18} color="#64748b" />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#e2e8f0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {value ? value.name : products ? "Choose a product" : "Loading products..."}
          </div>
          {value && (
            <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11, color: "#64748b" }}>{value.category}</span>
              <MatchBadge mode={value.mode} />
            </div>
          )}
        </div>
        <span style={{ ...BTN, pointerEvents: "none" }}>Change <ChevronDown size={12} style={{ transform: open ? "rotate(180deg)" : undefined }} /></span>
      </button>

      {/* Colours of the current pick */}
      {value && value.colors.length > 1 && !open && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: "#64748b", marginRight: 2 }}>Colour</span>
          <ColorChip label="Any" active={!color} onClick={() => onColor(null)} />
          {value.colors.map((c) => (
            <ColorChip key={c.value} label={c.value} dot={swatch(c.value)} active={color === c.value} onClick={() => onColor(c.value)} />
          ))}
        </div>
      )}

      {/* Open: search and browse */}
      {open && products && (
        <div style={{ ...CARD, marginTop: 8, padding: "0.75rem" }}>
          <div style={{ position: "relative" }}>
            <Search size={14} color="#64748b" style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
            <input
              ref={searchRef}
              style={{ ...INPUT, paddingLeft: 32 }}
              placeholder="Search products, e.g. bundle, bungee, pink, yoga mat"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
                if (e.key === "Enter") { e.preventDefault(); if (shown[0]) pick(shown[0]); }
              }}
              aria-label="Search products"
            />
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "0.6rem 0 0.75rem" }}>
            {categories.map(([c, n]) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                style={{
                  fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "0.25rem 0.7rem", cursor: "pointer",
                  background: cat === c ? `${ACCENT}22` : "rgba(255,255,255,0.04)",
                  color: cat === c ? ACCENT : "#94a3b8",
                  border: `1px solid ${cat === c ? `${ACCENT}55` : "rgba(255,255,255,0.08)"}`,
                }}
              >
                {c} <span style={{ opacity: 0.6 }}>{n}</span>
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <p style={{ fontSize: 12, color: "#64748b", padding: "0.5rem 0" }}>
              Nothing matches. <button type="button" onClick={() => { setQ(""); setCat("All"); }} style={{ background: "none", border: "none", padding: 0, color: ACCENT, fontWeight: 700, cursor: "pointer", fontSize: 12 }}>Show everything</button>
            </p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(150px, 100%), 1fr))", gap: "0.5rem", maxHeight: 420, overflowY: "auto", paddingRight: 2 }}>
              {shown.map((p) => {
                const active = value?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => pick(p)}
                    title={p.title}
                    style={{
                      display: "flex", flexDirection: "column", gap: 6, padding: 6, cursor: "pointer", textAlign: "left",
                      borderRadius: 10, background: active ? `${ACCENT}14` : "rgba(255,255,255,0.03)",
                      border: `1px solid ${active ? `${ACCENT}66` : "rgba(255,255,255,0.07)"}`,
                    }}
                  >
                    <div style={{ position: "relative", aspectRatio: "1 / 1", borderRadius: 7, overflow: "hidden", background: "rgba(255,255,255,0.92)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {p.thumbnail
                        /* eslint-disable-next-line @next/next/no-img-element */
                        ? <img src={p.thumbnail} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                        : <Package size={20} color="#94a3b8" />}
                      {active && (
                        <span style={{ position: "absolute", top: 5, right: 5, width: 20, height: 20, borderRadius: "50%", background: ACCENT, color: "white", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "#e2e8f0", lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: 30 }}>
                      {p.name}
                    </span>
                    <MatchBadge mode={p.mode} />
                  </button>
                );
              })}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10.5, color: "#64748b" }}>
              Exact match: drawn from our product photos and checked. Store photos: built from the listing&apos;s photos.
            </span>
            <button type="button" style={BTN} onClick={() => setOpen(false)}><X size={12} /> Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ColorChip({ label, dot, active, onClick }: { label: string; dot?: string | null; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{
        display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer",
        fontSize: 11, fontWeight: 600, borderRadius: 999, padding: "0.2rem 0.6rem",
        background: active ? `${ACCENT}22` : "rgba(255,255,255,0.04)",
        color: active ? ACCENT : "#cbd5e1",
        border: `1px solid ${active ? `${ACCENT}66` : "rgba(255,255,255,0.08)"}`,
      }}
    >
      {dot && <span style={{ width: 10, height: 10, borderRadius: "50%", background: dot, border: "1px solid rgba(255,255,255,0.3)" }} />}
      {label}
    </button>
  );
}
