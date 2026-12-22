"use client";
/**
 * Dashboard: where the image work stands, and the way into making more.
 * Every figure comes from GET /admin/studio/summary (the last 30 days of the
 * image library). A figure that could not be worked out shows "n/a", never a zero.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight } from "lucide-react";
import { api } from "@/app/lib/api";
import { listDrafts, type Draft } from "../studio/lib";

interface Summary {
  days: number; made: number; waiting_review: number; approved: number; scored: number; pass_rate: number | null;
  recent: { id: string; image_url: string; prompt: string; created_at: string; verdict: string | null; score: number | null; score_verdict: string | null }[];
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function DashboardPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);

  useEffect(() => {
    api<Summary>("/admin/studio/summary").then(setData).catch(e => setError(e instanceof Error ? e.message : "Could not load"));
    fetch("/api/auth/me", { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).then(m => setName(m?.user?.globalName || m?.user?.username || "")).catch(() => null);
    // Drafts live in this browser, so they are read after the first render, not during it.
    void Promise.resolve().then(() => setDrafts(listDrafts()));
  }, []);

  const n = (v: number | null | undefined) => (v === null || v === undefined ? "n/a" : v.toLocaleString());

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{greeting()}{name ? `, ${name}` : ""}</h1>
          <p>Here is where the image work stands.</p>
        </div>
      </header>

      <section className="dash-hero">
        <div>
          <h2>Make an image or a post</h2>
          <p>Pick what you are making and press Quick create. The rebounder is copied from real product photos, so it always looks right.</p>
        </div>
        <Link href="/studio" className="btn btn-primary btn-lg">Open Image Studio <ArrowRight size={18} /></Link>
      </section>

      {error && <div className="notice notice-bad" role="alert" style={{ marginBottom: 24 }}><AlertCircle size={16} /><span>The figures could not be loaded: {error}</span></div>}

      <section className="dash-stats" aria-label="The last 30 days">
        <div className="stat"><strong>{data ? n(data.made) : "n/a"}</strong><span>Images made</span><small>In the last 30 days</small></div>
        <div className="stat"><strong>{data ? n(data.waiting_review) : "n/a"}</strong><span>Waiting for review</span><small>Not yet approved or rejected</small></div>
        <div className="stat"><strong>{data ? n(data.approved) : "n/a"}</strong><span>Approved</span><small>By a person</small></div>
        <div className="stat"><strong>{data && data.pass_rate !== null ? `${data.pass_rate}%` : "n/a"}</strong><span>Product check passed</span><small>{data ? `Of ${n(data.scored)} images checked` : "Automatic check of the rebounder"}</small></div>
      </section>

      <section className="dash-section">
        <header><h3>Recent images</h3><Link href="/studio" className="link">Make another <ArrowRight size={14} /></Link></header>
        {!data && !error && <div className="gallery">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton" style={{ aspectRatio: "1" }} />)}</div>}
        {data && data.recent.length === 0 && <div className="empty">No images in the last 30 days. The first one you make appears here.</div>}
        {data && data.recent.length > 0 && (
          <div className="gallery">
            {data.recent.map(r => (
              <a key={r.id} className="shot" href={r.image_url} target="_blank" rel="noreferrer">
                <div className="shot-img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.image_url} alt="" loading="lazy" />
                  {r.score !== null && <span className={`badge ${r.score_verdict === "pass" ? "badge-ok" : "badge-warn"}`}>Product check {r.score}</span>}
                </div>
                <p>{r.prompt}</p>
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="dash-section">
        <header><h3>Your drafts</h3><span className="muted">Saved in this browser</span></header>
        {drafts.length === 0 ? (
          <div className="empty">No drafts yet. Save one from any step in Image Studio.</div>
        ) : (
          <div className="draft-list">
            {drafts.slice(0, 5).map(d => (
              <Link key={d.id} href={`/studio?draft=${d.id}`} className="draft-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {d.thumb ? <img src={d.thumb} alt="" /> : <span />}
                <div className="grow"><strong>{d.name}</strong><small>Saved {new Date(d.savedAt).toLocaleString()} · step {d.state.step} of 7</small></div>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
