"use client";
/** Choosing what the thumbnail is of. What is shown is what is made, except that AI still has to improve a scene. */
import { useMemo, useState } from "react";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { FramePreview, SmallFrame, totalOf, wordsIn } from "@/components/video-editor";
import type { EditCard } from "../../editing";
import { COVER_WORDS_MAX, HEADLINE, HEADLINE_MAX, REQUEST_MAX, TYPES, captionsAt, headlineFor, moments, newestOf, preview, ratioOf, shapesFor, reworded, type Headline, type Shape, type ThumbPage, type ThumbType, type Thumbnail } from "../../thumbnails";
import type { Thumbnails } from "../../_hooks/useThumbnails";
import ThumbnailStrip from "./ThumbnailStrip";
import EndCard from "../previews/EndCard";

export default function ThumbnailMaker({ card, page, from, thumbs, onMade }: { card: EditCard; page: ThumbPage; /** Begin with what this one was. */ from: Thumbnail | null; thumbs: Thumbnails; onMade: (id: string) => void }) {
  const { project, media } = card, total = totalOf(project), spots = useMemo(() => moments(project, media), [project, media]);
  const [type, setType] = useState<ThumbType>(from && !TYPES.find(t => t.id === from.type)?.old ? from.type : page.card ? "cover" : "headline"), [at, setAt] = useState(Math.min(from?.at ?? spots[1]?.at ?? 0, Math.max(0, total - 1 / 30))), [captions, setCaptions] = useState(from?.captions ?? false);
  const [headline, setHeadline] = useState<Headline>(() => (from?.headline && from.type !== "cover" ? from.headline : null) ?? headlineFor(page.hook, project));
  // A cover thinks of its own words, unless somebody writes them.
  const [shape, setShape] = useState<Shape>(from?.shape ?? "video"), [own, setOwn] = useState(""), [wish, setWish] = useState(""), cover = type === "cover", other = shape !== "video";
  const types = TYPES.filter(t => !t.old && ((t.id !== "product" && t.id !== "cover") || page.card)), words = type === "frame" || cover ? null : headline, needs = type === "headline" || type === "product", had = newestOf(page.thumbnails);
  const shown = useMemo(() => preview(project, captions && !cover && !other, words), [project, captions, cover, other, words]);
  const make = async () => { const id = cover ? await thumbs.covers({ at, shape, headline: own.trim(), wish: wish.trim() }) : await thumbs.create({ type, at, shape, captions: captions && !other && type !== "product", headline: words?.text.trim() ? words : null }); if (id) onMade(id); };
  const moved = (p: typeof project) => { const w = wordsIn(p, HEADLINE); if (w) setHeadline(h => ({ ...h, x: w.x, y: w.y, size: Math.min(0.25, Math.max(0.03, w.size)) })); };
  return (
    <div className="th-in">
      <div className="th-see">
        {type === "product" ? <div className="th-card" style={{ aspectRatio: ratioOf(shape, project) }}><EndCard color={page.color} words={headline.text} /></div>
          : <FramePreview project={shown} media={media} at={at} free={HEADLINE} onChange={moved} />}
        {cover && <p className="th-tip">Pick a moment where the face and clothes are clear. The cover is a new picture with a big idea of its own.</p>}
        {!cover && other && type !== "product" && <p className="th-tip">AI adds more of the place around this moment to fill the size you picked, and puts the headline where it is free. About a minute.</p>}
        {type !== "product" && <>
          <div className="th-spots" role="group" aria-label="Suggested moments">{spots.map((m, i) => { const file = media.find(x => x.id === m.source); return <button key={m.at} type="button" aria-pressed={Math.abs(at - m.at) < 0.02} aria-label={`Moment ${i + 1}, at ${m.at.toFixed(1)} seconds`} onClick={() => setAt(m.at)}>{file && <SmallFrame media={file} second={m.second} />}</button>; })}</div>
          <label className="th-slide"><span>Moment</span><input type="range" min={0} max={Math.max(0, total - 1 / 30)} step={1 / 30} value={at} aria-valuetext={`${at.toFixed(1)} seconds`} onChange={e => setAt(Number(e.target.value))} /><output>{at.toFixed(1)} s</output></label>
        </>}
      </div>
      <div className="th-set">
        <fieldset className="th-types"><legend className="field-label">Type of thumbnail</legend>
          {types.map(t => <button key={t.id} type="button" aria-pressed={type === t.id} onClick={() => setType(t.id)}><strong>{t.label}{t.id === "cover" && <Sparkles size={14} />}</strong><span>{t.says}</span></button>)}
        </fieldset>
        <div className="field"><span className="field-label">Size</span><div className="th-sizes" role="group" aria-label="Size">{shapesFor(project).map(s => <button key={s.id} type="button" className="chip" aria-pressed={shape === s.id} onClick={() => setShape(s.id)}><i aria-hidden style={{ aspectRatio: ratioOf(s.id, project) }} />{s.label}</button>)}</div></div>
        {cover && <>
          <label className="field"><span className="field-label">Headline (optional)</span><input className="input" value={own} maxLength={COVER_WORDS_MAX} placeholder="AI writes a different one for each" onChange={e => setOwn(e.target.value)} /></label>
          <label className="field"><span className="field-label">What would you like to see? (optional)</span><textarea className="input" rows={2} value={wish} maxLength={REQUEST_MAX} placeholder="A splash of water, bright summer colors" onChange={e => setWish(e.target.value)} /></label>
        </>}
        {type !== "frame" && !cover && <label className="field"><span className="field-label">Headline{needs ? "" : " (optional)"}</span>
          <input className="input" value={headline.text} maxLength={HEADLINE_MAX} placeholder="Ten minutes a day" onChange={e => setHeadline(h => reworded(h, e.target.value))} />
          <span className="field-hint">{type === "product" ? "Short words read best when the picture is small." : "Short words read best. Drag them on the picture to move them, or pull the corner to resize."}</span></label>}
        {type !== "product" && !cover && !other && <label className="th-check"><input type="checkbox" checked={captions} onChange={e => setCaptions(e.target.checked)} /> Show the video&apos;s captions{captions && !captionsAt(project, at) && <small>None at this moment</small>}</label>}
        <button type="button" className="btn btn-primary" disabled={thumbs.busy || !total || (needs && !headline.text.trim())} onClick={() => void make()}>{thumbs.busy ? <Loader2 size={16} className="spin" /> : <Wand2 size={16} />} {cover ? (thumbs.busy ? "Thinking of 3 ideas" : "Make 3 covers") : "Make thumbnail"}</button>
        <ThumbnailStrip all={had} onOpen={onMade} />
      </div>
    </div>
  );
}
