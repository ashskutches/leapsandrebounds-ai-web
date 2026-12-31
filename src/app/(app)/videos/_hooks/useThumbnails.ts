"use client";
/** The thumbnails of one video. The server makes them, so leaving the page loses nothing. */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorText, post } from "@/app/lib/api";
import { newId } from "@/app/lib/new-id";
import { pending, type Headline, type Shape, type ThumbPage, type ThumbType } from "../thumbnails";

const POLL_MS = 2_000;
export interface NewThumbnail { type: ThumbType; at: number; captions: boolean; headline: Headline | null; shape?: Shape; again?: boolean }
export function useThumbnails(id: string) {
  const path = `/admin/studio/videos/${id}/thumbnails`;
  const [page, setPage] = useState<ThumbPage | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  // An answer to an older question is not shown over a newer one.
  const asked = useRef(0);
  const load = useCallback(async () => {
    const n = ++asked.current;
    try { const p = await api<ThumbPage>(path, { cache: "no-store" }); if (n === asked.current) { setPage(p); setError(null); } return p; }
    catch (err) { if (n === asked.current) setError(errorText(err, "The thumbnails could not be loaded.")); return null; }
  }, [path]);
  const waiting = !!page?.thumbnails.some(pending);
  useEffect(() => {
    if (!waiting) return;
    let t: ReturnType<typeof setTimeout>, gone = false;
    const again = () => { t = setTimeout(() => void load().finally(() => { if (!gone) again(); }), POLL_MS); };
    again();
    return () => { gone = true; clearTimeout(t); };
  }, [waiting, load]);
  /** Answers the id of the one that was asked for. Null when it could not be. */
  const send = async (to: string, body: object, ids?: string[]): Promise<string | null> => {
    setBusy(true); setError(null);
    try { const { id: made, ...p } = await post<ThumbPage & { id: string }>(to, { ...(ids ? { ids } : { id: newId() }), ...body }); asked.current++; setPage(p); return made; }
    catch (err) { setError(errorText(err, "That could not be done. Try again.")); return null; }
    finally { setBusy(false); }
  };
  return { page, error, busy, load, clear: () => setError(null), create: (b: NewThumbnail) => send(path, b),
    /** Three new pictures from one press. Answers the first. */ covers: (b: { at: number; shape: Shape; headline: string; wish: string }) => send(`${path}/covers`, b, [newId(), newId(), newId()]),
    /** The same one for another place. Asked for twice, it is the one there is. */ resize: (of: string, shape: Shape) => send(`${path}/${of}/resize`, { shape }),
    again: (of: string) => send(`${path}/${of}/again`, {}),
    improve: (from: string, b: { ready?: string; text?: string; again?: boolean }) => send(`${path}/${from}/improve`, b) };
}
export type Thumbnails = ReturnType<typeof useThumbnails>;
