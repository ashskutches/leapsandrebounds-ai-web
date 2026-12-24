"use client";
/** The newest and most popular posts from the three brands, to pick up to five from. */
import { useEffect, useRef, useState } from "react";
import { ExternalLink, ImagePlus, RefreshCw } from "lucide-react";
import { api, errorText } from "../../lib";
import { ago } from "../../batches";
import { BRANDS, MAX_PICKS, brandName, embedUrl, type Brand, type Creative, type Pick, type Posts } from "../../research";
import { PickCount } from "./evidence";

const EMBED_WAIT_MS = 9_000;
const firstLine = (t: string | null) => { const l = (t ?? "").split("\n").find(x => x.trim())?.trim() ?? ""; return l.length > 130 ? `${l.slice(0, 129).trimEnd()}…` : l; };

/** Instagram's own embed. It says when it has drawn; if it never does, the post is blocked or gone and the words take its place. */
function Embed({ url, title, fallback }: { url: string; title: string; fallback: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState<"wait" | "ok" | "blocked">("wait");
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    const t = setTimeout(() => setState(s => (s === "ok" ? s : "blocked")), EMBED_WAIT_MS);
    const heard = (e: MessageEvent) => { if (e.origin === "https://www.instagram.com" && e.source === frame.current?.contentWindow && /MEASURE|MOUNTED/.test(String(e.data))) { clearTimeout(t); setState("ok"); } };
    window.addEventListener("message", heard);
    return () => { clearTimeout(t); window.removeEventListener("message", heard); };
  }, [near]);
  return (
    <div ref={box} className="rp-embed">
      {near && state !== "blocked" && <iframe ref={frame} src={url} title={title} sandbox="allow-scripts allow-same-origin allow-popups" referrerPolicy="no-referrer" tabIndex={-1} style={{ visibility: state === "ok" ? "visible" : "hidden" }} />}
      {state === "wait" && <div className="skeleton" />}
      {state === "blocked" && <p className="rp-words">{fallback}</p>}
    </div>
  );
}

export default function PostPicker({ runId, picks, onToggle, onScreenshot, adding }: { runId: string; picks: Pick[]; onToggle: (c: Creative) => void; onScreenshot: (c: Creative, f: File) => Promise<Creative | null>; adding: boolean }) {
  const [brand, setBrand] = useState<Brand | "">("");
  const [by, setBy] = useState<"" | "creator">("");
  const [sort, setSort] = useState<"newest" | "popular" | "pinned">("newest");
  const [posts, setPosts] = useState<Posts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const target = useRef<Creative | null>(null);

  useEffect(() => {
    let dead = false;
    const q = new URLSearchParams({ sort, ...(brand ? { brand } : {}), ...(by ? { by } : {}) });
    api<Posts>(`/admin/studio/research/${runId}/posts?${q}`, { cache: "no-store" })
      .then(p => { if (!dead) { setPosts(p); setError(null); } }, err => { if (!dead) setError(errorText(err, "The posts could not be loaded.")); });
    return () => { dead = true; };
  }, [runId, brand, by, sort, turn]);

  const full = picks.length >= MAX_PICKS;
  return (
    <div className="rp">
      <PickCount picks={picks}><strong>Pick up to {MAX_PICKS} posts and ads</strong> to shape the directions. This is optional.</PickCount>
      <div className="rp-filters">
        <div className="ic-chips" role="group" aria-label="Brand">
          <button type="button" className="chip" aria-pressed={!brand} onClick={() => setBrand("")}>All brands</button>
          {BRANDS.map(b => <button key={b.id} type="button" className="chip" aria-pressed={brand === b.id} onClick={() => setBrand(b.id)}>{b.name}</button>)}
        </div>
        <select className="input" aria-label="Posted by" value={by} onChange={e => setBy(e.target.value as "" | "creator")}><option value="">Brands and creators</option><option value="creator">Creators only</option></select>
        <select className="input" aria-label="Order" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="newest">Newest</option><option value="popular">Popular</option><option value="pinned">Pinned</option></select>
      </div>
      {error && <div className="notice notice-bad" role="alert"><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => setTurn(t => t + 1)}><RefreshCw size={15} /> Try again</button></div>}
      {!posts && !error && <div className="rp-grid" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 380 }} />)}</div>}
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async e => { const f = e.target.files?.[0], c = target.current; e.target.value = ""; if (f && c && await onScreenshot(c, f)) setTurn(t => t + 1); }} />
      {posts?.brands.map(b => (
        <section key={b.id} aria-label={b.name}>
          <h4>{b.name} {b.account && <small>@{b.account}</small>}</h4>
          {b.posts.length === 0 && <p className="ic-note">{by ? `No creator posts about ${b.name} were found.` : `No posts could be read for ${b.name} this time.`}</p>}
          {b.posts.length > 0 && sort === "popular" && !b.has_counts && <p className="ic-note">{b.name}: no like counts could be read, showing newest first.</p>}
          {b.id === "bcan" && b.posts.length > 0 && <p className="ic-note">Only posts that show a rebounder. This account also sells other equipment.</p>}
          <ul className="rp-grid">
            {b.posts.map(c => {
              const on = picks.some(p => p.creative_id === c.id), url = embedUrl(c.permalink);
              const words = [firstLine(c.caption), c.picture_note].filter(Boolean).join(" ") || "This post has no words that could be read.";
              const who = c.published_by === "creator" ? c.author ?? "A creator" : brandName(c.competitor);
              return (
                <li key={c.id} className={`rp-card${on ? " is-on" : ""}`}>
                  <label>
                    <input type="checkbox" checked={on} disabled={!on && full} onChange={() => onToggle(c)} />
                    <span><strong>{who}</strong><small>{[c.reason, c.published_at ? ago(c.published_at) : null, c.note].filter((x, i, a) => x && a.indexOf(x) === i).join(", ")}</small></span>
                  </label>
                  {!on && full && <small className="rp-full">Remove one to pick another</small>}
                  {c.image_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={c.image_url} alt={c.picture_note ?? firstLine(c.caption)} loading="lazy" />
                    : url ? <Embed url={url} title={`Post by ${who}`} fallback={words} /> : <p className="rp-words">{words}</p>}
                  <p className="rp-caption">{firstLine(c.caption) || c.picture_note}</p>
                  <div className="ic-inline">
                    {c.permalink && <a className="link" href={c.permalink} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open on Instagram</a>}
                    {!c.image_url && <button type="button" className="link" disabled={adding} data-tip="The picture itself cannot be read from Instagram. A screenshot lets it be studied." onClick={() => { target.current = c; file.current?.click(); }}><ImagePlus size={14} /> Add a screenshot</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
