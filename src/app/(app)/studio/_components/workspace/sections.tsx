"use client";
/** The choices on the left. Each section reads and changes the form through `f` (useStudioForm), so both workspaces use the same ones. */
import { useRef } from "react";
import { FileText, Home, ImageIcon, Loader2, Sparkles, Type, Upload, UserRound } from "lucide-react";
import type { Part } from "@/components/create/Composer";
import { Choices, Field, FormatShape, Photo, Tip } from "@/components/create/parts";
import { BungeePicker, PersonPicker, RebounderPicker, ReferencePhotos, SubjectPicker } from "@/components/create/pickers";
import type { StartIdea } from "@/components/create/StartIdeas";
import type { StudioForm } from "../../_hooks/useStudioForm";
import { BRAND_COLORS, CONTENT_TYPES, FONTS, FRAME_COLORS, INITIAL_STATE, aspectOf, fontFamily, isOffered, isRebounder, shortTitle, type CreatorState } from "../../lib";
import { LayoutSketch } from "./bits";

export const IDEA_HINT = "e.g. a quick bounce before the school run";
/** Choose what it is for: that sets the shape, the layout and the goal together. `more` is anything chosen with it. */
const pickFormat = (f: StudioForm, c: typeof CONTENT_TYPES[number], more: Partial<CreatorState> = {}) =>
  f.set({ ...f.switchMode(f.s.imageChosen ? "image" : c.mode), contentType: c.id, placement: c.placement, layout: c.layout, goal: c.goal, sceneEdited: false, ...more }, true);

function FormatSection({ f, locked }: { f: StudioForm; /** True while the format must not change under work in progress. */ locked: boolean }) {
  const { s, options, isPost, chooseMode } = f;
  return (
    <>
      <Field label="What it is for" tip="Each option sets the right shape for where it will run and a layout that suits it.">
        <div className="ws-formats">
          {CONTENT_TYPES.map(c => (
            <button key={c.id} type="button" aria-pressed={s.contentType === c.id} disabled={locked} onClick={() => pickFormat(f, c)}>
              <FormatShape aspect={aspectOf(options.placements.find(x => x.id === c.placement)?.size ?? "1024x1024")} />
              <span><strong>{c.label}</strong><small>{c.hint}</small></span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="What you need">
        <div className="seg ws-seg" role="group" aria-label="What you need">
          <button type="button" aria-pressed={isPost} disabled={locked} onClick={() => chooseMode("post")}><FileText size={15} /> With post copy</button>
          <button type="button" aria-pressed={!isPost} disabled={locked} onClick={() => chooseMode("image")}><ImageIcon size={15} /> Image only</button>
        </div>
      </Field>
    </>
  );
}

function Question({ f, id }: { f: StudioForm; id: string }) {
  const { s, set, options } = f, q = options.questions.find(x => x.id === id);
  return q ? <Field label={q.label}><Choices options={q.options} value={s.answers[id] ?? ""} onChange={v => set({ answers: { ...s.answers, [id]: v }, ...(v === "none" ? { avatarId: "" } : {}), sceneEdited: false })} /></Field> : null;
}

function RebounderSection({ f, onZoom }: { f: StudioForm; onZoom: (url: string) => void }) {
  const { s, set, products, sets, refSet, product, refPhotos } = f;
  const offered = products.filter(isOffered), rebounders = offered.filter(isRebounder);
  // One list for the picker: the kind goes in front of the id.
  const items = [
    ...sets.filter(x => x.image_count > 0).map(x => ({ id: `set:${x.id}`, name: x.name, note: `${x.image_count} photos`, photo: x.thumbnail })),
    ...(rebounders.length ? rebounders : offered).map(p => ({ id: `product:${p.product_id}`, name: shortTitle(p.title), note: p.units !== null ? `${p.units.toLocaleString()} sold` : `${p.ref_count} photos`, photo: p.thumbnail })),
  ];
  const pick = (id: string | null) => { const at = id?.indexOf(":") ?? 0; set({ pick: id ? { kind: id.slice(0, at) as "set" | "product", id: id.slice(at + 1) } : null }); };
  return (
    <>
      <RebounderPicker items={items} value={s.pick && `${s.pick.kind}:${s.pick.id}`} onChange={pick} />
      {(refSet || product) && <BungeePicker colours={FRAME_COLORS} value={s.color} onChange={color => set({ color })} />}
      {refSet && <ReferencePhotos photos={refPhotos} onOpen={onZoom} />}
    </>
  );
}

function PersonSection({ f }: { f: StudioForm }) {
  const { s, avatars, noPerson, customSubject, busy, makeAvatar, uploadAvatar, pickPerson, pickSubject } = f;
  return (
    <>
      <PersonPicker people={avatars} value={noPerson ? null : s.avatarId} onChange={pickPerson} onCreate={makeAvatar} onUpload={(file, about) => void uploadAvatar(file, about)} busy={busy === "avatar"} />
      <Question f={f} id="person" />
      <SubjectPicker value={customSubject ? s.answers.person! : ""} onChange={pickSubject} />
    </>
  );
}

function SceneSection({ f }: { f: StudioForm }) {
  const { s, set, options } = f;
  return (
      <>
        <Question f={f} id="setting" />
        <Question f={f} id="light" />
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
      </>
  );
}

function WordsSection({ f, suggested = [] }: { f: StudioForm; /** Words from research that the person's own kept out. */ suggested?: { field: "headline" | "subline" | "cta" | "layout"; value: string }[] }) {
  const { s, set, options, hasText, ideas, ideasBusy, loadIdeas, setWord, editLayers } = f;
  return (
    <>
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
    </>
  );
}

function GoalSection({ f }: { f: StudioForm }) {
  const { s, set, options, busy, readInspiration } = f;
  const inspirationFile = useRef<HTMLInputElement>(null);
  return (
    <>
        <Field label="Goal"><Choices options={options.goals} value={s.goal} onChange={goal => set({ goal })} /></Field>
        <Field label="Audience"><Choices options={options.audiences} value={s.audience} onChange={audience => set({ audience })} /></Field>
        <Field label="Shape"><Choices options={options.placements} value={s.placement} onChange={placement => set({ placement })} /></Field>
        <Field label="Inspiration" hint="Optional">
          <textarea className="input" rows={2} value={s.inspiration} maxLength={400} onChange={e => set({ inspiration: e.target.value })} placeholder="e.g. airy living room, soft morning light, muted colours" />
          <div className="ic-inline">
            <button type="button" className="btn btn-sm" onClick={() => inspirationFile.current?.click()} disabled={busy === "inspiration"} data-tip="Only its mood and composition are used. The picture itself is never sent to the image model.">
              {busy === "inspiration" ? <><Loader2 size={15} className="spin" /> Reading</> : <><Upload size={15} /> Use a picture</>}
            </button>
            <input ref={inspirationFile} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void readInspiration(f); e.target.value = ""; }} />
          </div>
        </Field>
    </>
  );
}

/** The rebounder's name without the note in brackets. */
const plainName = ({ refSet, product }: StudioForm) => (refSet?.name ?? (product ? shortTitle(product.title) : "")).replace(/\s*\([^)]*\)$/, "");

/** The rows both workspaces share: what each choice is now, and what opens to change it. */
export function studioParts(f: StudioForm, o: { locked: boolean; onZoom: (url: string) => void; suggested?: Parameters<typeof WordsSection>[0]["suggested"] }): Part[] {
  const { s, options, refSet, product, refPhotos, avatar, theme, isPost, hasText, noPerson, customSubject } = f;
  const type = CONTENT_TYPES.find(c => c.id === s.contentType), placement = options.placements.find(p => p.id === s.placement);
  const answer = (id: string) => options.questions.find(q => q.id === id)?.options.find(x => x.id === s.answers[id])?.label ?? "";
  const list = (...x: (string | undefined)[]) => x.filter(Boolean).join(", ");
  const photo = refPhotos[0]?.url ?? refSet?.thumbnail ?? product?.thumbnail, hex = FRAME_COLORS.find(c => c.id === s.color)?.hex;
  return [
    { id: "format", label: "Format", value: list(type?.label, isPost ? "with post copy" : "image only"), mark: <FormatShape aspect={aspectOf(placement?.size ?? "1024x1024")} />, body: <FormatSection f={f} locked={o.locked} /> },
    { id: "rebounder", label: "Rebounder", value: refSet || product ? list(plainName(f), s.color) : "Pick one", mark: <>{photo ? <Photo src={photo} alt="" width={96} /> : <ImageIcon size={18} />}{hex && <i style={{ background: hex }} />}</>, body: <RebounderSection f={f} onZoom={o.onZoom} /> },
    { id: "person", label: "Person", value: customSubject ? "Something else instead" : noPerson ? "No person" : list(avatar?.name ?? "Anyone", answer("person").toLowerCase()), mark: avatar && !noPerson ? <Photo src={avatar.image_url} alt="" width={96} /> : <UserRound size={18} />, body: <PersonSection f={f} /> },
    { id: "scene", label: "Scene", value: list(answer("setting"), answer("light").toLowerCase(), theme?.name), mark: <Home size={18} />, body: <SceneSection f={f} /> },
    ...(isPost ? [{ id: "words", label: "Words on the image", value: !hasText ? "No text" : s.headline || "Written for you", mark: <Type size={18} />, body: <WordsSection f={f} suggested={o.suggested} /> }] : []),
    { id: "goal", label: "Goal and audience", extra: true, value: list(options.goals.find(g => g.id === s.goal)?.label, options.audiences.find(a => a.id === s.audience)?.label), body: <GoalSection f={f} /> },
  ];
}

const IDEAS: { title: string; type: string; idea: string; noPerson?: boolean }[] = [
  { title: "Morning energy", type: "social_post", idea: "a quick bounce in soft morning light before the day starts" },
  { title: "A break from the desk", type: "story", idea: "a short bounce between meetings, laptop closed on the desk behind" },
  { title: "Family afternoon", type: "social_post", idea: "a parent bounces while a child plays on the floor nearby" },
  { title: "Gentle and steady", type: "social_post", idea: "a woman in her 60s bouncing gently at home, relaxed and smiling" },
  { title: "Sale or offer", type: "ad", idea: "a bright living room with the rebounder ready to use and clear space for the offer" },
  { title: "Just the rebounder", type: "product_photo", idea: "the rebounder on its own in a bright, tidy room", noPerson: true },
];
/** What the empty stage offers. */
export function startIdeas(f: StudioForm): { photo?: string | null; text: string; ideas: StartIdea[] } {
  const { s, options, refSet, product, refPhotos } = f;
  const name = plainName(f);
  return {
    photo: refPhotos[0]?.url ?? refSet?.thumbnail ?? product?.thumbnail,
    text: `${name ? `${name}${s.color ? ` with ${s.color} bungees` : ""} is set up. ` : ""}Press Generate now, or start from an idea.`,
    ideas: IDEAS.map(x => {
      const type = CONTENT_TYPES.find(c => c.id === x.type)!;
      return {
        title: x.title, note: type.label, aspect: aspectOf(options.placements.find(p => p.id === type.placement)?.size ?? "1024x1024"), chosen: s.idea === x.idea,
        onPick: () => pickFormat(f, type, { idea: x.idea, ...(x.noPerson ? { avatarId: "" } : {}), answers: { ...s.answers, person: x.noPerson ? "none" : INITIAL_STATE.answers.person! } }),
      };
    }),
  };
}
