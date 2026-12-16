"use client";
import React, { useState } from "react";

const MONO = "'Montserrat', sans-serif";

const INPUT: React.CSSProperties = {
    padding: "12px 16px",
    background: "var(--bg-base)",
    border: "1px solid rgba(233,141,32,0.2)",
    borderRadius: 8,
    color: "var(--text-primary)",
    fontSize: 14,
    outline: "none",
    fontFamily: MONO,
};

export function AgencyLoginForm({ configured }: { configured: boolean }) {
    const [name, setName] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (loading) return;
        setLoading(true);
        setError("");
        try {
            const res = await fetch("/api/auth/agency", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, password }),
            });
            if (res.ok) {
                // A hard navigation, so the sidebar and every server component read
                // the new cookie rather than a cached guest render.
                window.location.href = "/marketing/facebook";
                return;
            }
            const data = await res.json().catch(() => ({}));
            setError(data.error || "Sign in failed");
        } catch {
            setError("Something went wrong. Try again.");
        }
        setLoading(false);
    }

    return (
        <div style={{
            width: "100%",
            maxWidth: 380,
            padding: "36px 40px 40px",
            background: "var(--bg-sidebar)",
            borderRadius: 20,
            border: "1px solid rgba(233,141,32,0.18)",
            textAlign: "center",
            boxShadow: "0 24px 64px rgba(0,0,0,0.55), 0 1px 0 rgba(233,141,32,0.12) inset",
            backdropFilter: "blur(20px)",
            position: "relative",
        }}>
            <div style={{ marginBottom: 24 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src="/lrb-wordmark.png"
                    alt="leapsandrebounds.ai"
                    style={{ width: "100%", borderRadius: 10, border: "1px solid rgba(233,141,32,0.15)" }}
                />
            </div>

            <h1 style={{ fontSize: 18, fontWeight: 700, marginBottom: 6, color: "var(--text-primary)", fontFamily: MONO }}>
                Facebook Ads
            </h1>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 28, fontFamily: MONO }}>
                Agency sign in
            </p>

            {error && (
                <div style={{ color: "var(--brand-red)", fontSize: 12, fontWeight: 500, marginBottom: 18, lineHeight: 1.5 }}>
                    {error}
                </div>
            )}

            {configured ? (
                <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <input
                        type="text"
                        placeholder="Your name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoFocus
                        autoComplete="name"
                        maxLength={40}
                        style={INPUT}
                    />
                    <input
                        type="password"
                        placeholder="Agency password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        style={INPUT}
                    />
                    <button
                        type="submit"
                        disabled={loading || name.trim().length < 2 || !password}
                        style={{
                            padding: "12px",
                            background: loading ? "var(--bg-elevated)" : "var(--brand-orange)",
                            color: "white",
                            border: "none",
                            borderRadius: 8,
                            fontSize: 13,
                            fontWeight: 700,
                            letterSpacing: "0.06em",
                            textTransform: "uppercase",
                            cursor: loading ? "default" : "pointer",
                            fontFamily: MONO,
                            boxShadow: loading ? "none" : "0 4px 16px rgba(233,141,32,0.35)",
                        }}
                    >
                        {loading ? "Signing in..." : "Sign in"}
                    </button>
                    <p style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.6, fontFamily: MONO, margin: 0 }}>
                        Your name is shown on the ads you make and the picks you vote on.
                    </p>
                </form>
            ) : (
                <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6, fontFamily: MONO }}>
                    Agency access is not set up yet.
                </div>
            )}

            <a
                href="/login"
                style={{
                    display: "inline-block", marginTop: 22,
                    fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em",
                    color: "var(--text-muted)", textDecoration: "none", opacity: 0.65, fontFamily: MONO,
                }}
            >
                Team sign in
            </a>
        </div>
    );
}
