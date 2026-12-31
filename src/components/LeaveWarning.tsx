"use client";
/**
 * The one warning before a refresh or leaving while something is being generated.
 * It is shown once, by the app's frame. A screen only says what it is making:
 * `useGenerating` while something is true, `whileGenerating` around a request.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Confirm } from "./Dialog";

const NAMES = { video: "video", images: "images", avatar: "avatar", prompt: "prompt" };
export type Generating = keyof typeof NAMES;

const active = new Map<symbol, Generating>(), watching = new Set<() => void>();
const tell = () => watching.forEach(f => f());
function begin(what: Generating) {
  const id = Symbol();
  active.set(id, what); tell();
  return () => { active.delete(id); tell(); };
}

/** Warns for as long as `on` is true and the screen is open. */
export function useGenerating(what: Generating, on: boolean) {
  useEffect(() => (on ? begin(what) : undefined), [what, on]);
}
/** Warns until the request is answered, also when the dialog that sent it is closed. */
export async function whileGenerating<T>(what: Generating, call: () => Promise<T>): Promise<T> {
  const end = begin(what);
  try { return await call(); } finally { end(); }
}

const subscribe = (f: () => void) => { watching.add(f); return () => { watching.delete(f); }; };
const current = () => active.values().next().value ?? null;

export default function LeaveWarning() {
  const router = useRouter();
  const what = useSyncExternalStore(subscribe, current, () => null);
  /** Where the person wants to go. No address is a refresh. */
  const [asking, setAsking] = useState<{ what: Generating; to?: URL } | null>(null);
  const sure = useRef(false);

  useEffect(() => {
    if (!what) return;
    // The browser's own refresh button and closing the tab: only the browser's own question can be shown there.
    // Not for a video: the server goes on with it, and the page finds it again.
    const onUnload = (e: BeforeUnloadEvent) => { if (!sure.current && [...active.values()].some(w => w !== "video")) e.preventDefault(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "F5" && !((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "r")) return;
      e.preventDefault(); setAsking({ what });
    };
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const to = new URL(link.href);
      if (!to.protocol.startsWith("http") || (to.origin === window.location.origin && to.pathname === window.location.pathname)) return;
      e.preventDefault(); e.stopPropagation(); setAsking({ what, to });
    };
    window.addEventListener("beforeunload", onUnload); window.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", onUnload); window.removeEventListener("keydown", onKey); document.removeEventListener("click", onClick, true); };
  }, [what]);

  if (!asking) return null;
  const { to } = asking, name = NAMES[asking.what];
  const go = () => {
    setAsking(null);
    if (to?.origin === window.location.origin) { router.push(to.pathname + to.search + to.hash); return; }
    sure.current = true; // Already answered here, so the browser does not ask again.
    if (to) window.location.assign(to); else window.location.reload();
  };
  return <Confirm title={to ? "Leave this page?" : "Refresh this page?"} cancel="Stay on page" action={to ? "Leave anyway" : "Refresh anyway"} onClose={() => setAsking(null)} onConfirm={go}
    body={`Your ${name} ${asking.what === "images" ? "are" : "is"} still being generated. ${to ? "Leaving" : "Refreshing"} now may interrupt or affect ${asking.what === "images" ? "them" : "it"}.`} />;
}
