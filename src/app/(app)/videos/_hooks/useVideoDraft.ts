"use client";
/** The video being set up, kept in this browser until videos are saved on the server. Other tabs follow along. */
import { useSyncExternalStore } from "react";
import { EMPTY, parseDraft, type VideoDraft } from "../draft";

const KEY = "lr-video-draft-v1";
let current: VideoDraft | null = null;
const watching = new Set<() => void>();

export function readDraft(): VideoDraft {
  if (!current) { try { current = parseDraft(localStorage.getItem(KEY)); } catch { current = EMPTY; } }
  return current;
}
export function changeDraft(change: Partial<VideoDraft> | ((d: VideoDraft) => VideoDraft)) {
  const d = readDraft();
  current = typeof change === "function" ? change(d) : { ...d, ...change };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage full or blocked: it lasts until the page closes */ }
  watching.forEach(tell => tell());
}
const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { current = null; watching.forEach(tell => tell()); } };
function subscribe(tell: () => void) {
  if (!watching.size) window.addEventListener("storage", onStorage);
  watching.add(tell);
  return () => { watching.delete(tell); if (!watching.size) window.removeEventListener("storage", onStorage); };
}
export const useVideoDraft = () => useSyncExternalStore(subscribe, readDraft, () => EMPTY);
