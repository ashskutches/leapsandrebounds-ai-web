"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Loader2, Lock, UserRound } from "lucide-react";
import { safePath } from "@/app/lib/safe-path";

const ERRORS: Record<string, string> = {
  denied: "Sign-in was cancelled.",
  state: "That sign-in link expired. Please try again.",
  exchange: "Discord could not complete the sign-in. Please try again.",
  identity: "Discord did not return your account details. Please try again.",
  discord_unconfigured: "Discord sign-in is not set up on this server.",
  server: "The server is not set up correctly. Check SESSION_SECRET.",
};

/** ID and password is the way in. Discord, when it is set up, is offered underneath. */
export function LoginForm({ discord, password }: { discord: boolean; password: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const from = safePath(params.get("from"));
  const oauthError = params.get("error");

  const [id, setId] = useState("");
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = error || (oauthError ? ERRORS[oauthError] ?? "Sign-in failed. Please try again." : "");
  const ready = id.trim().length >= 2 && value.length > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, password: value }) });
      if (res.ok) { router.push(from); router.refresh(); return; }
      const data = await res.json().catch(() => ({}));
      setError(res.status === 401 ? "That ID or password is not right." : data.error || "Sign-in failed. Please try again.");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="auth-actions">
      <div>
        <h1>Welcome back</h1>
        <p>Sign in to your AI workspace.</p>
      </div>

      {shown && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{shown}</span></div>}

      {password && (
        <form onSubmit={submit} className="auth-actions">
          <label className="field">
            <span className="field-label">ID</span>
            <span className="auth-in"><UserRound size={17} />
            <input className="input" type="text" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus maxLength={64}
              value={id} onChange={e => setId(e.target.value)} placeholder="Your ID or email" /></span>
          </label>
          <label className="field">
            <span className="field-label">Password</span>
            <span className="auth-pass auth-in"><Lock size={17} />
              <input className="input" type={show ? "text" : "password"} name="password" autoComplete="current-password" value={value} onChange={e => setValue(e.target.value)} />
              <button type="button" className="link" onClick={() => setShow(v => !v)} aria-pressed={show}>{show ? "Hide" : "Show"}</button>
            </span>
          </label>
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy || !ready}>
            {busy ? <><Loader2 size={18} className="spin" /> Signing in</> : "Sign in"}
          </button>
        </form>
      )}

      {!discord && !password && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>No sign-in method is set up on this server.</span></div>}

      {discord && (
        <>
          {password && <div className="auth-or"><span>or</span></div>}
          <a className={`btn btn-lg btn-block${password ? "" : " btn-primary"}`} href={`/api/auth/discord?from=${encodeURIComponent(from)}`}>Sign in with Discord</a>
        </>
      )}
    </div>
  );
}
