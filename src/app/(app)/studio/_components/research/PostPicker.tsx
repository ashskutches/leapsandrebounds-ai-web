"use client";
/** The newest and most popular posts from the three brands, to pick up to five from. */
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Film, ImageOff, ImagePlus, RefreshCw, SearchX } from "lucide-react";
import { api, errorText } from "../../lib";
import { ago } from "../../batches";
import { BRANDS, MAX_PICKS, brandName, embedUrl, kindLabel, postKinds, type Brand, type Creative, type Pick, type NoPosts, type PostKind, type Posts, whyEmpty } from "../../research";
import { PickCount } from "./evidence";

const EMBED_WAIT_MS = 9_000;
const KINDS: { id: PostKind | ""; name: string }[] = [{ id: "", name: "All posts" }, { id: "image", name: "Images" }, { id: "video", name: "Videos" }];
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
  const [kind, setKind] = useState<PostKind | "">("");
  const [sort, setSort] = useState<"newest" | "popular" | "pinned">("newest");
  const [posts, setPosts] = useState<Posts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const target = useRef<Creative | null>(null);
  const types = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let dead = false;
    const q = new URLSearchParams({ sort, ...(brand ? { brand } : {}), ...(by ? { by } : {}) });
    api<Posts>(`/admin/studio/research/${runId}/posts?${q}`, { cache: "no-store" })
      .then(p => { if (!dead) { setPosts(p); setError(null); } }, err => { if (!dead) setError(errorText(err, "The posts could not be loaded.")); });
    return () => { dead = true; };
  }, [runId, brand, by, sort, turn]);

  const full = picks.length >= MAX_PICKS;
  const found = posts?.brands.flatMap(b => b.posts) ?? [];
  const countOf = (k: PostKind | "") => (k ? found.filter(c => postKinds(c).includes(k)).length : found.length);
  /** The button pressed goes away with the empty panel, so the keyboard is put on the filters. */
  const go = (to: NonNullable<NoPosts["action"]>["to"]) => {
    if (to === "everyone") setBy(""); else if (to === "newest") setSort("newest"); else setKind(to === "all" ? "" : to);
    types.current?.focus();
  };
  return (
    <div className="rp">
      <PickCount picks={picks}><strong>Pick up to {MAX_PICKS} posts and ads</strong> to shape the directions. This is optional.</PickCount>
      <div className="rp-filters">
        <div className="ic-chips" role="group" aria-label="Brand">
          <button type="button" className="chip" aria-pressed={!brand} onClick={() => setBrand("")}>All brands</button>
          {BRANDS.map(b => <button key={b.id} type="button" className="chip" aria-pressed={brand === b.id} onClick={() => setBrand(b.id)}>{b.name}</button>)}
        </div>
      </div>
      <div className="rp-filters">
        <div ref={types} tabIndex={-1} className="ic-chips" role="group" aria-label="Type of post">
          {KINDS.map(k => <button key={k.id} type="button" className="chip" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>{k.name}{posts && <span className="rp-n">{countOf(k.id)}</span>}</button>)}
        </div>
        <select className="input" aria-label="Posted by" value={by} onChange={e => setBy(e.target.value as "" | "creator")}><option value="">Brands and creators</option><option value="creator">Creators only</option></select>
        <select className="input" aria-label="Order" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="newest">Newest</option><option value="popular">Popular</option><option value="pinned">Pinned</option></select>
      </div>
      {error && <div className="notice notice-bad" role="alert"><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => setTurn(t => t + 1)}><RefreshCw size={15} /> Try again</button></div>}
      {!posts && !error && <div className="rp-grid" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 380 }} />)}</div>}
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async e => { const f = e.target.files?.[0], c = target.current; e.target.value = ""; if (f && c && await onScreenshot(c, f)) setTurn(t => t + 1); }} />
      {posts?.brands.map(b => {
        const shown = kind ? b.posts.filter(c => postKinds(c).includes(kind)) : b.posts;
        const none = shown.length ? null : whyEmpty(b, { kind, by, sort });
        const unsorted = kind && shown.length ? b.posts.filter(c => !postKinds(c).length).length : 0;
        const Icon = !kind || !b.posts.length ? SearchX : kind === "image" ? ImageOff : Film;
        return (
        <section key={b.id} aria-label={b.name}>
          <h4>{b.name} {b.account && <small>@{b.account}</small>}</h4>
          {none && (
            <div className="rp-none">
              <Icon size={22} aria-hidden />
              <div><strong>{none.title}</strong><p>{none.text}</p></div>
              {none.action ? <button type="button" className="btn btn-sm" onClick={() => go(none.action!.to)}>{none.action.label}</button>
                : b.account && <a className="btn btn-sm" href={`https://www.instagram.com/${b.account}/`} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Open on Instagram</a>}
            </div>
          )}
          {unsorted > 0 && <p className="ic-note">{unsorted} {unsorted === 1 ? "carousel is" : "carousels are"} left out, because the slides could not be read. <button type="button" className="link" onClick={() => go("all")}>Show all posts</button></p>}
          {shown.length > 0 && sort === "popular" && !b.has_counts && <p className="ic-note">{b.name}: no like counts could be read, showing newest first.</p>}
          {b.id === "bcan" && b.posts.length > 0 && <p className="ic-note">Only posts that show a rebounder. This account also sells other equipment.</p>}
          {shown.length > 0 && <ul className="rp-grid">
            {shown.map(c => {
              const on = picks.some(p => p.creative_id === c.id), url = embedUrl(c.permalink);
              const words = [firstLine(c.caption), c.picture_note].filter(Boolean).join(" ") || "This post has no words that could be read.";
              const who = c.published_by === "creator" ? c.author ?? "A creator" : brandName(c.competitor);
              return (
                <li key={c.id} className={`rp-card${on ? " is-on" : ""}`}>
                  <label>
                    <input type="checkbox" checked={on} disabled={!on && full} onChange={() => onToggle(c)} />
                    <span><strong>{who}</strong><small>{[kindLabel(c), c.reason, c.published_at ? ago(c.published_at) : null, c.note].filter((x, i, a) => x && a.indexOf(x) === i).join(", ")}</small></span>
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
          </ul>}
        </section>
        );
      })}
    </div>
  );
}
