"use client";
/** The choices on the left. Each section reads and changes the form through `f` (useStudioForm), so both workspaces use the same ones. */
import RebounderPicker from "@/components/rebounder/RebounderPicker";
import { FRONT } from "@/components/rebounder/angle";
import { rebounderPicture } from "../../../videos/choices";
import { useRef } from "react";
import { FileText, ImageIcon, Loader2, Sparkles, Upload, UserRound } from "lucide-react";
import { Tip } from "../../ScorePanel";
import type { StudioForm } from "../../_hooks/useStudioForm";
import { BRAND_COLORS, CONTENT_TYPES, FONTS, FRAME_COLORS, aspectOf, fontFamily, isOffered, isRebounder, shortTitle } from "../../lib";
import { Field, LayoutSketch, NO_PEOPLE, OTHER_SUBJECTS, Photo, SCENE_QUESTIONS } from "./bits";

export function FormatSection({ f, locked }: { f: StudioForm; /** True while the format must not change under work in progress. */ locked: boolean }) {
  const { s, set, options, isPost, switchMode, chooseMode } = f;
  return (
    <section className="ws-sec">
      <h2>Aspect Ratio <Tip text="Each option sets the right shape for where it will run and a layout that suits it." /></h2>
      <div className="ws-formats">
        {CONTENT_TYPES.map(c => {
          const a = aspectOf(options.placements.find(x => x.id === c.placement)?.size ?? "1024x1024");
          return (
            <button key={c.id} type="button" aria-pressed={s.contentType === c.id} title={c.hint} disabled={locked}
              onClick={() => set({ ...switchMode(s.imageChosen ? "image" : c.mode), contentType: c.id, placement: c.placement, layout: c.layout, goal: c.goal, sceneEdited: false }, true)}>
              <i style={{ aspectRatio: String(a), ...(a >= 1 ? { width: 22 } : { height: 22 }) }} />
              {c.label}
            </button>
          );
        })}
      </div>
      <div className="seg ws-seg" role="group" aria-label="What you need">
        <button type="button" aria-pressed={isPost} disabled={locked} onClick={() => chooseMode("post")}><FileText size={15} /> With post copy</button>
        <button type="button" aria-pressed={!isPost} disabled={locked} onClick={() => chooseMode("image")}><ImageIcon size={15} /> Image only</button>
      </div>
    </section>
  );
}

export function IdeaSection({ f }: { f: StudioForm }) {
  const { s, set } = f;
  return (
    <section className="ws-sec" data-tour="idea">
      <h2>Your idea <small>Optional</small></h2>
      <textarea className="input" rows={2} value={s.idea} maxLength={600} onChange={e => set({ idea: e.target.value, sceneEdited: false })} placeholder="e.g. a quick bounce before the school run" />
    </section>
  );
}

export function ProductSection({ f, onZoom }: { f: StudioForm; onZoom: (url: string) => void }) {
  const { s, set, options, products, sets, avatars, refSet, product, avatar, theme, noPerson, customSubject, refPhotos, busy, newAvatar, setNewAvatar, makeAvatar, uploadAvatar, pickPerson, pickSubject } = f;
  const avatarFile = useRef<HTMLInputElement>(null);
  const questions = options.questions.filter(q => SCENE_QUESTIONS.includes(q.id));
  const offered = products.filter(isOffered);
  const rebounders = offered.filter(isRebounder);
  const lookSummary = [refSet?.name ?? (product ? shortTitle(product.title) : "No rebounder"), customSubject ? "No person, something else" : noPerson ? "No person" : avatar?.name ?? "Anyone", theme?.name ?? "Natural colours"].filter(Boolean).join(" · ");
  return (
    <details className="ws-acc" data-tour="product">
      <summary><span>Product &amp; scene</span><small>{lookSummary}</small></summary>
      <div className="ws-acc-body">
        <Field label="Rebounder" tip="The image model is shown these photos and told to keep the rebounder exactly as it is: legs, frame, mat and wordmark.">
          <div className="ic-cards">
            {sets.filter(x => x.image_count > 0).map(x => (
              <button key={x.id} type="button" className="ic-card" aria-pressed={s.pick?.kind === "set" && s.pick.id === x.id} onClick={() => set({ pick: refSet?.id === x.id ? null : { kind: "set", id: x.id } })}>
                <span>{x.thumbnail && <Photo src={x.thumbnail} alt="" width={360} />}</span>
                <strong>{x.name}</strong><small>{x.image_count} photos</small>
              </button>
            ))}
            {(rebounders.length ? rebounders : offered).map(p => (
              <button key={p.product_id} type="button" className="ic-card" aria-pressed={s.pick?.kind === "product" && s.pick.id === p.product_id} onClick={() => set({ pick: product?.product_id === p.product_id ? null : { kind: "product", id: p.product_id } })}>
                <span>{p.thumbnail && <Photo src={p.thumbnail} alt="" width={360} />}</span>
                <strong>{shortTitle(p.title)}</strong><small>{p.units !== null ? `${p.units.toLocaleString()} sold` : `${p.ref_count} photos`}</small>
              </button>
            ))}
          </div>
          {refSet && (
            <div className="ws-refs">
              <div className="ws-refs-head"><span>{refPhotos.length} reference photos</span><small>Click one to see it full size</small></div>
              <div className="ws-refs-grid">
                {refPhotos.map(i => (
                  <button key={i.id} type="button" onClick={() => onZoom(i.url)} title={i.view.replace(/_/g, " ")}>
                    <Photo src={i.url} alt={i.view.replace(/_/g, " ")} width={200} /><small>{i.view.replace(/_/g, " ")}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          {(refSet || product) && <div className="ws-refs-head"><span>Bungee colour</span>{s.color && <small>Bungees and mat ring</small>}</div>}
          {(refSet || product) && (
            <div className="ws-colors" role="group" aria-label="Bungee colour">
              {FRAME_COLORS.map(c => (
                <button key={c.id} type="button" aria-pressed={s.color === c.id} onClick={() => set({ color: s.color === c.id ? "" : c.id })}><i style={{ background: c.hex }} />{c.id}</button>
              ))}
            </div>
          )}
          {refSet && <RebounderPicker color={s.color || "grey"} size={s.rebounder ?? "40"} view={s.view ?? FRONT} onView={view => set({ view })} onSize={rebounder => set({ rebounder })} photo={rebounderPicture(s.color || "grey")}
            kept="The image shows the rebounder from exactly this angle." free="The angle is chosen to suit the scene." />}
        </Field>
        <Field label="Person" tip="A saved person keeps the same face across images. With Anyone, a new person is made each time.">
          <div className="ic-avatars">
            <button type="button" className="ic-avatar" aria-pressed={!s.avatarId && !noPerson} onClick={() => pickPerson("")}><span><UserRound size={20} /></span><small>Anyone</small></button>
            {avatars.map(a => (
              <button key={a.id} type="button" className="ic-avatar" aria-pressed={a.id === s.avatarId && !noPerson} title={a.description} onClick={() => pickPerson(a.id)}>
                <Photo src={a.image_url} alt={a.description} width={160} /><small>{a.name}</small>
              </button>
            ))}
          </div>
          <input className="input" value={newAvatar} maxLength={220} onChange={e => setNewAvatar(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void makeAvatar(); }}
            placeholder="New person, e.g. a woman in her 50s with short grey hair" aria-label="Describe a new person" />
          <div className="ic-inline">
            <button type="button" className="btn btn-sm" onClick={() => void makeAvatar()} disabled={!newAvatar.trim() || busy === "avatar"}>{busy === "avatar" ? <><Loader2 size={15} className="spin" /> Making</> : <><Sparkles size={15} /> Create person</>}</button>
            <button type="button" className="btn btn-sm" onClick={() => avatarFile.current?.click()} disabled={busy === "avatar"}><Upload size={15} /> Upload a photo</button>
            <input ref={avatarFile} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); e.target.value = ""; }} />
          </div>
        </Field>
        <Field label="Not a person?" hint="Optional" tip="Put a pet or anything else in the picture instead of a person. Pick one or describe it in your own words. The rebounder itself never changes.">
          <div className="ic-chips">
            {OTHER_SUBJECTS.map(o => (
              <button key={o.label} type="button" className="chip" aria-pressed={s.answers.person === o.text}
                onClick={() => pickSubject(s.answers.person === o.text ? "" : o.text)}>{o.label}</button>
            ))}
          </div>
          <input className="input" maxLength={200} aria-label="Describe what is in the picture instead of a person"
            value={customSubject ? s.answers.person!.slice(0, -NO_PEOPLE.length - 1) : ""}
            onChange={e => pickSubject(e.target.value.trim() ? `${e.target.value} ${NO_PEOPLE}` : "")}
            placeholder="e.g. a tabby cat curled up on the mat" />
        </Field>
        {questions.map(q => (
          <Field key={q.id} label={q.label}>
            <div className="ic-chips">
              {q.options.map(o => (
                <button key={o.id} type="button" className="chip" aria-pressed={s.answers[q.id] === o.id} onClick={() => set({ answers: { ...s.answers, [q.id]: o.id }, ...(o.id === "none" ? { avatarId: "" } : {}), sceneEdited: false })}>{o.label}</button>
              ))}
            </div>
          </Field>
        ))}
        <Field label="Colour theme" tip="For the room, clothes and light. The rebounder keeps the colours in its reference photos.">
          <div className="ic-chips">
            <button type="button" className="chip is-theme" aria-pressed={!s.themeId} onClick={() => set({ themeId: "" })}><b className="is-none" />Natural</button>
            {options.themes.map(t => (
              <button key={t.id} type="button" className="chip is-theme" aria-pressed={s.themeId === t.id} title={t.description} onClick={() => set({ themeId: t.id })}>
                <b>{t.swatches.map(c => <i key={c} style={{ background: c }} />)}</b>{t.name}
              </button>
            ))}
          </div>
        </Field>
      </div>
    </details>
  );
}

export function WordsSection({ f, suggested = [] }: { f: StudioForm; /** Words from research that the person's own kept out. */ suggested?: { field: "headline" | "subline" | "cta" | "layout"; value: string }[] }) {
  const { s, set, options, layout, hasText, setWordsOpen, ideas, ideasBusy, loadIdeas, setWord, editLayers } = f;
  return (
    <details className="ws-acc" data-tour="words" onToggle={e => setWordsOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary><span>Words on the image</span><small>{hasText ? `${layout?.label ?? ""} · written for you` : "No text"}</small></summary>
      <div className="ws-acc-body">
        <Field label="Where the words go" tip="The picture is composed to leave this area clear. You can still move the words afterwards.">
          <div className="ws-layouts">
            {options.layouts.map(l => (
              <button key={l.id} type="button" aria-pressed={s.layout === l.id} title={l.hint} onClick={() => set({ layout: l.id, sceneEdited: false, ...(s.fromResearch ? { fromResearch: s.fromResearch.filter(x => x !== "layout") } : {}) }, true)}><LayoutSketch box={l.textBox} /><small>{l.label}</small></button>
            ))}
          </div>
          {s.fromResearch?.includes("layout") && <small className="ws-from">From research</small>}
          {suggested.filter(x => x.field === "layout").map(x => <button key={x.value} type="button" className="chip is-idea" onClick={() => set({ layout: x.value, sceneEdited: false }, true)}>Research suggests: {options.layouts.find(l => l.id === x.value)?.label}</button>)}
        </Field>
        {hasText && (
          <>
            <div className="ws-words-head">
              <span>Text <Tip text="Pick a suggestion or type your own. Anything left empty is written for you when you generate." /></span>
              <button type="button" className="link" onClick={() => void loadIdeas(true, [...(ideas?.headline ?? []), ...(ideas?.subline ?? []), ...(ideas?.cta ?? [])])} disabled={ideasBusy}>
                {ideasBusy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} {ideasBusy ? "Thinking" : "More ideas"}
              </button>
            </div>
            {([["headline", "Headline", 60], ["subline", "Supporting line", 110], ["cta", "Button", 30]] as ["headline" | "subline" | "cta", string, number][]).map(([f, label, max]) => (
              <div key={f} className="ws-word">
                <label htmlFor={`ws-${f}`}>{label}</label>
                <input id={`ws-${f}`} className="input" value={s[f]} maxLength={max} onChange={e => setWord(f, e.target.value)} placeholder={ideasBusy && !ideas ? "Thinking of ideas…" : "Pick one below or type your own"} />
                {s.fromResearch?.includes(f) && <small className="ws-from">From research</small>}
                {suggested.filter(x => x.field === f).map(x => <button key={x.value} type="button" className="chip is-idea" onClick={() => setWord(f, x.value)}>Research suggests: {x.value}</button>)}
                {ideas && ideas[f].length > 0 && (
                  <div className="ic-chips">
                    {ideas[f].map(x => <button key={x} type="button" className="chip is-idea" aria-pressed={s[f] === x} onClick={() => setWord(f, s[f] === x ? "" : x)}>{x}</button>)}
                  </div>
                )}
              </div>
            ))}
            <Field label="Font">
              <div className="ic-chips">
                {FONTS.map(f => (
                  <button key={f.id} type="button" className="chip" aria-pressed={s.font === f.id} style={{ fontFamily: fontFamily(f.id) }} onClick={() => { set({ font: f.id }); editLayers(ls => ls.map(l => (l.kind === "text" ? { ...l, font: f.id } : l))); }}>{f.label}</button>
                ))}
              </div>
            </Field>
            <Field label="Text colour">
              <div className="ic-swatches">
                {BRAND_COLORS.map(c => <button key={c.id} type="button" title={c.name} aria-label={c.name} aria-pressed={s.accent === c.hex} className={s.accent === c.hex ? "is-on" : ""} style={{ background: c.hex }} onClick={() => { set({ accent: c.hex }); editLayers(ls => ls.map(l => (l.kind === "text" ? { ...l, color: c.hex } : l))); }} />)}
              </div>
            </Field>
          </>
        )}
      </div>
    </details>
  );
}

export function GoalSection({ f }: { f: StudioForm }) {
  const { s, set, options, busy, readInspiration } = f;
  const inspirationFile = useRef<HTMLInputElement>(null);
  return (
    <details className="ws-acc">
      <summary><span>Goal and audience</span><small>{[options.goals.find(g => g.id === s.goal)?.label, options.audiences.find(a => a.id === s.audience)?.label].filter(Boolean).join(" · ")}</small></summary>
      <div className="ws-acc-body">
        <Field label="Goal"><div className="ic-chips">{options.goals.map(g => <button key={g.id} type="button" className="chip" aria-pressed={s.goal === g.id} title={g.hint} onClick={() => set({ goal: g.id })}>{g.label}</button>)}</div></Field>
        <Field label="Audience"><div className="ic-chips">{options.audiences.map(a => <button key={a.id} type="button" className="chip" aria-pressed={s.audience === a.id} title={a.hint} onClick={() => set({ audience: a.id })}>{a.label}</button>)}</div></Field>
        <Field label="Shape"><div className="ic-chips">{options.placements.map(p => <button key={p.id} type="button" className="chip" aria-pressed={s.placement === p.id} title={p.hint} onClick={() => set({ placement: p.id })}>{p.label}</button>)}</div></Field>
        <Field label="Inspiration" hint="Optional">
          <textarea className="input" rows={2} value={s.inspiration} maxLength={400} onChange={e => set({ inspiration: e.target.value })} placeholder="e.g. airy living room, soft morning light, muted colours" />
          <div className="ic-inline">
            <button type="button" className="btn btn-sm" onClick={() => inspirationFile.current?.click()} disabled={busy === "inspiration"} data-tip="Only its mood and composition are used. The picture itself is never sent to the image model.">
              {busy === "inspiration" ? <><Loader2 size={15} className="spin" /> Reading</> : <><Upload size={15} /> Use a picture</>}
            </button>
            <input ref={inspirationFile} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void readInspiration(f); e.target.value = ""; }} />
          </div>
        </Field>
      </div>
    </details>
  );
}
