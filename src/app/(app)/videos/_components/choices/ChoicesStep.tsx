"use client";
/** Step 2: the rebounder, its colour, who is in the video, and how long it is. All of it is chosen already. */
import { TTL, useCached } from "@/app/lib/api";
import { FRAME_COLORS, type Avatar } from "../../../studio/lib";
import RebounderPicker from "@/components/rebounder/RebounderPicker";
import { LENGTHS, SHAPES, SPEAKERS, chooseSpeaker, hasCast, isMadeVoice, isPerson, VOICES, VOICE_LIST, rebounderPicture, type Choices, type VoiceList } from "../../choices";
import { colorOf, type VideoDraft } from "../../draft";
import { changeDraft } from "../../_hooks/useVideoDraft";
import MoreOptions from "./MoreOptions";
import OwnPictureNote from "./OwnPictureNote";
import Pick from "./Pick";
import WhoPicker, { type EditPerson } from "./WhoPicker";

const lengths = LENGTHS.map(id => ({ id: id as number, label: `${id} s` }));

export default function ChoicesStep({ draft, people, suggestions, peopleError, onAdded, onEdit }: {
  draft: VideoDraft; /** Undefined while they load. */ people: Avatar[] | undefined; suggestions: string[]; peopleError: string | null; onAdded: (a: Avatar) => void; onEdit: EditPerson;
}) {
  const c = draft.choices, logo = c.kind === "logo", cast = hasCast(c), color = colorOf(draft);
  // Where the server has no voice, there is nothing to hear and nothing to say about it.
  const { data: heard } = useCached<VoiceList>(VOICE_LIST, TTL.list), sample = heard?.voices.find(v => v.choice === c.voice && v.sample);
  const set = (change: Partial<Choices>) => changeDraft(d => ({ ...d, choices: { ...d.choices, ...change } }));
  return (
    <div className="chs">
      <OwnPictureNote draft={draft} />
      <div className="chs-two">
        <div className="chs-col">
          <RebounderPicker color={color} size={c.size === "48" ? "48" : "40"} view={c.view} onView={view => set({ view })} onSize={size => set({ size })} photo={rebounderPicture(color)}
            kept="Every image and the whole video show the rebounder from exactly this angle." free="The video starts from this angle, then the camera moves around the rebounder." />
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
          {cast && <p className="chs-note">Your script decides who is in it. The person you pick here plays the main part.</p>}
          {!logo && <WhoPicker who={c.who} people={people} suggestions={suggestions} error={peopleError} onChange={who => set({ who })} onAdded={onAdded} onEdit={onEdit} />}
          {!logo && <Pick label={cast ? "Voice of the narrator" : "Voice"} value={c.voice} items={VOICES} onChange={voice => set({ voice })} />}
          {cast && isMadeVoice(c.voice) && <p className="chs-note">The people in it speak for themselves, each with a voice of their own.</p>}
          {logo && <p className="chs-note">A logo animation has nobody in it and no voice. It ends on your real logo.</p>}
          {heard?.in_video && isMadeVoice(c.voice) && !cast && isPerson(c.who) && <Pick label="Who says the script" value={c.speaker ?? "narrator"} items={SPEAKERS} onChange={to => changeDraft(d => ({ ...d, choices: chooseSpeaker(d.choices, to) }))} />}
          {heard?.in_video && isMadeVoice(c.voice) && !cast && <p className="chs-note">{c.speaker && isPerson(c.who) ? "They speak to the camera and their lips match your script." : "A voice speaks your script over the video."} The voice is made together with the video.</p>}
          {sample && <div className="chs-hear"><span>Hear {sample.name}</span><audio key={sample.sample} src={sample.sample!} controls preload="none" aria-label={`A sample of ${sample.name}`} /></div>}
          {c.voice === "own" && <p className="chs-note">You add your recording in the Edit step.</p>}
          {c.voice === "none" && !logo && <p className="chs-note">Captions tell the story.</p>}
        </div>
      </div>
      <MoreOptions c={c} set={set} />
    </div>
  );
}
