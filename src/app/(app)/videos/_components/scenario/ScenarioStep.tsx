"use client";
/** Step 1: what the video should show. A ready-made scene, the person's own words, an idea from research, or a picture. */
import { TTL, useCached } from "@/app/lib/api";
import type { StudioOptions } from "../../../studio/lib";
import { OWN_MAX, SCENES, scenePicture, typeOwn, type VideoDraft } from "../../draft";
import { changeDraft } from "../../_hooks/useVideoDraft";
import CompetitorStart from "./CompetitorStart";
import PictureStart from "./PictureStart";
import Way from "./Way";

export default function ScenarioStep({ draft }: { draft: VideoDraft }) {
  const { data: options, error } = useCached<StudioOptions>("/admin/studio/options", TTL.options);
  const own = draft.own.trim() !== "";
  return (
    <div className="scn">
      <div className="scn-scenes" role="group" aria-label="Scenarios">
        {SCENES.map(s => (
          <button key={s.id} type="button" className="scn-scene" aria-pressed={draft.start === "scene" && draft.scene === s.id} onClick={() => changeDraft({ start: "scene", scene: s.id })}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={scenePicture(s.id)} alt="" width={720} height={720} />
            <span><strong>{s.title}</strong><small>{s.hint}</small></span>
          </button>
        ))}
      </div>
      <h3 className="scn-or">Or start another way</h3>
      <div className="scn-ways">
        <Way title="Describe your own" on={draft.start === "own"} onUse={own ? () => changeDraft({ start: "own" }) : undefined}>
          <textarea className="input" rows={3} maxLength={OWN_MAX} value={draft.own} onChange={e => changeDraft(d => typeOwn(d, e.target.value))} aria-label="Describe your own scenario"
            placeholder="e.g. a mum takes ten minutes for herself while the kids do homework" />
        </Way>
        <CompetitorStart draft={draft} options={options} error={error} />
        <PictureStart draft={draft} batches={options?.features?.batches} />
      </div>
    </div>
  );
}
