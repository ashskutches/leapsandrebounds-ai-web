"use client";
/** The batch list: searched and filtered on the server, with the filters in the address, and running rows kept up to date. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, errorText, post } from "../lib";
import { dropLocal, isWorking, unsentLocal, type BatchList, type BatchRow } from "../batches";

export interface Filters { search: string; status: string; format: string; by: string; sort: string; view: string }
const EMPTY: Filters = { search: "", status: "", format: "", by: "", sort: "", view: "" };
const NAMES: Record<keyof Filters, string> = { search: "q", status: "status", format: "format", by: "by", sort: "sort", view: "view" };
const POLL_MS = 5_000;

const fromAddress = (): Filters => {
  const p = new URLSearchParams(window.location.search);
  return Object.fromEntries(Object.entries(NAMES).map(([k, n]) => [k, p.get(n) ?? ""])) as unknown as Filters;
};
const query = (f: Filters, cursor?: string) => {
  const p = new URLSearchParams();
  if (f.search.trim()) p.set("search", f.search.trim());
  if (f.status) p.set("status", f.status);
  if (f.format) p.set("content_type", f.format);
  if (f.by) p.set("created_by_id", f.by);
  if (f.sort) p.set("sort", f.sort);
  if (f.view === "archived") p.set("archived", "1");
  if (cursor) p.set("cursor", cursor);
  return p.toString();
};

export function useBatchList() {
  const [filters, setFilters] = useState<Filters>(fromAddress);
  const [list, setList] = useState<BatchList | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const asked = useRef(0);
  const earlier = filters.view === "earlier";

  const load = useCallback(async (f: Filters) => {
    const n = ++asked.current;
    setLoading(true);
    try {
      const out = await api<BatchList>(`/admin/studio/batches?${query(f)}`, { cache: "no-store" });
      // An answer to an older search never replaces a newer one.
      if (n !== asked.current) return;
      setList(out); setError(null);
      if (out.people) setPeople(out.people);
    } catch (err) { if (n === asked.current) setError(errorText(err, "The list could not be loaded.")); }
    if (n === asked.current) setLoading(false);
  }, []);

  const first = useRef(true);
  useEffect(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v.trim()) p.set(NAMES[k as keyof Filters], v.trim());
    const draft = new URLSearchParams(window.location.search).get("draft");
    if (draft) p.set("draft", draft);
    window.history.replaceState(null, "", `/studio${p.size ? `?${p}` : ""}`);
    if (earlier) return;
    const t = setTimeout(() => void load(filters), first.current ? 0 : 250);
    first.current = false;
    return () => clearTimeout(t);
  }, [filters, load, earlier]);

  const more = async () => {
    if (!list?.next_cursor || loadingMore) return;
    const n = asked.current;
    setLoadingMore(true);
    try {
      const out = await api<BatchList>(`/admin/studio/batches?${query(filters, list.next_cursor)}`, { cache: "no-store" });
      if (n === asked.current) setList(l => (l ? { ...l, batches: [...l.batches, ...out.batches.filter(x => !l.batches.some(y => y.id === x.id))], next_cursor: out.next_cursor } : l));
    } catch (err) { setError(errorText(err, "More batches could not be loaded.")); }
    setLoadingMore(false);
  };

  // Rows that are running are asked about on their own; the list itself is read again only when one of them ends.
  const running = useMemo(() => (list?.batches ?? []).filter(b => isWorking(b.status)).map(b => b.id).join(","), [list]);
  useEffect(() => {
    if (!running || earlier) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      try {
        const out = await api<{ batches: BatchRow[] }>(`/admin/studio/batches/activity?ids=${running}`, { cache: "no-store" });
        const by = new Map(out.batches.map(b => [b.id, b]));
        if (out.batches.some(b => !isWorking(b.status))) { void load(filters); return; }
        setList(l => (l ? { ...l, batches: l.batches.map(b => by.get(b.id) ?? b) } : l));
      } catch { /* the next look will do */ }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [running, earlier, filters, load]);

  // Batches typed while the server was away are sent now. The id was made then, so sending twice makes one.
  useEffect(() => {
    const left = unsentLocal();
    if (!left.length) return;
    void (async () => {
      let sent = 0;
      for (const { id, copy } of left) {
        try { await post("/admin/studio/batches", { id, name: copy.name, brief: copy.brief, research: copy.research }); dropLocal(id); sent++; } catch { /* kept for the next visit */ }
      }
      if (sent) await load(fromAddress());
    })();
  }, [load]);

  const setRow = (id: string, p: Partial<BatchRow>) => setList(l => (l ? { ...l, batches: l.batches.map(b => (b.id === id ? { ...b, ...p } : b)) } : l));
  return {
    filters, set: (p: Partial<Filters>) => setFilters(f => ({ ...f, ...p })), clear: () => setFilters(f => ({ ...EMPTY, view: f.view })),
    filtered: !!(filters.search.trim() || filters.status || filters.format || filters.by),
    list, people, error, loading, loadingMore, more, reload: () => load(filters), setRow,
  };
}
