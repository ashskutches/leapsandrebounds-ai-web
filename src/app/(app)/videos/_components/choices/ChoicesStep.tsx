"use client";
/** Step 2: the rebounder, its colour, who is in the video, and how long it is. All of it is chosen already. */
import { FRAME_COLORS, type Avatar } from "../../../studio/lib";
import { LENGTHS, SHAPES, VOICES, rebounderPicture, type Choices } from "../../choices";
import { colorOf, type VideoDraft } from "../../draft";
import { changeDraft } from "../../_hooks/useVideoDraft";
import MoreOptions from "./MoreOptions";
import OwnPictureNote from "./OwnPictureNote";
import Pick from "./Pick";
import WhoPicker from "./WhoPicker";

const lengths = LENGTHS.map(id => ({ id: id as number, label: `${id} s` }));

export default function ChoicesStep({ draft, people, suggestions, peopleError, onAdded }: {
  draft: VideoDraft; /** Undefined while they load. */ people: Avatar[] | undefined; suggestions: string[]; peopleError: string | null; onAdded: (a: Avatar) => void;
}) {
  const c = draft.choices, color = colorOf(draft);
  const set = (change: Partial<Choices>) => changeDraft(d => ({ ...d, choices: { ...d.choices, ...change } }));
  return (
    <div className="chs">
      <OwnPictureNote draft={draft} people={people} />
      <div className="chs-two">
        <div className="chs-col">
          <figure className="chs-hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={rebounderPicture(color)} alt={`The rebounder with ${color} bungees`} width={620} height={389} />
            <figcaption>Your real product photo. It changes with the colour, and the video is built from it.</figcaption>
          </figure>
          <Pick label="Length" hint="15 seconds is a good start" value={c.length} items={lengths} onChange={length => set({ length })} />
          <Pick label="Where it will run" value={c.shape} items={SHAPES} onChange={shape => set({ shape })} />
        </div>
        <div className="chs-col">
          <div className="chs-field" role="group" aria-label="Bungee colour">
            <h3>Bungee colour<small>{color}</small></h3>
            <div className="chs-colors">
              {FRAME_COLORS.map(x => <button key={x.id} type="button" aria-label={x.id} title={x.id} aria-pressed={x.id === color} style={{ background: x.hex }} onClick={() => set({ color: x.id })} />)}
            </div>
          </div>
          <WhoPicker who={c.who} people={people} suggestions={suggestions} error={peopleError} onChange={who => set({ who })} onAdded={onAdded} />
          <Pick label="Voice" value={c.voice} items={VOICES} onChange={voice => set({ voice })} />
          {c.voice === "own" && <p className="chs-note">You add your recording once the script is ready.</p>}
          {c.voice === "none" && <p className="chs-note">Captions tell the story.</p>}
        </div>
      </div>
      <MoreOptions c={c} set={set} />
    </div>
  );
}
