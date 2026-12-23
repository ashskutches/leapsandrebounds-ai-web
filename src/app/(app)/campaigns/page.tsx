"use client";
/**
 * Campaigns: a named run of posts around one subject.
 *
 * Create one in four short steps, and its posts are made in the background:
 * a plan of angles, then for each an image, the copy and a confidence score.
 * Every post then waits here for a person to approve or reject it. Nothing is
 * posted from this page.
 *
 * "Connect platforms" shows which social accounts are linked at the publishing
 * service, read live. Linking an account happens there, not here.
 */
import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, ExternalLink, Film, ImageIcon, Loader2, Plug, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { siFacebook, siInstagram, siPinterest, siThreads, siTiktok, siX, siYoutube } from "simple-icons";
import { TTL, api, cached, post, remember } from "@/app/lib/api";

type PostStatus = "queued" | "making" | "ready" | "approved" | "rejected" | "failed";
interface CampaignPost { id: string; angle: string; status: PostStatus; image_url?: string; copy?: { title: string; description: string; hashtags: string[] }; confidence?: number; product_check?: number | null; error?: string }
interface Campaign { id: string; name: string; description: string; about: string; kind: "image" | "video"; placement: string; platforms: string[]; status: "draft" | "running" | "review" | "done" | "failed"; note?: string; created_at: string; posts: CampaignPost[] }
interface Platform { id: string; label: string; enabled: boolean; linked: boolean | null }
interface Platforms { platforms: Platform[]; publisher: { configured: boolean; reachable: boolean } }
interface Options { goals: { id: string; label: string; hint: string }[]; audiences: { id: string; label: string; hint: string }[]; placements: { id: string; label: string; hint: string; size: string }[] }
interface RefSet { id: string; name: string; image_count: number }

const LOGOS: Record<string, { path: string; hex: string }> = {
  instagram: siInstagram, facebook: siFacebook, tiktok: siTiktok, youtube: siYoutube, pinterest: siPinterest, twitter: siX, threads: siThreads,
};

function PlatformLogo({ id, size = 20 }: { id: string; size?: number }) {
  const logo = LOGOS[id];
  if (!logo) return <span className="cp-logo-text" style={{ width: size, height: size, fontSize: size * 0.56 }} aria-hidden="true">in</span>;
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={`#${logo.hex}`}><path d={logo.path} /></svg>;
}

const STATUS: Record<Campaign["status"], { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "" },
  running: { label: "Making posts", cls: "badge-warn" },
  review: { label: "Ready for review", cls: "badge-warn" },
  done: { label: "Reviewed", cls: "badge-ok" },
  failed: { label: "Stopped", cls: "badge-bad" },
};
const STEPS = ["Basics", "Subject", "Content", "Platforms"];
const EMPTY = { name: "", description: "", about: "", goal: "lifestyle", audience: "", kind: "image" as "image" | "video", placement: "instagram_feed", count: 3, reference_set_id: "", platforms: [] as string[] };

const linkState = (p: Platform) => (p.linked === true ? "Connected" : p.linked === false ? "Not connected" : "Not checked");

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [platforms, setPlatforms] = useState<Platforms | null>(null);
  const [options, setOptions] = useState<Options | null>(null);
  const [sets, setSets] = useState<RefSet[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState("");

  // Read through the cache: coming back to this page asks the API for nothing. `force` is for the
  // checks made while posts are still being made.
  const load = useCallback(async (force = false) => {
    try { setCampaigns((await cached<{ campaigns: Campaign[] }>("/admin/campaigns", TTL.list, { force })).campaigns); setError(null); }
    catch (err) { setError(err instanceof Error ? err.message : "Campaigns could not be loaded"); setCampaigns(c => c ?? []); }
  }, []);
  /** Change the list on screen and in the cache together. */
  const update = (change: (list: Campaign[]) => Campaign[]) => setCampaigns(list => {
    const next = change(list ?? []);
    remember("/admin/campaigns", { campaigns: next });
    return next;
  });
  const loadPlatforms = useCallback(async (force = false) => {
    try { setPlatforms(await cached<Platforms>("/admin/campaigns/platforms", TTL.figures, { force })); } catch { /* the panel says it could not check */ }
  }, []);

  useEffect(() => {
    // After the first render, not during it.
    void Promise.resolve().then(() => { void load(); void loadPlatforms(); });
    void cached<Options>("/admin/studio/options", TTL.static).then(o => { setOptions(o); setForm(f => ({ ...f, audience: f.audience || o.audiences[0]?.id || "" })); }).catch(() => undefined);
    void cached<{ sets: RefSet[] }>("/admin/studio/reference-sets", TTL.list).then(r => { const usable = r.sets.filter(x => x.image_count > 0); setSets(usable); setForm(f => ({ ...f, reference_set_id: f.reference_set_id || usable[0]?.id || "" })); }).catch(() => undefined);
  }, [load, loadPlatforms]);

  // While posts are being made, look again every few seconds.
  const anyRunning = !!campaigns?.some(c => c.status === "running");
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(() => { void load(true); }, 5000);
    return () => clearInterval(t);
  }, [anyRunning, load]);

  const replace = (c: Campaign) => update(list => list.map(x => (x.id === c.id ? c : x)));
  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setError(null);
    try { await fn(); } catch (err) { setError(err instanceof Error ? err.message : "That did not work. Try again."); }
    setBusy("");
  };

  const stepProblem = (n: number): string | null => {
    if (n === 0 && form.name.trim().length < 3) return "Give the campaign a name.";
    if (n === 1 && form.about.trim().length < 10) return "Say what the campaign is about, in a sentence or two.";
    if (n === 3 && form.platforms.length === 0) return "Choose at least one platform.";
    return null;
  };
  const create = () => act("create", async () => {
    const out = await post<{ campaign: Campaign }>("/admin/campaigns", form);
    update(list => [out.campaign, ...list]);
    setOpenId(out.campaign.id); setCreating(false); setStep(0); setForm(f => ({ ...EMPTY, audience: f.audience, reference_set_id: f.reference_set_id }));
  });
  const review = (c: Campaign, p: CampaignPost, status: "approved" | "rejected" | "ready") => act(p.id, async () => {
    replace((await post<{ campaign: Campaign }>(`/admin/campaigns/${c.id}/posts/${p.id}`, { status })).campaign);
  });
  const resume = (c: Campaign) => act(c.id, async () => { replace((await post<{ campaign: Campaign }>(`/admin/campaigns/${c.id}/run`, {})).campaign); });
  const remove = (c: Campaign) => act(c.id, async () => {
    await api(`/admin/campaigns/${c.id}`, { method: "DELETE" });
    update(list => list.filter(x => x.id !== c.id)); setOpenId(null);
  });

  const linkedCount = platforms?.platforms.filter(p => p.linked).length ?? 0;
  const canPick = (p: Platform) => p.enabled; // a campaign can be planned for a platform before its account is linked: nothing is posted from here

  return (
    <div className="cp">
      <header className="page-head">
        <div>
          <h1>Campaigns</h1>
          <p>Describe a campaign once and its posts are made for you in the background. Each one waits here for your approval.</p>
        </div>
        <div className="ic-head-actions">
          <button type="button" className="btn" onClick={() => { setConnecting(true); void loadPlatforms(); }}>
            <Plug size={16} /> Connect platforms{platforms ? <span className="cp-count">{linkedCount}</span> : null}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => { setCreating(true); setStep(0); }}><Plus size={16} /> New campaign</button>
        </div>
      </header>

      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={14} /><span>{error}</span><button type="button" onClick={() => setError(null)} aria-label="Dismiss"><X size={16} /></button></div>}

      {campaigns === null ? (
        <div className="cp-list" aria-busy="true">{[0, 1].map(i => <div key={i} className="skeleton" style={{ height: 132, borderRadius: 18 }} />)}</div>
      ) : campaigns.length === 0 ? (
        <div className="empty cp-empty">
          <strong>No campaigns yet</strong>
          <p>A campaign is a set of posts around one subject, such as a New Year push or a product launch. Name it, say what it is about, and the posts are written and pictured for you.</p>
          <button type="button" className="btn btn-primary" onClick={() => { setCreating(true); setStep(0); }}><Plus size={16} /> Create your first campaign</button>
        </div>
      ) : (
        <div className="cp-list">
          {campaigns.map(c => {
            const made = c.posts.filter(p => p.image_url).length;
            const approved = c.posts.filter(p => p.status === "approved").length;
            const open = openId === c.id;
            return (
              <article key={c.id} className={`cp-card${open ? " is-open" : ""}`}>
                <button type="button" className="cp-card-head" onClick={() => setOpenId(open ? null : c.id)} aria-expanded={open}>
                  <div className="cp-thumbs">
                    {c.posts.slice(0, 3).map(p => p.image_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img key={p.id} src={p.image_url} alt="" loading="lazy" />
                      : <span key={p.id}>{p.status === "making" ? <Loader2 size={16} className="spin" /> : <ImageIcon size={16} />}</span>)}
                  </div>
                  <div className="cp-card-text">
                    <strong>{c.name}</strong>
                    <p>{c.about}</p>
                    <div className="cp-meta">
                      <span className={`badge ${STATUS[c.status].cls}`}>{c.status === "running" && <Loader2 size={12} className="spin" />}{STATUS[c.status].label}</span>
                      <span>{made} of {c.posts.length} made</span>
                      {approved > 0 && <span>{approved} approved</span>}
                      <span className="cp-logos">{c.platforms.map(p => <PlatformLogo key={p} id={p} size={16} />)}</span>
                    </div>
                  </div>
                </button>

                {open && (
                  <div className="cp-detail">
                    {c.note && <div className="notice notice-bad"><AlertCircle size={14} /><span>{c.note}</span></div>}
                    <div className="cp-posts">
                      {c.posts.map((p, i) => (
                        <div key={p.id} className="cp-post" data-status={p.status}>
                          <div className="cp-post-img">
                            {p.image_url
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <img src={p.image_url} alt={p.copy?.title ?? `Post ${i + 1}`} loading="lazy" />
                              : <span>{p.status === "failed" ? <AlertCircle size={20} /> : p.status === "making" ? <Loader2 size={20} className="spin" /> : <ImageIcon size={20} />}<small>{p.status === "failed" ? "Could not be made" : p.status === "making" ? "Making this one now" : "Waiting its turn"}</small></span>}
                            {p.status === "approved" && <b className="cp-flag is-ok"><Check size={13} /> Approved</b>}
                            {p.status === "rejected" && <b className="cp-flag">Rejected</b>}
                          </div>
                          <div className="cp-post-body">
                            <strong>{p.copy?.title ?? (p.angle || `Post ${i + 1}`)}</strong>
                            {p.copy ? <p>{p.copy.description}</p> : p.error ? <p className="cp-err">{p.error}</p> : p.angle ? <p>{p.angle}</p> : <p>Planning this post.</p>}
                            {p.image_url && (
                              <div className="cp-scores">
                                {p.confidence !== undefined && <span className="tag" data-tip="How likely this is to earn attention, judged from the image and the words together.">Confidence {p.confidence}</span>}
                                {typeof p.product_check === "number" && <span className="tag" data-tip="How closely the rebounder matches its reference photos.">Product check {p.product_check}</span>}
                              </div>
                            )}
                            {p.image_url && (
                              <div className="cp-post-actions">
                                {p.status === "ready" ? (
                                  <>
                                    <button type="button" className="btn btn-sm btn-primary" disabled={busy === p.id} onClick={() => void review(c, p, "approved")}><Check size={15} /> Approve</button>
                                    <button type="button" className="btn btn-sm" disabled={busy === p.id} onClick={() => void review(c, p, "rejected")}>Reject</button>
                                  </>
                                ) : (
                                  <button type="button" className="link" disabled={busy === p.id} onClick={() => void review(c, p, "ready")}>Change decision</button>
                                )}
                                <a className="link" href={p.image_url} target="_blank" rel="noreferrer">Open image <ExternalLink size={13} /></a>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <footer className="cp-detail-foot">
                      <small>Approved posts are kept here, ready to schedule. Nothing is posted automatically.</small>
                      <span className="grow" />
                      {(c.status === "failed" || c.posts.some(p => p.status === "failed")) && c.status !== "running" && (
                        <button type="button" className="btn btn-sm" disabled={busy === c.id} onClick={() => void resume(c)}><RefreshCw size={15} /> Resume</button>
                      )}
                      <button type="button" className="btn btn-sm" disabled={busy === c.id || c.status === "running"} onClick={() => void remove(c)} data-tip="Removes the campaign. Its images stay in the library."><Trash2 size={15} /> Delete</button>
                    </footer>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* ── New campaign ──────────────────────────────────────────────────── */}
      {creating && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="New campaign" onClick={() => setCreating(false)}>
          <div className="modal-box cp-modal" onClick={e => e.stopPropagation()}>
            <header className="modal-head"><h3>New campaign</h3><button type="button" className="icon-btn" onClick={() => setCreating(false)} aria-label="Close"><X size={18} /></button></header>
            <ol className="cp-steps" aria-label="Steps">
              {STEPS.map((label, i) => (
                <li key={label} className={i === step ? "is-current" : i < step ? "is-done" : ""} aria-current={i === step ? "step" : undefined}>
                  <span>{i < step ? <Check size={13} /> : i + 1}</span>{label}
                </li>
              ))}
            </ol>
            <div className="modal-body cp-form">
              {step === 0 && (
                <>
                  <div className="cp-q"><h4>What is this campaign called?</h4><p>A short name the team will recognise.</p></div>
                  <label className="ic-label">Campaign name<input className="input" autoFocus value={form.name} maxLength={80} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. New Year reset" /></label>
                  <label className="ic-label">Description <small>Optional</small><textarea className="input" rows={3} value={form.description} maxLength={400} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="A line or two for the team: why this campaign, and when it runs." /></label>
                </>
              )}
              {step === 1 && (
                <>
                  <div className="cp-q"><h4>What is it about?</h4><p>The posts are planned from this, so say it the way you would brief a colleague.</p></div>
                  <label className="ic-label">The subject<textarea className="input" rows={4} autoFocus value={form.about} maxLength={600} onChange={e => setForm({ ...form, about: e.target.value })} placeholder="e.g. Starting the year with ten minutes of bouncing a day at home. Real homes, busy mornings, no gym." /></label>
                  <div className="ic-label">Goal<div className="ic-chips">{options?.goals.map(g => <button key={g.id} type="button" className="chip" aria-pressed={form.goal === g.id} title={g.hint} onClick={() => setForm({ ...form, goal: g.id })}>{g.label}</button>)}</div></div>
                  <div className="ic-label">Audience<div className="ic-chips">{options?.audiences.map(a => <button key={a.id} type="button" className="chip" aria-pressed={form.audience === a.id} title={a.hint} onClick={() => setForm({ ...form, audience: a.id })}>{a.label}</button>)}</div></div>
                </>
              )}
              {step === 2 && (
                <>
                  <div className="cp-q"><h4>What should be made?</h4><p>Each post gets its own picture, copy and confidence score.</p></div>
                  <div className="cp-kinds">
                    <button type="button" aria-pressed={form.kind === "image"} onClick={() => setForm({ ...form, kind: "image" })}><ImageIcon size={22} /><strong>Images</strong><small>A photo with the post copy. About a minute each.</small></button>
                    <button type="button" aria-pressed={false} disabled data-tip="Video is made by a separate tool in Version 1 and is not wired into Version 2 yet."><Film size={22} /><strong>Videos <span className="tag">Coming soon</span></strong><small>Short clips. Not available here yet.</small></button>
                  </div>
                  <div className="ic-label">Shape<div className="ic-chips">{options?.placements.map(p => <button key={p.id} type="button" className="chip" aria-pressed={form.placement === p.id} title={p.hint} onClick={() => setForm({ ...form, placement: p.id })}>{p.label}</button>)}</div></div>
                  <div className="cp-row">
                    <label className="ic-label">How many posts<select className="input" value={form.count} onChange={e => setForm({ ...form, count: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} post{n === 1 ? "" : "s"}</option>)}</select></label>
                    {sets.length > 0 && <label className="ic-label">Rebounder<select className="input" value={form.reference_set_id} onChange={e => setForm({ ...form, reference_set_id: e.target.value })}>{sets.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
                  </div>
                  <small className="ic-cost">Each post is one paid image generation. {form.count} post{form.count === 1 ? "" : "s"} take about {form.count} to {form.count * 2} minutes in the background.</small>
                </>
              )}
              {step === 3 && (
                <>
                  <div className="cp-q"><h4>Where will it run?</h4><p>Choose the platforms this campaign is meant for. You can plan for one before its account is connected.</p></div>
                  <div className="cp-platforms">
                    {(platforms?.platforms ?? []).map(p => (
                      <button key={p.id} type="button" aria-pressed={form.platforms.includes(p.id)} disabled={!canPick(p)}
                        onClick={() => setForm({ ...form, platforms: form.platforms.includes(p.id) ? form.platforms.filter(x => x !== p.id) : [...form.platforms, p.id] })}>
                        <PlatformLogo id={p.id} size={22} /><strong>{p.label}</strong><small>{p.enabled ? linkState(p) : "Not switched on"}</small>
                      </button>
                    ))}
                  </div>
                  {!platforms && <p className="ic-note">Checking which accounts are connected.</p>}
                  <button type="button" className="link" onClick={() => { setConnecting(true); void loadPlatforms(); }}><Plug size={14} /> Connect more platforms</button>
                  <div className="notice"><Check size={14} /><span>The posts are made in the background and wait for your approval. Nothing is posted automatically.</span></div>
                </>
              )}
            </div>
            <footer className="modal-foot">
              <button type="button" className="btn" onClick={() => (step === 0 ? setCreating(false) : setStep(step - 1))}>{step === 0 ? "Cancel" : <><ArrowLeft size={16} /> Back</>}</button>
              <span className="grow" />
              <small className="cp-hint">{stepProblem(step) ?? `Step ${step + 1} of ${STEPS.length}`}</small>
              {step < STEPS.length - 1
                ? <button type="button" className="btn btn-primary" disabled={!!stepProblem(step)} onClick={() => setStep(step + 1)}>Continue <ArrowRight size={16} /></button>
                : <button type="button" className="btn btn-primary" disabled={!!stepProblem(step) || busy === "create"} onClick={() => void create()}>{busy === "create" ? <><Loader2 size={16} className="spin" /> Starting</> : "Create and start"}</button>}
            </footer>
          </div>
        </div>
      )}

      {/* ── Connect platforms ─────────────────────────────────────────────── */}
      {connecting && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Connect platforms" onClick={() => setConnecting(false)}>
          <div className="modal-box cp-modal is-narrow" onClick={e => e.stopPropagation()}>
            <header className="modal-head"><h3>Connect platforms</h3><button type="button" className="icon-btn" onClick={() => setConnecting(false)} aria-label="Close"><X size={18} /></button></header>
            <div className="modal-body cp-form">
              <p className="cp-lead">Social accounts are linked once at the publishing service, Upload-Post, and every account linked there shows as connected here.</p>
              {platforms && !platforms.publisher.configured && <div className="notice notice-bad"><AlertCircle size={14} /><span>The publishing service has no key set on this server, so connections cannot be checked.</span></div>}
              {platforms && platforms.publisher.configured && !platforms.publisher.reachable && <div className="notice notice-bad"><AlertCircle size={14} /><span>The publishing service did not answer, so connections could not be checked just now.</span></div>}
              <ul className="cp-connect">
                {(platforms?.platforms ?? []).map(p => (
                  <li key={p.id}>
                    <PlatformLogo id={p.id} size={26} />
                    <div><strong>{p.label}</strong><small>{p.enabled ? "Switched on for publishing" : "Supported, not switched on yet"}</small></div>
                    <span className={`badge ${p.linked ? "badge-ok" : ""}`}>{p.linked && <Check size={12} />}{linkState(p)}</span>
                    {!p.linked && <a className="btn btn-sm" href="https://app.upload-post.com" target="_blank" rel="noreferrer">Connect <ExternalLink size={13} /></a>}
                  </li>
                ))}
                {!platforms && [0, 1, 2].map(i => <li key={i}><div className="skeleton" style={{ height: 36, flex: 1 }} /></li>)}
              </ul>
            </div>
            <footer className="modal-foot">
              <button type="button" className="btn" onClick={() => void loadPlatforms(true)}><RefreshCw size={16} /> Check again</button>
              <span className="grow" />
              <button type="button" className="btn btn-primary" onClick={() => setConnecting(false)}>Done</button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
