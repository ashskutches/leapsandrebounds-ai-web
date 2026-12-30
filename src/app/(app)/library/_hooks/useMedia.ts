"use client";
/** What can be done to pictures and videos, wherever they are shown. The page keeps the list; this changes it once the server agrees. */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, errorText, patch, post } from "@/app/lib/api";
import { download } from "../../studio/lib";
import { zip } from "../../studio/zip";
import { extOf, fileNames, mediaName, type MarkAction, type Media } from "../library";

export interface Said { text: string; bad?: boolean; undo?: () => void }
export function useSaid() {
  const [said, setSaid] = useState<Said | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** `stay` for work that is still going on. */
  const say = useCallback((s: Said | null, stay = false) => {
    clearTimeout(timer.current); setSaid(s);
    if (s && !stay) timer.current = setTimeout(() => setSaid(null), s.undo || s.bad ? 8000 : 2600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { said, say };
}

const some = (n: number) => (n === 1 ? "" : `${n} `);
export function useMedia({ change, say }: {
  /** Puts a change into the page's own list. */ change: (refs: string[], action: MarkAction, name?: string) => void;
  say: (s: Said | null, stay?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const send = useCallback(async (action: MarkAction, refs: string[], name?: string) => {
    const [first, ...rest] = Array.from({ length: Math.ceil(refs.length / 200) }, (_, i) => refs.slice(i * 200, i * 200 + 200));
    const one = (part: string[]) => (["delete", "restore", "purge"].includes(action)
      ? post<{ done: string[]; kept: number }>(`/admin/studio/library/items/${action}`, { refs: part }) : patch<{ done: string[]; kept: number }>("/admin/studio/library/items", { refs: part, action, ...(name !== undefined ? { name } : {}) }));
    const out = await one(first ?? []);
    for (const part of rest) {
      // Part of a long list may be kept as a whole. What went before it is still done.
      try { const r = await one(part); out.done.push(...r.done); out.kept += r.kept; } catch (err) { if (!(err instanceof ApiError) || err.code !== "in_use") throw err; out.kept += part.length; }
    }
    return out;
  }, []);

  const star = useCallback(async (items: Media[], to: boolean) => {
    const refs = items.filter(i => i.favorite !== to).map(i => i.ref);
    if (!refs.length) return;
    change(refs, to ? "favorite" : "unfavorite");
    try { await send(to ? "favorite" : "unfavorite", refs); } catch (err) { change(refs, to ? "unfavorite" : "favorite"); say({ text: errorText(err, "That could not be saved."), bad: true }); }
  }, [change, send, say]);

  const act = useCallback(async (run: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try { await run(); } catch (err) { say({ text: errorText(err, fallback), bad: true }); }
    setBusy(false);
  }, [say]);

  const restore = useCallback((refs: string[]) => act(async () => {
    const { done } = await send("restore", refs); change(done, "restore"); say({ text: `${done.length === 1 ? "Restored" : `${done.length} restored`}` });
  }, "That could not be restored."), [act, send, change, say]);
  const remove = useCallback((items: Media[]) => act(async () => {
    const { done, kept } = await send("delete", items.map(i => i.ref)); change(done, "delete");
    say({ text: `${done.length === 1 ? "Deleted" : `${done.length} deleted`}${kept ? `. ${kept} kept, because a video still uses ${kept === 1 ? "it" : "them"}` : ""}`, undo: () => void restore(done) });
  }, "That could not be deleted."), [act, send, change, say, restore]);
  const purge = useCallback((items: Media[]) => act(async () => {
    const { done } = await send("purge", items.map(i => i.ref)); change(done, "purge"); say({ text: `${some(done.length)}${done.length === 1 ? "Deleted" : "deleted"} forever` });
  }, "That could not be deleted."), [act, send, change, say]);
  /** Throws, so the box it is typed in can say what went wrong. */
  const rename = useCallback(async (item: Media, name: string) => { await send("rename", [item.ref], name); change([item.ref], "rename", name); }, [send, change]);

  const save = useCallback((items: Media[], as: string) => act(async () => {
    const here = items.filter(i => i.url), got: { name: string; ext: string; blob: Blob }[] = [];
    for (const i of here) {
      if (here.length > 1) say({ text: `Getting ${got.length + 1} of ${here.length}` }, true);
      const r = await fetch(i.url!).catch(() => null);
      if (r?.ok) { const blob = await r.blob(); got.push({ name: mediaName(i), ext: extOf(blob.type, i.kind), blob }); }
    }
    if (!got.length) throw new Error("The file could not be downloaded. Reload the page and try again.");
    const names = fileNames(got);
    if (got.length === 1 && items.length === 1) download(got[0]!.blob, names[0]!);
    else download(new Blob([zip(await Promise.all(got.map(async (g, k) => ({ name: names[k]!, bytes: new Uint8Array(await g.blob.arrayBuffer()) }))))], { type: "application/zip" }), fileNames([{ name: as, ext: "zip" }])[0]!);
    say(got.length < items.length ? { text: `${items.length - got.length} could not be downloaded`, bad: true } : { text: "Downloaded" });
  }, "That could not be downloaded."), [act, say]);

  return { busy, star, remove, restore, purge, rename, save };
}
export type MediaActions = ReturnType<typeof useMedia>;

/** A change put into a list. `drop` says which changes take an item off this list. */
export const applied = (items: Media[], refs: string[], action: MarkAction, name: string | undefined, drop: MarkAction[]): Media[] => {
  const on = new Set(refs);
  if (drop.includes(action)) return items.filter(i => !on.has(i.ref));
  return items.map(i => (!on.has(i.ref) ? i : action === "rename" ? { ...i, name: name?.trim() || null } : action === "favorite" || action === "unfavorite" ? { ...i, favorite: action === "favorite" } : i));
};
