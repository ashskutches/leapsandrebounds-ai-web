"use client";
/**
 * Connect platforms: the keys each social platform needs, and whether they work.
 *
 * The form is built from the fields the API lists for a platform, so a new platform
 * needs no change here. A platform the API lists no fields for shows "Coming soon".
 *
 * A saved key never comes back to the browser. What is typed lives in this form's
 * state only, never in the cache, and is dropped as soon as the form closes.
 * Only admins can change anything; the proxy enforces that, this only hides the buttons.
 */
import React, { useState } from "react";
import { AlertCircle, ArrowLeft, Check, Copy, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { siFacebook, siGoogle, siInstagram, siPinterest, siThreads, siTiktok, siX, siYoutube } from "simple-icons";
import Dialog, { Confirm } from "@/components/Dialog";
import { TTL, api, errorText, post, put, useCachedUrl } from "@/app/lib/api";

interface Field { id: string; label: string; hint: string; secret: boolean; format?: string }
export interface Connection { account_name: string; status: "connected" | "limited" | "needs_reconnect"; note: string | null; expires_at: string | null; checked_at: string; saved_at: string; saved_by: string | null }
export interface Platform { id: string; label: string; enabled: boolean; linked: boolean | null; setup?: { fields: Field[]; help: string; sign_in?: { label: string; needs: string[] } | null } | null; connection?: Connection | null }
export interface Platforms { platforms: Platform[]; publisher: { configured: boolean; reachable: boolean }; saving?: { ready: boolean; note: string | null } }

const LOGOS: Record<string, { path: string; hex: string }> = {
  instagram: siInstagram, facebook: siFacebook, tiktok: siTiktok, youtube: siYoutube, pinterest: siPinterest, twitter: siX, threads: siThreads,
};
export function PlatformLogo({ id, size = 20 }: { id: string; size?: number }) {
  const logo = LOGOS[id];
  if (!logo) return <span className="cp-logo-text" style={{ width: size, height: size, fontSize: size * 0.56 }} aria-hidden="true">in</span>;
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={`#${logo.hex}`}><path d={logo.path} /></svg>;
}

const STATES = {
  connected: { label: "Connected", cls: "badge-ok" },
  limited: { label: "Connected, posting limited", cls: "badge-warn" },
  needs_reconnect: { label: "Needs reconnecting", cls: "badge-bad" },
} as const;
/** One platform's state in a word or two, for the dialog and the new campaign form. */
export function platformState(p: Platform): { label: string; cls: string } {
  if (p.connection) return STATES[p.connection.status];
  return p.setup ? { label: "Not connected", cls: "" } : { label: "Coming soon", cls: "" };
}
export const isConnected = (p: Platform) => !!p.connection && p.connection.status !== "needs_reconnect";

/** A sign-in the person has just come back from, finished by the page. */
export interface SignedIn { busy: boolean; ok?: string; error?: string }
/** Where a platform's own sign-in sends the person back to. */
const returnAddress = () => `${window.location.origin}/campaigns`;

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const DOTS = "••••••••••••";

export default function ConnectPlatforms({ data, signedIn, onReload, onChange, onClose }: {
  data: Platforms | null;
  signedIn: SignedIn | null;
  onReload: () => Promise<void>;
  onChange: (id: string, connection: Connection | null) => void;
  onClose: () => void;
}) {
  const { data: me } = useCachedUrl<{ role: string | null }>("/api/auth/me", TTL.list);
  const admin = me?.role === "admin";
  const [editing, setEditing] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  /** Typing every key instead of signing in with the platform. */
  const [byHand, setByHand] = useState(false);
  const [copied, setCopied] = useState(false);
  /** What came back from the sign-in shows until something else is done here. */
  const [fresh, setFresh] = useState(true);

  const find = (id: string | null) => data?.platforms.find(p => p.id === id);
  const form = find(editing), saved = !!form?.connection;
  const signIn = byHand ? null : form?.setup?.sign_in ?? null;
  const fields = form?.setup?.fields.filter(f => !signIn || signIn.needs.includes(f.id)) ?? [];
  const path = (id: string) => `/admin/campaigns/connections/${id}`;
  const show = (id: string | null) => { setEditing(id); setValues({}); setError(null); setDone(null); setByHand(false); setCopied(false); setFresh(false); };
  const typed = Object.values(values).some(v => v.trim());
  // A field left blank keeps its saved value, so an edit needs only one.
  // Signing in again needs none.
  const ready = saved ? typed || !!signIn : fields.every(f => values[f.id]?.trim());

  const act = async (key: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(key); setError(null); setDone(null); setFresh(false);
    try { await fn(); } catch (err) { setError(errorText(err, "That did not work. Try again.")); }
    setBusy("");
  };
  const save = () => act("save", async () => {
    const p = form!;
    const { connection } = await put<{ connection: Connection }>(path(p.id), { values });
    onChange(p.id, connection); show(null);
    setDone(`${p.label} is connected as ${connection.account_name}.`);
  });
  const goSignIn = () => act("signin", async () => {
    const { url } = await post<{ url: string }>(`${path(form!.id)}/signin`, { values, redirect_uri: returnAddress() });
    if (!url.startsWith("https://accounts.google.com/")) throw new Error("The sign-in address was not Google's, so it was not opened.");
    window.location.assign(url);
    await new Promise(() => undefined); // stay busy until the browser has left
  });
  const check = () => act("check", async () => {
    const failed: string[] = [];
    if (admin && data?.saving?.ready) {
      await Promise.all(data.platforms.filter(p => p.connection).map(async p => {
        try { onChange(p.id, (await post<{ connection: Connection }>(`${path(p.id)}/check`, {})).connection); } catch (err) { failed.push(errorText(err, `${p.label} could not be checked.`)); }
      }));
    }
    await onReload();
    if (failed.length) throw new Error(failed.join(" "));
  });
  const remove = (p: Platform) => act("remove", async () => {
    try { await api(path(p.id), { method: "DELETE" }); } finally { setRemoving(null); }
    onChange(p.id, null); setDone(`${p.label} was disconnected and its saved keys were deleted.`);
  });

  const problem = error && <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{error}</span></div>;

  if (form?.setup) {
    return (
      <Dialog key="form" label={`${saved ? "Edit" : "Connect"} ${form.label}`} className="cp-modal is-narrow" bodyClassName="cp-form" unsaved={typed} onClose={onClose} footer={<>
        <button type="button" className="btn" disabled={!!busy} onClick={() => show(null)}><ArrowLeft size={16} /> {saved ? "Cancel" : "Back"}</button>
        <span className="grow" />
        <button type="submit" form="cp-keys" className="btn btn-primary" disabled={!ready || !!busy}>
          {signIn ? <>{busy === "signin" ? <Loader2 size={16} className="spin" /> : <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d={siGoogle.path} /></svg>} {signIn.label}</> : busy === "save" ? <><Loader2 size={16} className="spin" /> Checking with {form.label}…</> : "Save and connect"}
        </button>
      </>}>
        <div className="cp-key-head"><PlatformLogo id={form.id} size={26} /><p className="cp-lead">{form.setup.help}</p></div>
        {problem}
        <form id="cp-keys" className="cp-keys" autoComplete="off" onSubmit={e => { e.preventDefault(); if (ready) void (signIn ? goSignIn() : save()); }}>
          {fields.map((f, i) => (
            <label key={f.id} className="ic-label">{f.label}
              <input className="input" type={f.secret ? "password" : "text"} autoFocus={i === 0} autoComplete={f.secret ? "new-password" : "off"} data-1p-ignore data-lpignore="true" spellCheck={false}
                inputMode={f.format === "digits" ? "numeric" : undefined} disabled={!!busy} placeholder={saved ? DOTS : undefined} aria-label={f.label} aria-describedby={`cp-hint-${f.id}`}
                value={values[f.id] ?? ""} onChange={e => setValues(v => ({ ...v, [f.id]: e.target.value }))} />
              <small id={`cp-hint-${f.id}`}>{f.hint}{saved && " Leave blank to keep the saved one."}</small>
            </label>
          ))}
        </form>
        {signIn && (
          <div className="cp-return">
            <p className="cp-hint">Add this address to the OAuth client&apos;s authorised redirect URIs in Google Cloud, or Google will refuse the sign-in:</p>
            <div><code>{returnAddress()}</code>
              <button type="button" className="btn btn-sm" onClick={() => void navigator.clipboard.writeText(returnAddress()).then(() => setCopied(true), () => setError("The address could not be copied. Select it and copy it yourself."))}>{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}</button></div>
            <p className="cp-hint">Then sign in with the Google account that owns the channel, and tick both YouTube permissions.</p>
          </div>
        )}
        {form.setup.sign_in && <button type="button" className="link" disabled={!!busy} onClick={() => { setByHand(!byHand); setError(null); }}>{byHand ? `${form.setup.sign_in.label} instead` : "I already have a refresh token"}</button>}
        <p className="cp-hint">Keys are checked with {form.label} before they are saved, then encrypted. Nobody can see them again, here or anywhere in the app.</p>
      </Dialog>
    );
  }

  const gone = find(removing);
  // The ones that can be connected come first.
  const listed = [...(data?.platforms ?? [])].sort((x, y) => Number(!!y.setup) - Number(!!x.setup));
  return (
    <>
      <Dialog key="list" label="Connect platforms" className="cp-modal" bodyClassName="cp-form" onClose={onClose} footer={<>
        <button type="button" className="btn" disabled={!!busy} onClick={() => void check()}><RefreshCw size={16} className={busy === "check" ? "spin" : ""} /> {busy === "check" ? "Checking…" : "Check again"}</button>
        <span className="grow" />
        <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
      </>}>
        <p className="cp-lead">Connect your company&apos;s social accounts. {admin ? "Connecting does not post anything." : "Only an admin can add or change them."}</p>
        {problem}
        {fresh && signedIn?.busy && <div className="notice" role="status"><Loader2 size={14} className="spin" /><span>Finishing your sign-in…</span></div>}
        {fresh && signedIn?.ok && <div className="notice notice-ok" role="status"><Check size={14} /><span>{signedIn.ok}</span></div>}
        {fresh && signedIn?.error && <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{signedIn.error}</span></div>}
        {done && <div className="notice notice-ok" role="status"><Check size={14} /><span>{done}</span></div>}
        {data?.saving?.note && <div className="notice notice-bad"><AlertCircle size={14} /><span>{data.saving.note}</span></div>}
        <ul className="cp-connect">
          {listed.map(p => {
            const state = platformState(p), c = p.connection;
            return (
              <li key={p.id} data-platform={p.id}>
                <PlatformLogo id={p.id} size={26} />
                <div>
                  <strong>{p.label}</strong>
                  {c && <small>{c.account_name} · keys {DOTS}</small>}
                  {c && <small>Saved{c.saved_by ? ` by ${c.saved_by}` : ""} on {day(c.saved_at)}{c.expires_at ? `. Expires ${day(c.expires_at)}` : ""}</small>}
                  {c?.note && <small className="cp-note">{c.note}</small>}
                  {p.linked && <small>Linked at Upload-Post</small>}
                </div>
                <span className={`badge ${state.cls}`}>{isConnected(p) && <Check size={12} />}{state.label}</span>
                {admin && p.setup && data?.saving?.ready && (c
                  ? <button type="button" className="btn btn-sm" disabled={!!busy} aria-label={`Edit ${p.label}`} onClick={() => show(p.id)}>Edit</button>
                  : <button type="button" className="btn btn-sm" disabled={!!busy} aria-label={`Connect ${p.label}`} onClick={() => show(p.id)}>Connect</button>)}
                {admin && c && <button type="button" className="btn btn-sm" disabled={!!busy} aria-label={`Remove ${p.label}`} onClick={() => setRemoving(p.id)}>Remove</button>}
              </li>
            );
          })}
          {!data && [0, 1, 2].map(i => <li key={i}><div className="skeleton" style={{ height: 36, flex: 1 }} /></li>)}
        </ul>
        <p className="cp-hint">Accounts linked at the publishing service are managed there. <a href="https://app.upload-post.com" target="_blank" rel="noreferrer">Open Upload-Post <ExternalLink size={12} /></a></p>
      </Dialog>
      {gone && <Confirm title={`Disconnect ${gone.label}?`} body="Its saved keys are deleted. To connect it again, someone has to enter them again." action="Disconnect" busy={busy === "remove"} onConfirm={() => void remove(gone)} onClose={() => setRemoving(null)} />}
    </>
  );
}
