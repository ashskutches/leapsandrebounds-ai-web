"use client";
import { useSyncExternalStore } from "react";
import { activeVideo, subscribe } from "./useVideoDraft";

/** What is going on for each open video: a prompt being written, pictures being made. The page shows the open one's. */
export function perVideo<W>(idle: W) {
  const all = new Map<string, W>(), watching = new Set<() => void>();
  const get = (key: string) => all.get(key) ?? idle;
  return {
    get,
    set(key: string, next: W) { all.set(key, next); watching.forEach(f => f()); },
    /** Reads the open video's, and follows when another one is opened. */
    use: () => useSyncExternalStore(f => { watching.add(f); const off = subscribe(f); return () => { watching.delete(f); off(); }; }, () => get(activeVideo()), () => idle),
  };
}
