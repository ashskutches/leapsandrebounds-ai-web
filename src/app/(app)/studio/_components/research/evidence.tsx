"use client";
/** The report's other tabs: what works, the ads, social media, the brands side by side, and where it all came from. */
import { useRef, useState } from "react";
import { ExternalLink, ImagePlus, Loader2 } from "lucide-react";
import Dialog from "@/components/Dialog";
import { ago } from "../../batches";
import { BRANDS, MAX_PICKS, brandName, plain, type Creative, type FullReport, type Pick, type Tally } from "../../research";

const ORIGIN: Record<Creative["origin"], string> = { website: "Website", instagram: "Instagram post", google_ads: "Google ad", youtube: "YouTube video", tiktok: "TikTok video", added_by_user: "Added screenshot" };
const PLATFORM: Record<string, string> = { instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok" };
const KIND: Record<string, string> = { instagram: "Instagram profile", google_ads: "Google ads page", web: "Web page", website: "Website", ours: "Website" };
const top = (t: Tally[] | undefined, n = 3) => (t ?? []).filter(x => x.value && x.value !== "none" && x.value !== "unknown").slice(0, n).map(x => `${plain(x.value)} (${x.count})`).join(", ") || "Not seen";
/** The picks are one list for the whole window, whichever tab they came from. */
export interface Picking { picks: Pick[]; onToggle: (c: Creative) => void }
export const shotName = (c: Creative) => (c.reading?.words.headline || c.caption || c.picture_note || c.quote || ORIGIN[c.origin]).slice(0, 50);
const shotWords = (c: Creative) => c.reading?.words.headline || c.caption || c.picture_note || c.quote || "No words";

/** One picture, to open or to pick. Nothing at all when there is no picture, or it does not load. */
function Shot({ c, onOpen, picks, onToggle }: { c: Creative; onOpen: () => void } & Picking) {
  const [broken, setBroken] = useState(false);
  if (!c.image_url || broken) return null;
  const on = picks.some(p => p.creative_id === c.id), full = !on && picks.length >= MAX_PICKS;
  return (
    <div className={`rg-tile${on ? " is-on" : ""}`}>
    <button type="button" className="rg-shot" onClick={onOpen} aria-label={`Open ${brandName(c.competitor)} ${ORIGIN[c.origin]}: ${shotName(c)}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.image_url} alt="" loading="lazy" onError={() => setBroken(true)} />
      <small><strong>{brandName(c.competitor)}</strong> {ORIGIN[c.origin]}</small>
    </button>
    <label title={full ? "Remove one to pick another" : undefined}><input type="checkbox" checked={on} disabled={full} onChange={() => onToggle(c)} aria-label={`Use ${brandName(c.competitor)} ${ORIGIN[c.origin]} as a reference: ${shotName(c)}`} /> {on ? "Picked" : "Use as reference"}</label>
    </div>
  );
}

/** One item, large, with what was read in it and a link to the original. */
export function Item({ c, onClose }: { c: Creative; onClose: () => void }) {
  const r = c.reading, link = c.permalink ?? c.page_url;
  const rows = r ? [
    ["Headline", r.words.headline], ["Button", r.words.cta], ["Place", plain(r.picture.setting)], ["People", plain(r.picture.people)], ["Mood", plain(r.picture.mood)], ["Light", plain(r.picture.light ?? "")],
    ["Text position", plain(r.layout.text_position)], ["Opens with", plain(r.message.hook)], ["Promise", r.message.promise], ["What catches the eye", r.stopping?.catches], ["What weakens it", r.stopping?.weakens],
  ].filter(([, v]) => v && v !== "none" && v !== "unknown") : [];
  return (
    <Dialog label={`${brandName(c.competitor)}, ${ORIGIN[c.origin]}`} onClose={onClose} className="rg-item">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {c.image_url && <img src={c.image_url} alt={c.picture_note ?? shotWords(c)} />}
      <div>
        <p>{c.published_by === "creator" ? `By a creator${c.author ? `, ${c.author}` : ""}. ` : ""}{c.reason ?? ""}</p>
        {c.caption && <p>{c.caption.slice(0, 600)}</p>}
        {rows.length > 0 && <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        {link && <a className="btn btn-sm" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Open the original</a>}
      </div>
    </Dialog>
  );
}

/** Posts whose picture we may not copy: what they say, to open. */
function PostNotes({ list, onOpen }: { list: Creative[]; onOpen: (c: Creative) => void }) {
  if (!list.length) return null;
  return (
    <div className="rg-notes">{list.slice(0, 6).map(c => (
      <button key={c.id} type="button" onClick={() => onOpen(c)}><small><strong>{brandName(c.competitor)}</strong> {ORIGIN[c.origin]}</small><span>{shotWords(c)}</span></button>
    ))}</div>
  );
}

/** How many are picked, the same on every tab. */
export const PickCount = ({ picks, children }: { picks: Pick[]; children: React.ReactNode }) => <div className="rp-head"><p>{children}</p><span className="tag" role="status">{picks.length} of {MAX_PICKS} picked</span></div>;

export function Patterns({ d, onOpen, picks, onToggle }: { d: FullReport; onOpen: (c: Creative) => void } & Picking) {
  const { report } = d;
  const items = (ids: string[]) => ids.map(id => d.creatives.find(c => c.id === id)).filter((c): c is Creative => !!c);
  if (!report) return <p className="ic-note">No report was written.</p>;
  return (
    <div className="rg">
      {report.patterns.length === 0 && <p className="ic-note">Too little was found this time to say what works. The posts and ads can still be looked at.</p>}
      {report.patterns.map(p => (
        <section key={p.key}>
          <h4>{p.title}</h4>
          <p>{p.what} {p.why}</p>
          <small>Seen in {p.count} of {p.of} items, from {p.brands.map(brandName).join(" and ")}</small>
          <div className="rg-row">{items(p.creative_ids).filter(c => c.image_url).slice(0, 8).map(c => <Shot key={c.id} c={c} onOpen={() => onOpen(c)} picks={picks} onToggle={onToggle} />)}</div>
          <PostNotes list={items(p.creative_ids).filter(c => !c.image_url)} onOpen={onOpen} />
        </section>
      ))}
      {report.all_do.length > 0 && <section><h4>What all three do</h4><p>Repeating these makes us look like everybody else.</p><ul>{report.all_do.map(x => <li key={x.key}>{x.text}</li>)}</ul></section>}
      {report.nobody.length > 0 && <section><h4>What nobody showed</h4><ul>{report.nobody.map(x => <li key={x.key}>{x.text}</li>)}</ul></section>}
      {report.ours && <section><h4>How we compare</h4><p>{report.ours}</p></section>}
    </div>
  );
}

export function Gallery({ d, onOpen, onAdd, adding, picks, onToggle }: Picking & { d: FullReport; onOpen: (c: Creative) => void; onAdd: (f: File, competitor: string) => void; adding: boolean }) {
  const [f, setF] = useState({ brand: "", origin: "", setting: "", hook: "" });
  const [who, setWho] = useState("other");
  const file = useRef<HTMLInputElement>(null);
  const items = d.creatives.filter(c => c.origin !== "instagram" && c.status !== "failed" && c.image_url);
  const list = items.filter(c => (!f.brand || c.competitor === f.brand) && (!f.origin || c.origin === f.origin) && (!f.setting || c.reading?.picture.setting === f.setting) && (!f.hook || c.reading?.message.hook === f.hook));
  const values = (get: (c: Creative) => string | undefined) => [...new Set(items.map(get).filter((v): v is string => !!v && v !== "none" && v !== "unknown"))].sort();
  const pick = (key: keyof typeof f, label: string, options: [string, string][]) => (
    <select className="input" aria-label={label} value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })}><option value="">{label}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
  );
  return (
    <div className="rg">
      <PickCount picks={picks}><strong>Pick up to {MAX_PICKS} posts and ads</strong> to shape the directions. This is optional.</PickCount>
      <div className="rp-filters">
        {pick("brand", "Any brand", values(c => c.competitor).map(v => [v, brandName(v)]))}
        {pick("origin", "Any format", values(c => c.origin).map(v => [v, ORIGIN[v as Creative["origin"]]]))}
        {pick("setting", "Any setting", values(c => c.reading?.picture.setting).map(v => [v, plain(v)]))}
        {pick("hook", "Any message", values(c => c.reading?.message.hook).map(v => [v, plain(v)]))}
      </div>
      {list.length === 0 ? <p className="ic-note">{items.length ? "Nothing matches those filters." : "No ad pictures could be read this time."}</p> : <div className="rg-grid">{list.map(c => <Shot key={c.id} c={c} onOpen={() => onOpen(c)} picks={picks} onToggle={onToggle} />)}</div>}
      <div className="rg-add">
        <select className="input" aria-label="Whose post or ad it is" value={who} onChange={e => setWho(e.target.value)}>{BRANDS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}<option value="other">Another brand</option></select>
        <button type="button" className="btn btn-sm" onClick={() => file.current?.click()} disabled={adding}>{adding ? <Loader2 size={15} className="spin" /> : <ImagePlus size={15} />} {adding ? "Reading it" : "Add a screenshot"}</button>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const x = e.target.files?.[0]; if (x) onAdd(x, who); e.target.value = ""; }} />
      </div>
    </div>
  );
}

export function Social({ d, adLinks }: { d: FullReport; adLinks: { id: string; name: string; ad_library_url: string | null }[] }) {
  return (
    <div className="rg">
      {BRANDS.map(b => {
        const s = d.report?.social[b.id], ads = d.report?.ads_listed[b.id], library = adLinks.find(x => x.id === b.id)?.ad_library_url;
        return (
          <section key={b.id}>
            <h4>{b.name}</h4>
            {!s || !s.seen ? <p className="ic-note">No posts could be read this time.</p> : (
              <dl className="rg-facts">
                <div><dt>Based on</dt><dd>{s.seen} posts and videos, {s.own} by the brand{s.followers ? `. ${s.followers.toLocaleString()} followers on Instagram` : ""}</dd></div>
                <div><dt>Where</dt><dd>{s.platforms.filter(p => p.seen).map(p => `${PLATFORM[p.platform] ?? plain(p.platform)} (${p.seen})`).join(", ")}</dd></div>
                <div><dt>Formats</dt><dd>{top(s.formats)}</dd></div>
                <div><dt>Topics</dt><dd>{top(s.topics, 4)}</dd></div>
                <div><dt>Tone</dt><dd>{top(s.tones)}</dd></div>
                {s.voice && <div><dt>Captions</dt><dd>About {s.voice.median_words} words. {s.voice.with_question} of {s.voice.captions} ask a question, {s.voice.with_emoji} use emoji.</dd></div>}
                {s.creators.length > 0 && <div><dt>Creators</dt><dd>{s.creators.map((c, i) => <span key={c.name}>{i > 0 && ", "}{c.link ? <a href={c.link} target="_blank" rel="noopener noreferrer">{c.name}</a> : c.name} ({c.count})</span>)}</dd></div>}
              </dl>
            )}
            {ads ? <p className="ic-note">Google lists about {ads} ads for {b.name}.</p> : null}
            {library && <a className="link" href={library} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> See its ads on Facebook and Instagram</a>}
          </section>
        );
      })}
      {d.run.limitations.length > 0 && <section><h4>What could not be seen</h4><ul>{d.run.limitations.map(l => <li key={l}>{l}</li>)}</ul></section>}
    </div>
  );
}

const ROWS = [["Settings", "settings"], ["People", "people"], ["Mood", "moods"], ["Opens with", "hooks"], ["Topics", "topics"], ["Where the text sits", "text_positions"]] as const;
export function Compare({ d }: { d: FullReport }) {
  const cols = [...BRANDS.map(b => b.id as string), "ours"], c = d.report?.compare ?? {};
  return (
    <div className="rg-table" tabIndex={0} role="region" aria-label="The brands side by side">
      <table>
        <thead><tr><th scope="col"><span className="sr-only">What</span></th>{cols.map(b => <th key={b} scope="col">{brandName(b)}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Items studied</th>{cols.map(b => <td key={b}>{c[b]?.items ?? 0}</td>)}</tr>
          {ROWS.map(([label, key]) => <tr key={key}><th scope="row">{label}</th>{cols.map(b => <td key={b}>{top(c[b]?.[key])}</td>)}</tr>)}
          <tr><th scope="row">Words on the image</th>{cols.map(b => <td key={b}>{c[b]?.median_words ?? "Not seen"}</td>)}</tr>
        </tbody>
      </table>
    </div>
  );
}

export function Sources({ d }: { d: FullReport }) {
  return (
    <ul className="rg-sources">
      {d.sources.map(s => (
        <li key={s.id}>
          <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title || s.url}</a>
          <small>{[brandName(s.competitor), KIND[s.kind] ?? plain(s.kind), s.fetched_at ? `read ${ago(s.fetched_at)}` : null, s.published_at ? `running or published since ${new Date(s.published_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}` : null, s.error ? "could not be read" : null].filter(Boolean).join(", ")}</small>
        </li>
      ))}
    </ul>
  );
}
