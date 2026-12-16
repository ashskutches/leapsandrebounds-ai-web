"use client";
/**
 * Marketing → Facebook → Ad Studio: the library of every batch.
 *
 * Search, filter and sort happen in the browser over the whole list (gravity-claw
 * returns up to 500 at once), so typing filters instantly. The filters live in the
 * URL, so the back button from a batch lands on the same view.
 *
 * Each row can be renamed, archived or deleted. Archive is the everyday tidy-up and
 * open to everyone, the agency included; delete is for the L&R team only, and the
 * bot proxy refuses it for an agency session whatever this page shows.
 *
 * New batches are made on /studio/new.
 */
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive, ArchiveRestore, Check, Download, Images, Loader2, MoreHorizontal, Pencil, Plus, Search, Trash2, X,
} from "lucide-react";
import { Panel, CARD } from "@/components/MarketingShared";
import { useRole } from "@/app/lib/useRole";
import {
  api, patchJson, downloadZip, batchTitle, productLabel, isRunning, useTiming, remainingSeconds, fmtDuration, timeAgo, Segmented, BatchStatusPill,
  BTN, PRIMARY_BTN, INPUT, ASPECT_LABEL, type Aspect, type Batch,
} from "../shared";

type StatusFilter = "all" | "running" | "done" | "failed";
type SortKey = "newest" | "oldest" | "approved" | "images" | "name";
type View = "active" | "archived";

const STATUS_OPTIONS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "running", label: "Running" },
  { key: "done", label: "Done" },
  { key: "failed", label: "Failed" },
];

const SORTS: { key: SortKey; label: string }[] = [
  { key: "newest", label: "Newest first" },
  { key: "oldest", label: "Oldest first" },
  { key: "approved", label: "Most approved" },
  { key: "images", label: "Most images" },
  { key: "name", label: "Name A to Z" },
];

const SELECT: React.CSSProperties = { ...INPUT, width: "auto", padding: "0.4rem 0.6rem", fontSize: 12, cursor: "pointer" };

export default function LibraryPage() {
  return (
    <Suspense fallback={null}>
      <Library />
    </Suspense>
  );
}

function Library() {
  const router = useRouter();
  const params = useSearchParams();
  const { role } = useRole();
  const canDelete = role === "admin" || role === "teammate";

  const q = params.get("q") ?? "";
  const status = (params.get("status") as StatusFilter) || "all";
  const format = (params.get("format") as Aspect | "all") || "all";
  const by = params.get("by") ?? "all";
  const sort = (params.get("sort") as SortKey) || "newest";
  const view = (params.get("view") as View) || "active";

  const [search, setSearch] = useState(q);
  const [batches, setBatches] = useState<Batch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const setParam = useCallback((key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params.toString());
    if (!value || value === fallback) next.delete(key); else next.set(key, value);
    const qs = next.toString();
    router.replace(`/marketing/facebook/studio${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [params, router]);

  // The search box is local state so typing never waits on navigation; the URL
  // catches up a moment later.
  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => setParam("q", search.trim(), ""), 250);
    return () => clearTimeout(t);
  }, [search, q, setParam]);

  const load = useCallback(async () => {
    try {
      const d = await api<{ batches: Batch[] }>(`/batches?limit=500${view === "archived" ? "&archived=1" : ""}`);
      setBatches(d.batches ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [view]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!batches?.some(isRunning)) return;
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [batches, load]);

  // "/" jumps to search, as on most library pages.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key === "/" && !(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable))) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const creators = useMemo(
    () => [...new Set((batches ?? []).map((b) => b.created_by).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b)),
    [batches],
  );

  const shown = useMemo(() => {
    if (!batches) return [];
    const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = batches.filter((b) => {
      if (status === "running" && !isRunning(b)) return false;
      if (status === "done" && b.status !== "done") return false;
      if (status === "failed" && b.status !== "failed") return false;
      if (format !== "all" && b.aspect !== format) return false;
      if (by !== "all" && (b.created_by ?? "") !== by) return false;
      if (!terms.length) return true;
      const hay = [
        b.name, b.guidance, b.headline, b.created_by, b.id, productLabel(b), b.product?.category,
        b.analysis?.summary, ...(b.analysis?.concepts ?? []).map((c) => c.title),
      ].filter(Boolean).join(" ").toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    const time = (b: Batch) => new Date(b.created_at).getTime();
    const cmp: Record<SortKey, (a: Batch, b: Batch) => number> = {
      newest: (a, b) => time(b) - time(a),
      oldest: (a, b) => time(a) - time(b),
      approved: (a, b) => (b.approved_count ?? 0) - (a.approved_count ?? 0) || time(b) - time(a),
      images: (a, b) => (b.ready_count ?? 0) - (a.ready_count ?? 0) || time(b) - time(a),
      name: (a, b) => batchTitle(a).localeCompare(batchTitle(b), undefined, { sensitivity: "base" }),
    };
    return rows.sort(cmp[sort] ?? cmp.newest);
  }, [batches, search, status, format, by, sort]);

  const filtered = !!search.trim() || status !== "all" || format !== "all" || by !== "all";
  const approvedTotal = shown.reduce((n, b) => n + (b.approved_count ?? 0), 0);

  const update = (b: Batch) => setBatches((xs) => xs?.map((x) => (x.id === b.id ? { ...x, ...b } : x)) ?? null);
  const remove = (id: string) => setBatches((xs) => xs?.filter((x) => x.id !== id) ?? null);

  return (
    <div>
      <style>{CSS}</style>

      <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.9rem" }}>
        <div style={{ position: "relative", flex: "1 1 260px", minWidth: 0 }}>
          <Search size={14} color="#64748b" style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
          <input
            ref={searchRef}
            style={{ ...INPUT, paddingLeft: 32, paddingRight: search ? 30 : undefined }}
            placeholder="Search name, product, guidance, concepts, who made it...   ( / )"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") setSearch(""); }}
            aria-label="Search batches"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search"
              style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "#64748b", cursor: "pointer", padding: 4, display: "flex" }}>
              <X size={14} />
            </button>
          )}
        </div>
        <Link href="/marketing/facebook/studio/new" style={{ ...PRIMARY_BTN, textDecoration: "none" }}>
          <Plus size={14} /> New batch
        </Link>
      </div>

      <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap", marginBottom: "1rem" }}>
        <Segmented<StatusFilter> options={STATUS_OPTIONS} value={status} onChange={(v) => setParam("status", v, "all")} />
        <select style={SELECT} value={format} onChange={(e) => setParam("format", e.target.value, "all")} aria-label="Format">
          <option value="all">Any format</option>
          {(Object.keys(ASPECT_LABEL) as Aspect[]).map((a) => <option key={a} value={a}>{ASPECT_LABEL[a]}</option>)}
        </select>
        {creators.length > 1 && (
          <select style={SELECT} value={by} onChange={(e) => setParam("by", e.target.value, "all")} aria-label="Made by">
            <option value="all">Anyone</option>
            {creators.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <select style={SELECT} value={sort} onChange={(e) => setParam("sort", e.target.value, "newest")} aria-label="Sort">
          {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <button
          type="button"
          style={{ ...BTN, marginLeft: "auto", color: view === "archived" ? "#e98d20" : BTN.color }}
          onClick={() => { setBatches(null); setParam("view", view === "archived" ? "active" : "archived", "active"); }}
        >
          {view === "archived" ? <ArchiveRestore size={13} /> : <Archive size={13} />}
          {view === "archived" ? "Back to active" : "Archived"}
        </button>
      </div>

      <Panel
        title={view === "archived" ? "Archived batches" : "Batches"}
        right={batches && (
          <span style={{ fontSize: 11, color: "#64748b" }}>
            {shown.length}{filtered ? ` of ${batches.length}` : ""} batch{shown.length === 1 ? "" : "es"} · {approvedTotal} approved image{approvedTotal === 1 ? "" : "s"}
          </span>
        )}
      >
        {error && <p style={{ fontSize: 12, color: "#f43f5e" }}>Could not load batches: {error}</p>}
        {!batches && !error && <p style={{ fontSize: 12, color: "#64748b", display: "flex", alignItems: "center", gap: 8 }}><Loader2 size={13} className="spin" /> Loading...</p>}
        {batches && batches.length === 0 && (
          <p style={{ fontSize: 12, color: "#64748b" }}>
            {view === "archived" ? "Nothing archived." : <>No batches yet. <Link href="/marketing/facebook/studio/new" style={{ color: "#e98d20", fontWeight: 700 }}>Start one</Link>.</>}
          </p>
        )}
        {batches && batches.length > 0 && shown.length === 0 && (
          <p style={{ fontSize: 12, color: "#64748b" }}>
            Nothing matches.{" "}
            <button type="button" style={{ background: "none", border: "none", color: "#e98d20", fontWeight: 700, cursor: "pointer", padding: 0, fontSize: 12 }}
              onClick={() => { setSearch(""); router.replace(`/marketing/facebook/studio${view === "archived" ? "?view=archived" : ""}`, { scroll: false }); }}>
              Clear filters
            </button>
          </p>
        )}
        {shown.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {shown.map((b) => <BatchRow key={b.id} b={b} canDelete={canDelete} onUpdate={update} onRemove={remove} />)}
          </div>
        )}
      </Panel>
    </div>
  );
}

// ── One row ──────────────────────────────────────────────────────────────────

function BatchRow({ b, canDelete, onUpdate, onRemove }: {
  b: Batch;
  canDelete: boolean;
  onUpdate: (b: Batch) => void;
  onRemove: (id: string) => void;
}) {
  const timing = useTiming();
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState(b.name ?? "");
  const [busy, setBusy] = useState<null | "save" | "archive" | "delete" | "zip">(null);
  const [err, setErr] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) { setMenu(false); setConfirmDelete(false); }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  async function run(kind: NonNullable<typeof busy>, fn: () => Promise<void>) {
    setBusy(kind);
    setErr(null);
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(null);
  }

  const saveName = () => run("save", async () => {
    const d = await patchJson<{ batch: Batch }>(`/batches/${b.id}`, { name: draft.trim() || null });
    onUpdate({ ...b, name: d.batch.name });
    setRenaming(false);
  });

  const toggleArchive = () => run("archive", async () => {
    await patchJson(`/batches/${b.id}`, { archived: !b.archived_at });
    onRemove(b.id); // it now belongs to the other view
  });

  const del = () => run("delete", async () => {
    await api(`/batches/${b.id}`, { method: "DELETE" });
    onRemove(b.id);
  });

  const zip = () => run("zip", () => downloadZip(b.id));

  const counts = [
    `${b.ready_count ?? 0} of ${b.count} ready`,
    b.approved_count ? `${b.approved_count} approved` : null,
    b.flagged_count ? `${b.flagged_count} flagged` : null,
    b.failed_count ? `${b.failed_count} failed` : null,
  ].filter(Boolean).join(" · ");
  const thumbs = b.thumbs?.length ? b.thumbs : b.cover_url ? [b.cover_url] : [];
  const href = `/marketing/facebook/studio/${b.id}`;

  return (
    <div className="fbl-row" style={{ ...CARD, padding: "0.6rem", position: "relative" }}>
      <Link href={href} className="fbl-thumbs" aria-label={`Open ${batchTitle(b)}`}>
        {thumbs.length === 0 && (
          <div className="fbl-thumb" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
            {isRunning(b) ? <Loader2 size={16} color="#475569" className="spin" /> : <Images size={18} color="#334155" />}
          </div>
        )}
        {thumbs.map((u, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u + i} src={u} alt="" className={`fbl-thumb${i > 0 ? " fbl-extra" : ""}`} />
        ))}
      </Link>

      <div style={{ minWidth: 0, flex: 1 }}>
        {renaming ? (
          <form onSubmit={(e) => { e.preventDefault(); saveName(); }} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <input
              style={{ ...INPUT, padding: "0.35rem 0.55rem", fontSize: 13, flex: "1 1 180px", minWidth: 0 }}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") { setRenaming(false); setDraft(b.name ?? ""); } }}
              placeholder={batchTitle({ ...b, name: null })}
              maxLength={120}
              autoFocus
            />
            <button type="submit" style={BTN} disabled={busy === "save"} aria-label="Save name">
              {busy === "save" ? <Loader2 size={13} className="spin" /> : <Check size={13} />}
            </button>
            <button type="button" style={BTN} onClick={() => { setRenaming(false); setDraft(b.name ?? ""); }} aria-label="Cancel rename"><X size={13} /></button>
          </form>
        ) : (
          <Link href={href} style={{ textDecoration: "none", display: "block" }}>
            <div style={{ fontSize: 13, color: "#e2e8f0", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {batchTitle(b)}
            </div>
            {b.name && b.guidance?.trim() && (
              <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {b.guidance.trim()}
              </div>
            )}
            <div style={{ fontSize: 11, color: "#64748b", marginTop: 3 }}>
              {productLabel(b)} · {counts} · {ASPECT_LABEL[b.aspect] ?? b.aspect} · {b.created_by ?? "Someone"} · {timeAgo(b.created_at)}
              {isRunning(b) && <span style={{ color: "#38bdf8" }}> · {fmtDuration(remainingSeconds(b, timing))} left</span>}
            </div>
          </Link>
        )}
        {err && <div style={{ fontSize: 11, color: "#f43f5e", marginTop: 4 }}>{err}</div>}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
        <span className="fbl-pill"><BatchStatusPill status={b.status} /></span>
        <div ref={menuRef} style={{ position: "relative" }}>
          <button type="button" style={{ ...BTN, padding: "0.35rem 0.45rem" }} onClick={() => { setMenu((m) => !m); setConfirmDelete(false); }} aria-label="Batch actions" aria-expanded={menu}>
            {busy && busy !== "save" ? <Loader2 size={14} className="spin" /> : <MoreHorizontal size={14} />}
          </button>
          {menu && (
            <div role="menu" style={{
              position: "absolute", right: 0, top: "calc(100% + 4px)", zIndex: 20, minWidth: 200,
              background: "#0f172a", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10,
              boxShadow: "0 12px 32px rgba(0,0,0,0.45)", padding: 4,
            }}>
              {confirmDelete ? (
                <div style={{ padding: "0.5rem" }}>
                  <div style={{ fontSize: 12, color: "#e2e8f0", lineHeight: 1.45 }}>Delete this batch and its images from the library? This cannot be undone.</div>
                  <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                    <button type="button" style={{ ...BTN, color: "#f43f5e", borderColor: "rgba(244,63,94,0.4)" }} onClick={() => { setMenu(false); del(); }}>Delete</button>
                    <button type="button" style={BTN} onClick={() => setConfirmDelete(false)}>Keep</button>
                  </div>
                </div>
              ) : (
                <>
                  <MenuItem icon={Pencil} label="Rename" onClick={() => { setMenu(false); setDraft(b.name ?? ""); setRenaming(true); }} />
                  {(b.approved_count ?? 0) > 0 && (
                    <MenuItem icon={Download} label={`Download ${b.approved_count} approved`} onClick={() => { setMenu(false); zip(); }} />
                  )}
                  <MenuItem
                    icon={b.archived_at ? ArchiveRestore : Archive}
                    label={b.archived_at ? "Restore" : "Archive"}
                    onClick={() => { setMenu(false); toggleArchive(); }}
                  />
                  {canDelete && (
                    <MenuItem
                      icon={Trash2}
                      label={isRunning(b) ? "Delete (wait until it finishes)" : "Delete"}
                      danger
                      disabled={isRunning(b)}
                      onClick={() => setConfirmDelete(true)}
                    />
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MenuItem({ icon: Icon, label, onClick, danger, disabled }: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className="fbl-item"
      style={{
        display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
        background: "none", border: "none", borderRadius: 7, padding: "0.45rem 0.6rem",
        fontSize: 12, fontWeight: 600, cursor: disabled ? "default" : "pointer",
        color: disabled ? "#475569" : danger ? "#f43f5e" : "#cbd5e1",
      }}
    >
      <Icon size={13} /> {label}
    </button>
  );
}

// A strip of up to four on a wide screen, the cover alone on a phone, so a row
// never pushes the page sideways at 390px.
const CSS = `
.fbl-row { display: flex; gap: 0.75rem; align-items: center; }
.fbl-thumbs { display: flex; gap: 4px; flex-shrink: 0; text-decoration: none; }
.fbl-thumb { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; background: rgba(0,0,0,0.3); display: block; }
.fbl-item:hover:not(:disabled) { background: rgba(255,255,255,0.06) !important; }
@media (max-width: 720px) {
  .fbl-extra { display: none !important; }
}
@media (max-width: 480px) {
  .fbl-row { flex-wrap: wrap; }
  .fbl-pill { display: none; }
}
`;
