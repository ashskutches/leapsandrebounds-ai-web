"use client";
/** The team's competitor research: the newest report, and the run in progress if there is one. */
import { useCallback, useEffect, useState } from "react";
import { api, errorText, post } from "../lib";
import { running, type Creative, type Latest, type Run } from "../research";

const POLL_MS = 4_000, HIDDEN_MS = 30_000;

/** A picture small enough to send, as JPEG. Its words stay readable at this size. */
export async function shrink(file: File, max = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.88);
}

export function useResearch(on: boolean) {
  const [latest, setLatest] = useState<Latest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "start" | "cancel" | "add">("");

  const load = useCallback(async () => {
    try { setLatest(await api<Latest>("/admin/studio/research/latest", { cache: "no-store" })); setError(null); }
    catch (err) { setError(errorText(err, "The research could not be loaded.")); return false; }
    return true;
  }, []);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [on, load]);

  const activeId = latest?.active?.id;
  useEffect(() => {
    if (!activeId) return;
    let dead = false, t: ReturnType<typeof setTimeout>;
    const next = () => { t = setTimeout(look, document.hidden ? HIDDEN_MS : POLL_MS); };
    const look = async () => {
      try {
        const { run } = await api<{ run: Run }>(`/admin/studio/research/${activeId}/status`, { cache: "no-store" });
        if (dead) return;
        if (!running(run)) { if (await load()) return; if (!dead) next(); return; }
        setLatest(l => (l ? { ...l, active: run } : l));
      } catch { /* the next look will do */ }
      if (!dead) next();
    };
    next();
    return () => { dead = true; clearTimeout(t); };
  }, [activeId, load]);

  const act = async <T,>(what: typeof busy, run: () => Promise<T>, fallback: string): Promise<T | null> => {
    setBusy(what); setError(null);
    try { return await run(); }
    catch (err) { setError(errorText(err, fallback)); return null; }
    finally { setBusy(""); }
  };
  const start = (fresh: boolean, screenshots: File[] = []) => act("start", async () => {
    const { run } = await post<{ run: Run }>("/admin/studio/research", { fresh });
    for (const f of screenshots) await post(`/admin/studio/research/${run.id}/creatives`, { image: await shrink(f) });
    await load();
  }, "The research could not be started");
  const cancel = () => act("cancel", async () => { if (activeId) await post(`/admin/studio/research/${activeId}/cancel`, {}); await load(); }, "The research could not be cancelled");
  const addScreenshot = (runId: string, file: File, extra: { competitor?: string; creative_id?: string } = {}) => act("add", async () =>
    (await post<{ creative: Creative }>(`/admin/studio/research/${runId}/creatives`, { image: await shrink(file), ...extra })).creative, "That screenshot could not be added");

  return { latest, error, setError, busy, start, cancel, addScreenshot, reload: load };
}
export type ResearchHandle = ReturnType<typeof useResearch>;
