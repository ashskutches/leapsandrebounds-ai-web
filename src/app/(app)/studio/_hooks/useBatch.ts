"use client";
/**
 * One batch: opened from the server, saved about a second after each change, and
 * watched while its images are made.
 *
 * Every change is first kept in this browser and only dropped once the server
 * has it, so closing the tab at the wrong moment loses nothing. A save names the
 * version it was made from; if somebody else saved in between, the page stops
 * saving and asks which one to keep.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, INITIAL_STATE, api, errorText, invalidate, patch, post, shortTitle, type CreatorState } from "../lib";
import { dropLocal, fromBrief, keepLocal, newId, readLocal, roundWorking, stable, toBrief, touch, type AppliedResearch, type Batch, type BatchDetail, type Brief, type Round } from "../batches";
import { choicesKey, isReworded } from "./useStudioForm";
import { withDefaults, type StudioData } from "./useStudioData";

const SAVE_AFTER_MS = 1_000, RETRY_MS = 5_000, POLL_MS = 4_000, POLL_HIDDEN_MS = 20_000;
export type SaveState = "new" | "saved" | "saving" | "unsaved" | "conflict" | "gone";
/** Tells the frame's activity badge that there is new work to watch. */
export const announceWork = () => window.dispatchEvent(new Event("studio:work"));

/** Worth sending again as it is: the server was away, busy or broken. Anything else is an answer. */
const passing = (err: unknown) => !(err instanceof ApiError) || err.status === 0 || err.status === 429 || err.status >= 500;

interface Form { s: CreatorState; research: AppliedResearch | null }
const pickName = (s: CreatorState, d: StudioData) => (s.pick?.kind === "set" ? d.sets.find(x => x.id === s.pick!.id)?.name : s.pick ? shortTitle(d.products.find(x => x.product_id === s.pick!.id)?.title ?? "") : "") || undefined;
const pack = (f: Form, d: StudioData) => ({ name: f.s.name.trim(), brief: toBrief(f.s, isReworded(f.s), pickName(f.s, d)), research: f.research });
const open = (b: { name: string; brief: Partial<Brief>; research: AppliedResearch | null }): Form => ({ s: fromBrief(INITIAL_STATE, b.brief, b.name, choicesKey), research: b.research });

export function useBatch(startId: string | null, data: StudioData, onCreated: (id: string) => void) {
  const [id, setId] = useState(startId);
  const [form, setForm] = useState<Form>(() => ({ s: withDefaults(INITIAL_STATE, data), research: null }));
  const [batch, setBatch] = useState<Batch | null>(null);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [loading, setLoading] = useState(!!startId);
  const [loadError, setLoadError] = useState<{ text: string; missing: boolean } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>(startId ? "saved" : "new");
  const [saveError, setSaveError] = useState<string | null>(null);
  /** The server refused what is on screen, so sending it again would not help. */
  const [refused, setRefused] = useState(false);
  /** Something was asked for and the page has not seen it yet. */
  const [awaiting, setAwaiting] = useState(false);

  // What the server has, and what is on screen, readable from a timer.
  const server = useRef<{ id: string | null; version: number; name: string; json: string }>({ id: startId, version: 0, name: "", json: "" });
  const packed = useMemo(() => pack(form, data), [form, data]);
  const json = useMemo(() => stable(packed), [packed]);
  const now = useRef({ packed, json });
  const running = useRef<Promise<boolean> | null>(null);
  const [firstId] = useState(newId);
  const draftId = useRef(firstId); // the id a new batch will have, the same on every try
  const sent = useRef(""); // the last save attempted, in case its answer was lost on the way back
  const stopped = useRef(false); // a conflict, or a deleted batch, until the person chooses
  const ready = useRef(false); // what is on screen is the batch, not the empty form shown while it opens
  const here = useRef(true); // this page is still open
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  useEffect(() => { now.current = { packed, json }; }, [packed, json]);

  const show = useCallback((d: BatchDetail) => { setBatch(d.batch); setRounds(d.rounds); setSecondsLeft(d.seconds_left); }, []);
  const adopt = useCallback((b: Batch) => {
    const f = open(b);
    server.current = { id: b.id, version: b.version, name: b.name, json: stable(pack(f, data)) };
    return f;
  }, [data]);

  /** A batch saved with no rebounder, or with one that is gone, gets the usual one, which is then saved like any change. */
  const complete = useCallback((f: Form, archived: boolean): Form => (archived ? f : { ...f, s: withDefaults(f.s, data) }), [data]);

  // ── Open ───────────────────────────────────────────────────────────────────
  const load = useCallback(async (batchId: string, keep = true) => {
    try {
      const d = await api<BatchDetail>(`/admin/studio/batches/${batchId}`, { cache: "no-store" });
      const theirs = adopt(d.batch);
      const mine = keep ? readLocal(batchId) : null;
      show(d);
      ready.current = true;
      setSaveError(null); setRefused(false);
      stopped.current = false;
      if (mine && stable({ name: mine.name, brief: mine.brief, research: mine.research }) !== server.current.json) {
        // Work this browser never got to save. Carry on from it, unless somebody else has saved since.
        setForm(complete(open(mine), !!d.batch.archived_at));
        if (mine.version !== d.batch.version) { stopped.current = true; setSaveState("conflict"); } else setSaveState("unsaved");
      } else { dropLocal(batchId); setForm(complete(theirs, !!d.batch.archived_at)); setSaveState("saved"); }
      setLoadError(null);
    } catch (err) {
      const missing = err instanceof ApiError && err.status === 404, mine = missing ? readLocal(batchId) : null;
      // Deleted by somebody else while this browser still held unsaved work: show it, so it can be kept as a copy.
      if (mine) { setForm(open(mine)); ready.current = true; stopped.current = true; setSaveState("gone"); }
      else setLoadError({ text: errorText(err, "This batch could not be opened."), missing });
    }
    setLoading(false);
  }, [adopt, show, complete]);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (startId) void Promise.resolve().then(() => load(startId));
    else { server.current.json = now.current.json; ready.current = true; }
  }, [startId, load]);

  // ── Save ───────────────────────────────────────────────────────────────────
  /** Send what is on screen now. True when the server has everything. One at a time: a second call waits, then sends what is left. */
  const save = useCallback(async (): Promise<boolean> => {
    for (;;) {
      while (running.current) await running.current;
      if (stopped.current) return false;
      const { packed: body, json: sending } = now.current;
      if (server.current.id && sending === server.current.json) { dropLocal(server.current.id); setSaveError(null); setRefused(false); setSaveState("saved"); return true; }
      const run = (async () => {
        setSaveState("saving");
        const made = server.current.id ?? draftId.current;
        const before = sent.current;
        sent.current = sending;
        try {
          // The name goes only when it was changed here, so a rename in the list is not undone.
          const renamed = body.name !== server.current.name;
          const out = server.current.id
            ? await patch<{ batch: Batch }>(`/admin/studio/batches/${made}`, { version: server.current.version, brief: body.brief, research: body.research, ...(renamed ? { name: body.name } : {}) })
            : await post<{ batch: Batch }>("/admin/studio/batches", { id: made, ...body });
          const isNew = !server.current.id;
          const name = out.batch.name;
          // A create that had got through before answers with what it stored then, so the rest is still to be sent.
          server.current = { id: made, version: out.batch.version, name, json: isNew ? stable(pack(open(out.batch), data)) : stable({ ...body, name }) };
          if (!isNew && name !== body.name) setForm(f => (f.s.name.trim() === body.name ? { ...f, s: { ...f.s, name } } : f));
          setBatch(out.batch); setSaveError(null); setRefused(false);
          if (isNew && here.current) {
            setId(made); onCreated(made);
            // The address changes without a new page, so typing is not interrupted.
            window.history.replaceState(null, "", `/studio/${made}`);
          }
          setSaveState("unsaved");
          return true;
        } catch (err) {
          if (err instanceof ApiError && err.code === "conflict") {
            // It may be our own save, whose answer never arrived. Then there is nobody to disagree with.
            const theirs = await api<BatchDetail>(`/admin/studio/batches/${made}`, { cache: "no-store" }).catch(() => null);
            if (theirs) {
              const has = stable(pack(open(theirs.batch), data));
              if (has === before || has === sending) { server.current = { id: made, version: theirs.batch.version, name: theirs.batch.name, json: has }; setSaveState("unsaved"); return true; }
            }
            stopped.current = true; setSaveState("conflict");
          }
          else if (server.current.id && err instanceof ApiError && err.status === 404) { stopped.current = true; setSaveState("gone"); }
          else { setSaveState("unsaved"); setSaveError(errorText(err, "Not saved")); setRefused(!passing(err)); }
          return false;
        }
      })();
      running.current = run;
      const ok = await run;
      running.current = null;
      if (!ok) return false;
    }
  }, [data, onCreated]);

  useEffect(() => {
    if (loading || !ready.current) return;
    const at = server.current, same = json === at.json;
    if (same) dropLocal(at.id ?? draftId.current);
    else keepLocal(at.id ?? draftId.current, { version: at.version, ...packed, at: Date.now(), ...(at.id ? {} : { fresh: true }) });
    // Back to what the server has counts as saved; `save` says so without sending anything.
    if (stopped.current || (same && !at.id)) return;
    const t = setTimeout(() => void save(), same ? 0 : SAVE_AFTER_MS);
    // Not "Saved" from the moment something changes, rather than from when the save is sent.
    const label = same ? undefined : setTimeout(() => setSaveState(x => (x === "saved" ? "unsaved" : x)), 0);
    return () => { clearTimeout(t); clearTimeout(label); };
  }, [json, packed, loading, save]);
  // A save that did not get through is tried again by itself.
  useEffect(() => {
    if (saveState !== "unsaved" || !saveError || refused) return;
    const t = setInterval(() => void save(), RETRY_MS);
    const again = () => void save();
    window.addEventListener("online", again);
    return () => { clearInterval(t); window.removeEventListener("online", again); };
  }, [saveState, saveError, refused, save]);
  // Leaving within the second before a save: send it on the way out. The local copy covers a closed tab.
  useEffect(() => () => { if (ready.current && !stopped.current && now.current.json !== server.current.json) void save(); }, [save]);

  const loadTheirs = () => { if (server.current.id) { dropLocal(server.current.id); setLoading(true); void load(server.current.id, false); } };
  /** Keep mine as a new batch, and leave theirs as it is. Returns the new address. */
  const saveAsCopy = async (): Promise<string> => {
    const made = newId(), body = now.current.packed;
    await post("/admin/studio/batches", { id: made, ...body, name: body.name ? `${body.name.slice(0, 50)} (copy)` : "" });
    if (server.current.id) dropLocal(server.current.id);
    return made;
  };

  // ── Watch ──────────────────────────────────────────────────────────────────
  const refresh = useCallback(async () => {
    const at = server.current.id;
    if (!at) return;
    try { const d = await api<BatchDetail>(`/admin/studio/batches/${at}`, { cache: "no-store" }); if (server.current.id === at) { show(d); setAwaiting(false); } } catch { /* the next look will do */ }
  }, [show]);
  const working = awaiting || rounds.some(roundWorking);
  useEffect(() => {
    if (!working) return;
    let t: ReturnType<typeof setTimeout>, dead = false;
    const next = () => { t = setTimeout(async () => { await refresh(); if (!dead) next(); }, document.hidden ? POLL_HIDDEN_MS : POLL_MS); };
    next();
    const back = () => { if (!document.hidden) { clearTimeout(t); void refresh().then(() => { if (!dead) next(); }); } };
    document.addEventListener("visibilitychange", back);
    return () => { dead = true; clearTimeout(t); document.removeEventListener("visibilitychange", back); };
  }, [working, refresh]);

  // ── Change and make ────────────────────────────────────────────────────────
  const setQuiet = useCallback((p: Partial<CreatorState>) => setForm(f => ({ ...f, s: { ...f.s, ...p } })), []);
  const set = useCallback((p: Partial<CreatorState>) => setForm(f => ({ ...f, s: { ...f.s, ...p, touched: touch(f.s, p) } })), []);
  const setResearch = useCallback((research: AppliedResearch | null) => setForm(f => ({ ...f, research })), []);

  const keys = useRef(new Map<string, string>());
  /**
   * Ask for something that costs money, once. The same request keeps its key until
   * the server has answered it, so pressing again after a lost answer buys nothing new.
   */
  const askOnce = async (what: string, send: (key: string) => Promise<unknown>): Promise<string> => {
    const key = keys.current.get(what) ?? newId();
    keys.current.set(what, key);
    const settled = (err?: unknown) => { if (!err || !passing(err)) keys.current.delete(what); };
    try {
      try { await send(key); }
      catch (err) { if (err instanceof ApiError && err.status === 0) await send(key); else throw err; }
    } catch (err) { settled(err); throw err; }
    settled();
    // Watched until it is seen, even if the next look fails.
    setAwaiting(true);
    announceWork();
    await refresh();
    return key;
  };
  /** Ask for images. Everything on screen is saved first. */
  const generate = async (count: number): Promise<void> => {
    if (!(await save())) throw new Error(stopped.current ? "Choose what to keep first." : "Your changes could not be saved, so nothing was generated. Try again in a moment.");
    await askOnce(`round:${count}:${server.current.json}`, key => post(`/admin/studio/batches/${server.current.id}/rounds`, { idempotency_key: key, count }));
    invalidate("/admin/studio/summary");
  };

  return {
    id, s: form.s, research: form.research, setForm, set, setQuiet, setResearch, batch, rounds, setRounds, secondsLeft, working, loading, loadError,
    saveState, saveError, refused, save, askOnce, packedJson: () => now.current.json, reload: () => { if (startId) { setLoading(true); void load(startId); } }, loadTheirs, saveAsCopy, refresh, generate,
  };
}
export type BatchHandle = ReturnType<typeof useBatch>;
