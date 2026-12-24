"use client";
/**
 * Dashboard: where the image work stands, and the way into making more.
 * Every figure comes from GET /admin/studio/summary (the last 30 days of the
 * image library). A figure that could not be worked out shows "n/a", never a zero.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, RefreshCw } from "lucide-react";
import { TTL, useCached, useCachedUrl } from "@/app/lib/api";
import { listDrafts, type Draft, type StudioOptions } from "../studio/lib";
import { rowName } from "../studio/_components/list/BatchRow";
import StatusBadge from "../studio/_components/list/StatusBadge";
import { ago, type BatchList } from "../studio/batches";

interface Summary {
  days: number; made: number; waiting_review: number; approved: number; scored: number; pass_rate: number | null;
  recent: { id: string; image_url: string; prompt: string; created_at: string; verdict: string | null; score: number | null; score_verdict: string | null }[];
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** The team's newest batches. Read fresh each visit: they move while somebody is working. */
function RecentBatches() {
  const { data, loading, error } = useCached<BatchList>("/admin/studio/batches?sort=newest", 5_000);
  return (
    <section className="dash-section">
      <header><h3>Recent batches</h3><Link href="/studio" className="link">See all</Link></header>
      {loading && <div className="skeleton" style={{ height: 180 }} aria-busy="true" />}
      {error && !data && <div className="empty">The batches could not be loaded: {error}</div>}
      {data && data.batches.length === 0 && <div className="empty">No batches yet. The first one you make in Image Studio appears here.</div>}
      {data && data.batches.length > 0 && (
        <div className="draft-list">
          {data.batches.slice(0, 5).map(b => (
            <Link key={b.id} href={`/studio/${b.id}`} className="draft-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {b.thumbnails[0]?.url ? <img src={b.thumbnails[0].url} alt="" /> : <span />}
              <div className="grow"><strong>{rowName(b)}</strong><small>{[b.created_by, ago(b.created_at)].filter(Boolean).join(", ")}</small></div>
              <StatusBadge status={b.status} />
              <ArrowRight size={16} />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { data: options } = useCached<StudioOptions>("/admin/studio/options", TTL.options);
  const batches = !!options?.features?.batches;
  const { data, loading, refreshing, error, refresh } = useCached<Summary>("/admin/studio/summary", TTL.figures);
  const { data: me } = useCachedUrl<{ user: { username?: string; globalName?: string } | null }>("/api/auth/me", TTL.list);
  const name = me?.user?.globalName || me?.user?.username || "";
  const [drafts, setDrafts] = useState<Draft[]>([]);

  useEffect(() => {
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

      <section className="dash-stats" aria-label="The last 30 days" aria-busy={loading}>
        {loading ? Array.from({ length: 4 }, (_, i) => <div key={i} className="stat"><div className="skeleton" style={{ height: 30, width: 90, marginBottom: 10 }} /><div className="skeleton" style={{ height: 14, width: 140 }} /></div>) : (
          <>
            <div className="stat"><strong>{n(data?.made)}</strong><span>Images made</span><small>In the last 30 days</small></div>
            <div className="stat"><strong>{n(data?.waiting_review)}</strong><span>Waiting for review</span><small>Not yet approved or rejected</small></div>
            <div className="stat"><strong>{n(data?.approved)}</strong><span>Approved</span><small>By a person</small></div>
            <div className="stat" data-tip="How often the automatic check found the rebounder matched its reference photos."><strong>{data && data.pass_rate !== null ? `${data.pass_rate}%` : "n/a"}</strong><span>Product check passed</span><small>{data ? `Of ${n(data.scored)} images checked` : "Automatic check of the rebounder"}</small></div>
          </>
        )}
      </section>

      <section className="dash-section">
        <header><h3>Recent images</h3>
          <button type="button" className="link" onClick={refresh} disabled={refreshing}><RefreshCw size={14} className={refreshing ? "spin" : ""} /> {refreshing ? "Updating" : "Refresh"}</button>
        </header>
        {loading && <div className="gallery" aria-busy="true">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton" style={{ aspectRatio: "1" }} />)}</div>}
        {data && data.recent.length === 0 && <div className="empty">No images in the last 30 days. The first one you make appears here.</div>}
        {data && data.recent.length > 0 && (
          <div className="gallery">
            {data.recent.map(r => (
              <a key={r.id} className="shot" href={r.image_url} target="_blank" rel="noreferrer">
                <div className="shot-img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.image_url} alt="" loading="lazy" />
                  {r.score !== null && <span className={`badge ${r.score_verdict === "pass" ? "badge-ok" : "badge-warn"}`} data-tip="An automatic check of the rebounder against its reference photos, out of 100.">Product check {r.score}</span>}
                </div>
                <p>{r.prompt}</p>
              </a>
            ))}
          </div>
        )}
      </section>

      {batches ? <RecentBatches /> : <section className="dash-section">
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
      </section>}
    </>
  );
}
