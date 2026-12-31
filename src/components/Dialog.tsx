"use client";
/**
 * The one dialog. Focus moves in and is kept in, returns to where it was, the
 * page behind does not scroll, and Escape closes the top dialog only. `unsaved`
 * makes closing ask first, so edits are not lost to a stray click.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const open: symbol[] = [];
/** How the page scrolled before the first dialog opened. */
let pageOverflow = "";
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, iframe, [tabindex]:not([tabindex="-1"])';

export default function Dialog({ label, title, onClose, children, footer, className = "", bodyClassName = "", variant = "modal", unsaved = false, intro, style }: {
  /** The dialog's name for a screen reader. */
  label: string;
  /** Shown in the header. A lightbox has none. */
  title?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Give a function to get the close that asks about unsaved changes first. */
  footer?: ReactNode | ((close: () => void) => ReactNode);
  className?: string;
  bodyClassName?: string;
  variant?: "modal" | "lightbox";
  /** True while closing would lose something typed here. */
  unsaved?: boolean;
  /** Between the header and the part that scrolls: steps, or tabs. */
  intro?: ReactNode;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  // Read before anything inside can take the focus.
  const [before] = useState(() => (typeof document === "undefined" ? null : document.activeElement as HTMLElement | null));
  const tryClose = useCallback(() => { if (unsaved) setAsking(true); else onClose(); }, [unsaved, onClose]);
  const closeRef = useRef(tryClose);
  useEffect(() => { closeRef.current = tryClose; }, [tryClose]);

  useEffect(() => {
    const me = Symbol();
    // Lock <html>, which is what scrolls. Locking <body> makes it a scroll box of its own, and the sticky sidebar jumps off screen.
    const page = document.documentElement;
    if (!open.length) pageOverflow = page.style.overflow;
    open.push(me);
    page.style.overflow = "hidden";
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (open.at(-1) !== me) return;
      if (e.key === "Escape") { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.getClientRects().length);
      const first = items[0], last = items.at(-1), at = document.activeElement;
      if (!first || !last) { e.preventDefault(); return; }
      if (!box.current.contains(at)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (at === first || at === box.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      open.splice(open.indexOf(me), 1);
      // Two can close together, in either order: the last one out gives the page back.
      if (!open.length) page.style.overflow = pageOverflow;
      if (before?.isConnected) before.focus();
    };
  }, [before]);

  if (typeof document === "undefined") return null;
  const lightbox = variant === "lightbox";
  return createPortal(
    <div ref={lightbox ? box : undefined} className={lightbox ? "lightbox" : "modal"} onClick={e => { if (e.target === e.currentTarget) tryClose(); }}
      {...(lightbox ? { role: "dialog", "aria-modal": true, "aria-label": label, tabIndex: -1 } : {})}>
      {lightbox ? <>
        <button type="button" className="icon-btn lightbox-x" onClick={tryClose} aria-label="Close"><X size={20} /></button>
        {children}
      </> : (
        <div ref={box} className={`modal-box ${className}`} style={style} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
          <header className="modal-head"><h3>{title ?? label}</h3><button type="button" className="icon-btn" onClick={tryClose} aria-label="Close"><X size={18} /></button></header>
          {intro}
          <div className={`modal-body ${bodyClassName}`}>{children}</div>
          {asking && (
            <div className="notice dlg-ask" role="alert">
              <span>Close without keeping your changes?</span>
              <button type="button" className="btn btn-sm" onClick={() => setAsking(false)}>Keep editing</button>
              <button type="button" className="btn btn-sm" onClick={onClose}>Discard changes</button>
            </div>
          )}
          {footer && <footer className="modal-foot">{typeof footer === "function" ? footer(tryClose) : footer}</footer>}
        </div>
      )}
    </div>, document.body);
}

/** A yes or no question, for something that cannot be undone. */
export function Confirm({ title, body, action, cancel = "Cancel", onConfirm, onClose, busy = false }: {
  title: string; body: string; action: string; cancel?: string; onConfirm: () => void; onClose: () => void; busy?: boolean;
}) {
  return (
    <Dialog label={title} onClose={onClose} className="dlg-confirm" footer={<>
      <span className="grow" />
      <button type="button" className="btn" onClick={onClose}>{cancel}</button>
      <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>{action}</button>
    </>}><p>{body}</p></Dialog>
  );
}
