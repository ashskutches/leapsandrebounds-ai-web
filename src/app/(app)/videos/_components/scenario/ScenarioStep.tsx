"use client";
/** Step 1: what the video should show. A ready-made or saved scene, a new one from the person's own words, an idea from research, or a picture. */
import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { TTL, errorText, useCached } from "@/app/lib/api";
import type { Avatar, StudioOptions } from "../../../studio/lib";
import { SCENES, addOwnPicture, backToOwn, ownMatches, type VideoDraft } from "../../draft";
import { NAME_MAX, isChosen, shortName, type ScenarioTile } from "../../scenarios";
import type { Scenarios } from "../../_hooks/useScenarios";
import { useOwnPictureWork } from "../../_hooks/useOwnPicture";
import { changeDraft } from "../../_hooks/useVideoDraft";
import TileActions from "../TileActions";
import CompetitorStart from "./CompetitorStart";
import NewScenario, { ScenarioDialog } from "./NewScenario";
import OnPicture from "./OnPicture";
import OwnScript from "./OwnScript";
import PictureStart from "./PictureStart";

/** A ready-made scene in words, to start a change from. */
const placeOf = (id: string) => { const p = SCENES.find(s => s.id === id)?.place; return p && `A few easy minutes in ${p}`; };

export default function ScenarioStep({ draft, people, scenarios }: { draft: VideoDraft; people: Avatar[] | undefined; scenarios: Scenarios }) {
  const { data: options, error } = useCached<StudioOptions>("/admin/studio/options", TTL.options);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<ScenarioTile | null>(null);
  const { shown, removed, change } = scenarios;
  const work = useOwnPictureWork(), making = work.busy || !!draft.ownJob;
  const ready = draft.start === "own" && ownMatches(draft);
  const choose = (t: ScenarioTile) => changeDraft(d => (t.own ? backToOwn(addOwnPicture(d, t.own), t.own) : { ...d, start: "scene", scene: t.id }));
  const bringBack = async (id: string) => { setProblem(null); try { await change(id, { hidden: false }); } catch (err) { setProblem(errorText(err, "It could not be brought back.")); } };
  return (
    <div className="scn">
      <div className="scn-scenes" role="group" aria-label="Scenarios">
        <NewScenario draft={draft} people={people} busy={making} />
        {shown.map(t => (
          <div key={t.own?.url ?? t.id} className="vs-tile">
            <button type="button" className="scn-scene" aria-pressed={isChosen(draft, t)} onClick={() => choose(t)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.picture} alt="" width={720} height={720} />
              <span><strong>{t.title}</strong><small>{t.hint}</small></span>
            </button>
            {t.own && <OnPicture name={t.title} picture={t.own} />}
            <TileActions name={t.title} max={NAME_MAX} favorite={t.favorite} onFavorite={favorite => change(t.id, { favorite })} onRename={title => change(t.id, { title })} onRemove={() => change(t.id, { hidden: true })} {...(making ? {} : { onEdit: () => setEditing(t) })}
              removing="It leaves this list for the whole team. Videos already made with it do not change, and you can bring it back from the bottom of the list." />
          </div>
        ))}
      </div>
      {editing && <ScenarioDialog draft={draft} people={people} onClose={() => setEditing(null)} from={{ title: editing.title, words: editing.own?.idea ?? placeOf(editing.id) ?? editing.hint, ...(editing.own && editing.id !== editing.own.url ? { saved: { id: editing.id, url: editing.own.url, named: editing.title === shortName(editing.own.idea) } } : {}) }} />}
      <span className="sr-only" role="status">{making ? "Making your picture" : ready ? "Your picture is ready" : ""}</span>
      {work.error && !making && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{work.error}</span></div>}
      {removed.length > 0 && (
        <details className="scn-removed"><summary>Deleted scenarios ({removed.length})</summary>
          <ul>{removed.map(t => <li key={t.id}><span>{t.title}</span><button type="button" className="link" onClick={() => void bringBack(t.id)} aria-label={`Bring back ${t.title}`}>Bring back</button></li>)}</ul>
        </details>
      )}
      {problem && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{problem}</span></div>}
      <OwnScript draft={draft} />
      <h3 className="scn-or">Or start another way</h3>
      <div className="scn-ways">
        <CompetitorStart draft={draft} options={options} error={error} />
        <PictureStart draft={draft} batches={options?.features?.batches} />
      </div>
    </div>
  );
}
