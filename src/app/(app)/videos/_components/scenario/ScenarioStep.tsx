"use client";
/** Step 1: what the video should show. A ready-made scene, the person's own words, an idea from research, or a picture. */
import { TTL, useCached } from "@/app/lib/api";
import type { Avatar, StudioOptions } from "../../../studio/lib";
import { SCENES, scenePicture, type VideoDraft } from "../../draft";
import { changeDraft } from "../../_hooks/useVideoDraft";
import CompetitorStart from "./CompetitorStart";
import OwnStart from "./OwnStart";
import PictureStart from "./PictureStart";

export default function ScenarioStep({ draft, people }: { draft: VideoDraft; people: Avatar[] | undefined }) {
  const { data: options, error } = useCached<StudioOptions>("/admin/studio/options", TTL.options);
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
        <OwnStart draft={draft} people={people} />
        <CompetitorStart draft={draft} options={options} error={error} />
        <PictureStart draft={draft} batches={options?.features?.batches} />
      </div>
    </div>
  );
}
