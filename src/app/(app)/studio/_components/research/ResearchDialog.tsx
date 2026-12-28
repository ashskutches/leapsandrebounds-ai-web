"use client";
/**
 * The report on the left, what to do with it on the right. Three directions are
 * written for this batch, from the whole report or from the posts and ads picked, and
 * one of them is applied. Nothing here changes the batch until Apply.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, RefreshCw, Sparkles, X } from "lucide-react";
import Dialog, { Confirm } from "@/components/Dialog";
import { api, errorText, post, type StudioOptions } from "../../lib";
import { ago, type Brief, type ResearchWords } from "../../batches";
import { BORROW, TEXT_MAX, applyDirection, brandName, isEdited, mayFill, picksKey, toggleBorrow, togglePick, withoutCodes, type Creative, type Direction, type Form, type FullReport, type Pick } from "../../research";
import type { ResearchHandle } from "../../_hooks/useResearch";
import { LayoutSketch } from "../workspace/bits";
import PostPicker from "./PostPicker";
import { COVER_NAME, type Merge } from "./ResearchField";
import { Compare, Gallery, Item, Patterns, Social, Sources, shotName } from "./evidence";

const TABS = [["posts", "Recent posts"], ["works", "What works"], ["ads", "Ads"], ["social", "Social media"], ["compare", "Compare"], ["sources", "Sources"]] as const;
const KIND = { proven: "Close to what works", fresh: "A fresh angle", bold: "Bolder" };
type Draft = { text: string; words: ResearchWords | null };
/** Everything done in this window for one report. */
export interface Kept { picks: Pick[]; known: Record<string, Creative>; found: { list: Direction[]; taste: string; key: string } | null; chosen: string | null; edits: Record<string, Draft> }

export default function ResearchDialog({ runId, r, form, brief, options, startLayout, keep, onApply, onClose }: {
  runId: string; r: ResearchHandle; form: Form; brief: Brief; options: StudioOptions; startLayout: string; keep: Map<string, Kept>; onApply: (next: Form) => void; onClose: () => void;
}) {
  const kept = form.research?.run_id === runId ? form.research : null;
  /** As it was left, if it was closed without applying. */
  const [left] = useState(() => keep.get(runId));
  const [tab, setTab] = useState<typeof TABS[number][0]>("posts");
  const [side, setSide] = useState<"see" | "use">("see"); // phones show one at a time
  const [d, setD] = useState<FullReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [item, setItem] = useState<Creative | null>(null);
  const [picks, setPicks] = useState<Pick[]>(left?.picks ?? kept?.picked ?? []);
  /** The picked posts themselves, which the report may not hold. */
  const [known, setKnown] = useState<Record<string, Creative>>(left?.known ?? {});
  const [found, setFound] = useState(left?.found ?? null);
  // Busy from the start: opening looks for directions written before.
  const [writing, setWriting] = useState(!left?.found);
  const [dirError, setDirError] = useState<string | null>(null);
  const [chosen, setChosen] = useState(left?.chosen ?? null);
  const [edits, setEdits] = useState<Record<string, Draft>>(left?.edits ?? {});
  useEffect(() => { keep.set(runId, { picks, known, found, chosen, edits }); }, [keep, runId, picks, known, found, chosen, edits]);
  const [asking, setAsking] = useState<"" | "apply" | "write">("");
  const [writeFresh, setWriteFresh] = useState(false);
  const [preview, setPreview] = useState<{ key: string; merge: Merge } | null>(null);
  const isPost = form.s.mode === "post";
  const key = picksKey(picks);

  const load = useCallback(async () => {
    try { setD(await api<FullReport>(`/admin/studio/research/${runId}`, { cache: "no-store" })); setError(null); }
    catch (err) { setError(errorText(err, "The research could not be opened.")); }
  }, [runId]);

  /** `saved` asks only for directions already written, which costs nothing. */
  const write = async (again = false, saved = false) => {
    setWriting(true); setDirError(null);
    try {
      const out = await post<{ directions: Direction[] | null; shared_taste: string }>(`/admin/studio/research/${runId}/directions`, { brief, picked: picks, again, saved_only: saved });
      if (out.directions) { setFound({ list: out.directions, taste: out.shared_taste, key }); setEdits({}); setChosen(out.directions[0]?.id ?? null); }
    } catch (err) { setDirError(errorText(err, "The directions could not be written.")); }
    setWriting(false);
  };
  // On opening, only what was written before for the same question. New ones are written when asked for.
  const begun = useRef(false);
  useEffect(() => {
    const t = setTimeout(() => { if (begun.current) return; begun.current = true; void load(); if (!left?.found) void write(false, true); }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const direction = found?.list.find(x => x.id === chosen) ?? null;
  const draft = useMemo<Draft | null>(() => (direction ? edits[direction.id] ?? { text: direction.text, words: direction.words } : null), [direction, edits]);
  const edit = (p: Partial<Draft>) => { if (direction && draft) setEdits(e => ({ ...e, [direction.id]: { ...draft, ...p } })); };
  const word = (k: keyof ResearchWords, v: string) => { if (draft?.words) edit({ words: { ...draft.words, [k]: v } }); };
  const next = useMemo(() => (direction && draft ? applyDirection(form, { runId, direction, text: draft.text, words: draft.words, picked: picks, startLayout }) : null), [direction, draft, form, runId, picks, startLayout]);

  // What it will change, worked out by the same function that will make the picture.
  const ask = next ? JSON.stringify({ brief: { ...brief, layout: next.s.layout }, research: next.research }) : "";
  useEffect(() => {
    if (!ask) return;
    let dead = false;
    const t = setTimeout(() => { post<Merge>("/admin/studio/batches/preview", JSON.parse(ask)).then(merge => { if (!dead) setPreview({ key: ask, merge }); }, () => { /* the list is only a help */ }); }, 500);
    return () => { dead = true; clearTimeout(t); };
  }, [ask]);
  const merge = preview?.key === ask ? preview.merge : null;
  const layoutName = (id: string) => options.layouts.find(l => l.id === id)?.label ?? id;
  const layoutBox = (id: string | undefined) => options.layouts.find(l => l.id === id)?.textBox ?? null;

  const apply = () => { if (next) onApply(next); };
  const tryApply = () => (isEdited(form.research) ? setAsking("apply") : apply());
  const tryWrite = (again: boolean) => { if (Object.keys(edits).length) { setWriteFresh(again); setAsking("write"); } else void write(again); };
  const toggle = (c: Creative) => { setKnown(k => ({ ...k, [c.id]: c })); setPicks(p => togglePick(p, c.id)); };
  const findPost = (id: string) => known[id] ?? d?.creatives.find(c => c.id === id);
  const plainly = (t: string) => withoutCodes(t, [...Object.values(known), ...(d?.creatives ?? [])]);
  const added = (c: Creative) => { setD(x => (x ? { ...x, creatives: [c, ...x.creatives.filter(y => y.id !== c.id)] } : x)); void load(); };
  const stale = !!found && found.key !== key;
  const run = d?.run;

  return (
    <Dialog label="Competitor research" className="rd-box" bodyClassName="rx" onClose={onClose}
      title={<>Competitor research {run && <small>Researched {ago(run.finished_at ?? run.created_at)}{run.requested_by ? ` by ${run.requested_by}` : ""}. Studied {d!.counts.studied} posts, ads and pages.</small>}</>}
      intro={<div className="rx-switch" role="group" aria-label="Show"><button type="button" className="chip" aria-pressed={side === "see"} onClick={() => setSide("see")}>The research</button><button type="button" className="chip" aria-pressed={side === "use"} onClick={() => setSide("use")}>Use it{picks.length ? ` (${picks.length} picked)` : ""}</button></div>}
      footer={<><span className="grow rx-note">{direction && stale ? "You changed your picks. Update the directions to use them." : ""}</span><button type="button" className="btn" onClick={onClose}>Close</button><button type="button" className="btn btn-primary" onClick={tryApply} disabled={!next || writing}>Apply to batch</button></>}>
      <section className={`rx-see${side === "see" ? " is-on" : ""}`} aria-label="The research">
        <div className="rx-tabs" role="tablist" aria-label="Research" onKeyDown={e => {
          const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          const i = (TABS.findIndex(t => t[0] === tab) + step + TABS.length) % TABS.length;
          setTab(TABS[i]![0]); document.getElementById(`rx-${TABS[i]![0]}`)?.focus();
        }}>
          {TABS.map(([id, label]) => <button key={id} id={`rx-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="rx-panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label}</button>)}
        </div>
        <div id="rx-panel" className="rx-panel" role="tabpanel" aria-labelledby={`rx-${tab}`}>
          {r.error && <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{r.error}</span><button type="button" onClick={() => r.setError(null)} aria-label="Dismiss"><X size={16} /></button></div>}
          {tab === "posts" ? <PostPicker runId={runId} picks={picks} onToggle={toggle} adding={r.busy === "add"} onScreenshot={async (c, f) => { const out = await r.addScreenshot(runId, f, { creative_id: c.id }); if (out) added(out); return out; }} />
            : error ? <div className="notice notice-bad" role="alert"><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => void load()}><RefreshCw size={15} /> Try again</button></div>
            : !d ? <div className="skeleton" style={{ height: 320 }} aria-busy="true" />
            : tab === "works" ? <Patterns d={d} onOpen={setItem} picks={picks} onToggle={toggle} />
            : tab === "ads" ? <Gallery d={d} onOpen={setItem} picks={picks} onToggle={toggle} adding={r.busy === "add"} onAdd={(f, competitor) => void r.addScreenshot(runId, f, { competitor }).then(c => { if (c) added(c); })} />
            : tab === "social" ? <Social d={d} adLinks={r.latest?.brands ?? []} />
            : tab === "compare" ? <Compare d={d} /> : <Sources d={d} />}
        </div>
      </section>

      <section className={`rx-use${side === "use" ? " is-on" : ""}`} aria-label="Use this in your batch">
        <h4>Use this in your batch</h4>
        {picks.length > 0 && (
          <ul className="rx-picks" aria-label="Picked posts and ads">
            {picks.map(p => {
              const c = findPost(p.creative_id), name = c ? `${c.published_by === "creator" ? c.author ?? "Creator" : brandName(c.competitor)}: ${c.image_url ? shotName(c) : (c.caption ?? c.picture_note ?? "post").slice(0, 50)}` : "A picked post";
              return (
                <li key={p.creative_id}>
                  <header>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {c?.image_url && <img src={c.image_url} alt="" />}
                    <span>{name}</span><button type="button" className="icon-btn" aria-label={`Remove ${name}`} onClick={() => setPicks(x => togglePick(x, p.creative_id))}><X size={15} /></button></header>
                  <div className="ic-chips" role="group" aria-label="What to borrow">{BORROW.map(b => <button key={b} type="button" className="chip" aria-pressed={p.borrow.includes(b)} onClick={() => setPicks(x => toggleBorrow(x, p.creative_id, b))}>{b.charAt(0).toUpperCase() + b.slice(1)}</button>)}</div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="rx-write">
          <p>{found?.taste && !stale ? plainly(found.taste) : picks.length ? "" : "Three directions from the whole report. Pick posts or ads to steer them."}</p>
          {!writing && <button type="button" className={`btn btn-sm${stale || !found ? " btn-primary" : ""}`} onClick={() => tryWrite(!!found && !stale && !dirError)} >{found || dirError ? <RefreshCw size={15} /> : <Sparkles size={15} />} {stale ? "Update directions" : dirError ? "Try again" : found ? "More directions" : "Write directions"}</button>}
        </div>
        {dirError && <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{dirError}</span></div>}
        <span className="sr-only" role="status">{writing ? "Writing directions" : found ? `${found.list.length} directions ready` : ""}</span>
        {writing && <div aria-busy="true" className="rx-cards">{[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 96 }} />)}</div>}
        {!writing && found && (
          <div className="rx-cards" role="radiogroup" aria-label="Directions">
            {found.list.map(x => (
              <label key={x.id} className="rx-card">
                <input type="radio" name="direction" checked={chosen === x.id} onChange={() => setChosen(x.id)} />
                <LayoutSketch box={layoutBox(x.words?.layout)} />
                <span><small>{KIND[x.kind]}</small><strong>{plainly(x.idea)}</strong><span>{plainly(x.why)}</span></span>
              </label>
            ))}
          </div>
        )}
        {!writing && direction && draft && (
          <div className="rx-edit">
            {direction.based_on.length > 0 && <p className="ic-note">Based on {direction.based_on.map((id, i) => { const c = findPost(id); return c ? <span key={id}>{i > 0 && ", "}<button type="button" className="link" onClick={() => setItem(c)}>{brandName(c.competitor)} {c.origin === "google_ads" ? "ad" : "post"}</button></span> : null; })}</p>}
            <div className="field"><label className="field-label" htmlFor="rx-text">Picture</label><textarea id="rx-text" className="input" rows={5} maxLength={TEXT_MAX} value={draft.text} onChange={e => edit({ text: e.target.value })} /><small className="field-hint">{draft.text.length} of {TEXT_MAX}</small></div>
            {isPost && draft.words && (
              <>
                {([["headline", "Headline", 60], ["subline", "Supporting line", 110], ["cta", "Button", 30], ["caption_style", "Caption style", 300]] as const).map(([k, label, max]) => (
                  <div key={k} className="field"><label className="field-label" htmlFor={`rx-w-${k}`}>{label}</label><input id={`rx-w-${k}`} className="input" maxLength={max} value={draft.words![k]} onChange={e => word(k, e.target.value)} /></div>
                ))}
                <div className="field"><label className="field-label" htmlFor="rx-w-layout">Text position</label><select id="rx-w-layout" className="input" value={draft.words.layout} onChange={e => word("layout", e.target.value)}><option value="">Leave it as it is</option>{options.layouts.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}</select></div>
              </>
            )}
            {direction.format_note && <p className="ic-note">{direction.format_note}</p>}
            {next && (
              <div className="rx-changes">
                <strong>What it will change</strong>
                <ul>
                  {!merge && <li>Working it out</li>}
                  {merge?.replaced.map(c => <li key={c}>Research will decide {COVER_NAME[c]}.</li>)}
                  {merge?.conflicts.map(c => <li key={c.field}>You already chose {COVER_NAME[c.field]}, so yours is kept. You can switch it afterwards.</li>)}
                  {merge && !merge.replaced.length && !merge.conflicts.length && <li>It adds to your picture prompt and replaces nothing.</li>}
                  {next.s.layout !== form.s.layout && <li>Text: {layoutName(form.s.layout).toLowerCase()} to {layoutName(next.s.layout).toLowerCase()}.</li>}
                  {isPost && draft.words && (["headline", "subline", "cta"] as const).some(k => draft.words![k] && !mayFill(form.s, k)) && <li>Words you typed yourself are kept. The suggestions appear beside them.</li>}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
      {item && <Item c={item} onClose={() => setItem(null)} />}
      {asking === "write" && <Confirm title="Replace the directions you edited?" body="New directions take the place of these, with the changes you made to them." action="Replace them" onClose={() => setAsking("")} onConfirm={() => { setAsking(""); void write(writeFresh); }} />}
      {asking === "apply" && <Confirm title="Replace your edited research text?" body="You changed the research direction in this batch. Applying this one replaces it." action="Replace it" onClose={() => setAsking("")} onConfirm={() => { setAsking(""); apply(); }} />}
    </Dialog>
  );
}
