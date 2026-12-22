"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";

const ERRORS: Record<string, string> = {
  denied: "Sign-in was cancelled.",
  state: "That sign-in link expired. Please try again.",
  exchange: "Discord could not complete the sign-in. Please try again.",
  identity: "Discord did not return your account details. Please try again.",
  discord_unconfigured: "Discord sign-in is not set up on this server.",
  server: "The server is not set up correctly. Check SESSION_SECRET.",
};

/** Discord is the way in. The password form is the fallback, shown first only when Discord is not set up. */
export function LoginForm({ discord, password }: { discord: boolean; password: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const from = params.get("from") || "/dashboard";
  const oauthError = params.get("error");

  const [usePassword, setUsePassword] = useState(!discord && password);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = error || (oauthError ? ERRORS[oauthError] ?? "Sign-in failed. Please try again." : "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !value) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: value }) });
      if (res.ok) { router.push(from); router.refresh(); return; }
      const data = await res.json().catch(() => ({}));
      setError(data.error === "Invalid password" ? "That password is not right." : data.error || "Sign-in failed. Please try again.");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="auth-actions">
      <div>
        <h1>Sign in</h1>
        <p>{usePassword ? "Enter the team password." : "Use your Discord account to open the workspace."}</p>
      </div>

      {shown && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{shown}</span></div>}

      {!usePassword && discord && (
        <a className="btn btn-primary btn-lg btn-block" href={`/api/auth/discord?from=${encodeURIComponent(from)}`}>Sign in with Discord</a>
      )}

      {usePassword && (
        <form onSubmit={submit} className="auth-actions">
          <label className="field">
            <span className="field-label">Password</span>
            <input className="input" type="password" autoComplete="current-password" autoFocus value={value} onChange={e => setValue(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy || !value}>
            {busy ? <><Loader2 size={18} className="spin" /> Signing in</> : "Sign in"}
          </button>
        </form>
      )}

      {!discord && !password && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>No sign-in method is set up on this server.</span></div>}

      {discord && password && (
        <button type="button" className="link" onClick={() => { setUsePassword(v => !v); setError(""); }}>
          {usePassword ? "Sign in with Discord instead" : "Use the team password instead"}
        </button>
      )}
    </div>
  );
}
