"use client";
/** What an empty result shows: the rebounder that will be used, and ideas to start from with one click. */
import { FormatShape, Photo } from "./parts";

export interface StartIdea { title: string; note: string; aspect: number; chosen: boolean; onPick: () => void }

export default function StartIdeas({ photo, text, ideas }: { photo?: string | null; text: string; ideas: StartIdea[] }) {
  return (
    <div className="ws-start">
      <div className="ws-start-head">
        {photo && <Photo src={photo} alt="The rebounder that will be used" width={320} />}
        <div><h2>Ready when you are</h2><p>{text}</p></div>
      </div>
      <div className="ws-start-grid" role="group" aria-label="Ideas to start from">
        {ideas.map(x => <button key={x.title} type="button" aria-pressed={x.chosen} onClick={x.onPick}><FormatShape aspect={x.aspect} /><strong>{x.title}</strong><small>{x.note}</small></button>)}
      </div>
    </div>
  );
}
