"use client";
/**
 * The videos open in this tab, and saving them.
 *
 * Where videos are not kept on the server there is one, in this browser. Where they
 * are, each has its own id and is saved about a second after a change. Every change
 * is kept in this browser first and only dropped once the server has it, so closing
 * the tab at the wrong moment loses nothing. A save names the version it was made
 * from; if somebody else saved in between, saving stops and the page asks.
 *
 * All of this lives outside React, so an answer that arrives after another video was
 * opened still goes to the video it was asked for, and is saved there.
 */
import { useSyncExternalStore } from "react";
import { ApiError, api, del, errorText, patch, post } from "@/app/lib/api";
import { newId } from "@/app/lib/new-id";
import { stable } from "../../studio/batches";
import type { Approval } from "../decision";
import { EMPTY, parseDraft, type VideoDraft } from "../draft";
import { copyDraft, describe, isEmpty, openDraft, type VideoCard } from "../saved";

/** The one video of a browser whose server does not save them. */
export const LOCAL = "local";
const LOCAL_KEY = "lr-video-draft-v1", COPY = "lr-video:", SAVE_AFTER_MS = 1_000, RETRY_MS = 5_000;
const path = "/admin/studio/videos";

export type SaveState = "new" | "saved" | "saving" | "unsaved" | "conflict" | "gone";
export interface Open {
  key: string; draft: VideoDraft; name: string; version: number; onServer: boolean; archived: boolean; by: string | null;
  /** What the server has, to know whether there is anything to send. */ sent: string;
  /** The last yes to this video, and whether it still covers what is here. */ approval: Approval | null;
  state: SaveState; error: string | null; /** The server refused these words, so sending them again would not help. */ refused: boolean;
}
/** An answer about one video. The approval is missing from an API from before step 5. */
interface Saved { video: VideoCard; approval?: Approval | null }
interface Copy { version: number; name: string; draft: VideoDraft; at: number; /** Never reached the server at all. */ fresh: boolean }

const videos = new Map<string, Open>();
let active = LOCAL;
const watching = new Set<() => void>();
const tell = () => watching.forEach(f => f());
const put = (key: string, change: Partial<Open>) => { const v = videos.get(key); if (v) { videos.set(key, { ...v, ...change }); tell(); } };
const blank = (key: string): Open => ({ key, draft: EMPTY, name: "", version: 0, onServer: false, archived: false, by: null, sent: "", approval: null, state: "new", error: null, refused: false });

// ── This browser ─────────────────────────────────────────────────────────────

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked: it lasts until the page closes */ } };
const drop = (k: string) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } };
function readCopy(key: string): Copy | null {
  try { const c = JSON.parse(read(COPY + key) ?? "null") as Copy | null; return c && typeof c.version === "number" ? { ...c, name: String(c.name ?? ""), draft: openDraft(c.draft) } : null; } catch { return null; }
}

// ── Reading and changing ─────────────────────────────────────────────────────

export const activeVideo = () => active;
function get(key: string): Open {
  let v = videos.get(key);
  if (!v) { v = blank(key); if (key === LOCAL) v = { ...v, draft: openDraft(parseDraft(read(LOCAL_KEY))) }; videos.set(key, v); }
  return v;
}
/** For a request about this video, where videos are saved. */
export const videoIdOf = (key: string) => (key === LOCAL ? {} : { video_id: key });
export const readOpen = (key: string): Open => get(key);
export const setApproval = (key: string, approval: Approval | null) => put(key, { approval });
export const readDraft = (key = active): VideoDraft => get(key).draft;
export function changeDraft(change: Partial<VideoDraft> | ((d: VideoDraft) => VideoDraft), key = active) {
  const v = get(key), draft = typeof change === "function" ? change(v.draft) : { ...v.draft, ...change };
  if (draft === v.draft) return;
  put(key, { draft });
  if (key === LOCAL) write(LOCAL_KEY, draft); else changed(key);
}
export function renameVideo(name: string, key = active) { put(key, { name: name.slice(0, 60) }); changed(key); }

const onStorage = (e: StorageEvent) => { if (e.key === LOCAL_KEY || e.key === null) { videos.delete(LOCAL); tell(); } };
export function subscribe(f: () => void) {
  if (!watching.size) window.addEventListener("storage", onStorage);
  watching.add(f);
  return () => { watching.delete(f); if (!watching.size) window.removeEventListener("storage", onStorage); };
}
export const useVideoDraft = () => useSyncExternalStore(subscribe, () => get(active).draft, () => EMPTY);
const SERVER = blank(LOCAL);
/** The open video with where its saving stands. */
export const useOpenVideo = () => useSyncExternalStore(subscribe, () => get(active), () => SERVER);

// ── Saving ───────────────────────────────────────────────────────────────────

const pack = (v: Pick<Open, "name" | "draft">) => stable({ name: v.name.trim(), draft: v.draft });
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const running = new Map<string, Promise<void>>();
const stopped = (v: Open) => v.state === "conflict" || v.state === "gone";
/** Worth sending again as it is: the server was away, busy or broken. Anything else is an answer. */
const passing = (err: unknown) => !(err instanceof ApiError) || err.status === 0 || err.status === 429 || err.status >= 500;
const later = (key: string, ms: number) => { clearTimeout(timers.get(key)); timers.set(key, setTimeout(() => void save(key), ms)); };

function changed(key: string) {
  const v = get(key);
  // An untouched new video is not worth a place in the team's list.
  if (!v.onServer && isEmpty(v.draft) && !v.name.trim()) return;
  if (v.onServer && pack(v) === v.sent) { drop(COPY + key); if (!stopped(v)) put(key, { state: "saved", error: null, refused: false }); return; }
  write(COPY + key, { version: v.version, name: v.name, draft: v.draft, at: Date.now(), fresh: !v.onServer } satisfies Copy);
  if (stopped(v)) return;
  put(key, { state: "unsaved", refused: false });
  later(key, SAVE_AFTER_MS);
}

/** Send what is there now. One at a time for each video: a second call waits, and then sends what is left. */
export async function save(key = active): Promise<void> {
  clearTimeout(timers.get(key));
  while (running.has(key)) await running.get(key);
  const v = videos.get(key);
  if (!v || key === LOCAL || stopped(v)) return;
  const sending = pack(v);
  if (v.onServer && sending === v.sent) { drop(COPY + key); put(key, { state: "saved", error: null }); return; }
  const job = (async () => {
    put(key, { state: "saving" });
    const body = { name: v.name.trim(), meta: describe(v.draft), draft: v.draft };
    try {
      const { video, approval = null } = v.onServer ? await patch<Saved>(`${path}/${key}`, { version: v.version, ...body }) : await post<Saved>(path, { id: key, ...body });
      put(key, { onServer: true, version: video.version, sent: sending, by: video.created_by, approval, error: null, refused: false });
      const now = get(key);
      if (pack(now) === sending) { drop(COPY + key); put(key, { state: "saved" }); } else { put(key, { state: "unsaved" }); later(key, SAVE_AFTER_MS); }
    } catch (err) {
      if (err instanceof ApiError && err.code === "studio_video_conflict") {
        // It may be our own save, whose answer never arrived. Then there is nobody to disagree with.
        const theirs = await fetchVideo(key).catch(() => null);
        if (theirs && pack({ name: theirs.video.name, draft: theirs.draft }) === sending) { put(key, { version: theirs.video.version, sent: sending, approval: theirs.approval, state: "saved", error: null }); drop(COPY + key); }
        else put(key, { state: "conflict" });
      } else if (v.onServer && err instanceof ApiError && err.status === 404) put(key, { state: "gone" });
      else {
        put(key, { state: "unsaved", error: errorText(err, "Not saved"), refused: !passing(err) });
        if (passing(err)) later(key, RETRY_MS);
      }
    }
  })();
  running.set(key, job);
  try { await job; } finally { running.delete(key); }
}

async function fetchVideo(id: string) {
  const out = await api<Saved & { draft: unknown }>(`${path}/${id}`, { cache: "no-store" });
  return { video: out.video, draft: openDraft(out.draft), approval: out.approval ?? null };
}

// ── Opening ──────────────────────────────────────────────────────────────────

const show = (key: string) => { active = key; tell(); };
export const openLocal = () => show(LOCAL);
/** An empty video with an id of its own. It reaches the server with the first change. */
export function openNew(): string { const id = newId(); videos.set(id, blank(id)); show(id); return id; }

/** Opens a saved video. `keep` false throws away what this browser had and the server did not. */
export async function openVideo(id: string, keep = true): Promise<void> {
  const known = videos.get(id);
  // Still being worked on in this tab, such as a picture on its way: what is here is newer than the server's.
  if (keep && known && known.onServer && !stopped(known) && (running.has(id) || known.state === "unsaved" || pack(known) !== known.sent)) { show(id); return; }
  const mine = keep ? readCopy(id) : null;
  try {
    const { video, draft, approval } = await fetchVideo(id), sent = pack({ name: video.name, draft });
    const base: Open = { ...blank(id), draft, name: video.name, version: video.version, onServer: true, archived: !!video.archived_at, by: video.created_by, sent, approval, state: "saved" };
    if (mine && pack(mine) !== sent) {
      // Work this browser never got to save. Carry on from it, unless somebody else has saved since.
      const clash = mine.version !== video.version;
      videos.set(id, { ...base, draft: mine.draft, name: mine.name, state: clash ? "conflict" : "unsaved" });
      if (!clash) later(id, 0);
    } else { drop(COPY + id); videos.set(id, base); }
  } catch (err) {
    if (!(mine && err instanceof ApiError && err.status === 404)) throw err;
    // Deleted by somebody else, or never sent, while this browser still holds it.
    videos.set(id, { ...blank(id), draft: mine.draft, name: mine.name, version: mine.version, onServer: !mine.fresh, state: mine.fresh ? "unsaved" : "gone" });
    if (mine.fresh) later(id, 0);
  }
  show(id);
}

/** What is on screen, as a video of its own. The first one stays as the server has it. */
export async function saveAsCopy(key = active): Promise<string> {
  const v = get(key), id = newId(), name = v.name ? `${v.name.slice(0, 55)} copy` : "";
  videos.set(id, { ...blank(id), draft: copyDraft(v.draft), name });
  drop(COPY + key); videos.delete(key);
  show(id);
  changed(id);
  await save(id);
  return id;
}

// ── The list ─────────────────────────────────────────────────────────────────

export async function duplicateVideo(id: string): Promise<string> {
  const { video, draft } = await fetchVideo(id), copy = copyDraft(draft), next = newId();
  await post(path, { id: next, name: video.name ? `${video.name.slice(0, 55)} copy` : "", meta: describe(copy), draft: copy });
  return next;
}
export async function changeCard(id: string, change: { name?: string; archived?: boolean }) { videos.delete(id); await patch(`${path}/${id}`, change); }
export async function deleteVideo(id: string) { await del(`${path}/${id}`); videos.delete(id); drop(COPY + id); }

/** The video this browser made before videos were saved, or null when there is nothing in it. */
export const localVideo = (): VideoDraft | null => { const d = openDraft(parseDraft(read(LOCAL_KEY))); return isEmpty(d) ? null : d; };
export async function moveLocalVideo(): Promise<string> {
  const d = localVideo(), id = newId();
  if (!d) throw new Error("There is no video in this browser.");
  // Work the old way was followed by a server that may not know it any more. Its finished pictures are in the draft.
  const draft = { ...d, ownJob: null, previews: { ...d.previews, job: null } };
  await post(path, { id, name: "", meta: describe(draft), draft });
  drop(LOCAL_KEY); videos.delete(LOCAL); tell();
  return id;
}
/** New videos this browser never got to send, such as when the server was away. */
export async function sendUnsent(): Promise<number> {
  let keys: string[] = [];
  try { keys = Object.keys(localStorage).filter(k => k.startsWith(COPY)); } catch { return 0; }
  let n = 0;
  for (const k of keys) {
    const id = k.slice(COPY.length), c = readCopy(id);
    // One from the last few seconds may still be open in another tab.
    if (!c?.fresh || videos.has(id) || Date.now() - c.at < 10_000) continue;
    try { await post(path, { id, name: c.name, meta: describe(c.draft), draft: c.draft }); drop(k); n++; } catch { /* it stays here, and is tried next time */ }
  }
  return n;
}
