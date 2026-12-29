"use client";
import { TTL, useCached } from "@/app/lib/api";
import type { StudioOptions } from "../../../studio/lib";
import { ACTIONS, CAMERAS, CAPTIONS, CTA_MAX, DEFAULTS, MUSIC, OFFER_MAX, SIZES, VOICE_LIST, isPerson, type Choices, type VoiceList } from "../../choices";
import Pick from "./Pick";

const KEYS = ["size", "action", "light", "mood", "theme", "camera", "music", "captions", "goal", "offer", "cta"] as const;
const FROM_SCENARIO = { id: "", label: "From the scenario" };

/** What most people never need. The line beside the title says when something in here was changed. */
export default function MoreOptions({ c, set }: { c: Choices; set: (change: Partial<Choices>) => void }) {
  // Light, mood, colour theme and goal are Image Studio's own lists, so both studios offer the same.
  const { data: options } = useCached<StudioOptions>("/admin/studio/options", TTL.options), sound = useCached<VoiceList>(VOICE_LIST, TTL.list);
  const question = (id: string) => [FROM_SCENARIO, ...(options?.questions?.find(q => q.id === id)?.options ?? [])];
  const themes = options?.themes ?? [], goals = options?.goals ?? [];
  const changed = KEYS.filter(k => c[k] !== DEFAULTS[k]).length;
  return (
    <details className="chs-more">
      <summary><span>More options</span><small>{changed ? `${changed} changed` : "Size, light, camera, music and offer"}</small></summary>
      <div className="chs-more-body">
        <Pick label="Rebounder size" value={c.size} items={SIZES} onChange={size => set({ size })} />
        {isPerson(c.who) && <Pick label="What the person does" value={c.action} items={ACTIONS} onChange={action => set({ action })} />}
        <Pick label="Camera movement" value={c.camera} items={CAMERAS} onChange={camera => set({ camera })} />
        <Pick label="Light" value={c.light} items={question("light")} onChange={light => set({ light })} />
        <Pick label="Mood" value={c.mood} items={question("mood")} onChange={mood => set({ mood })} />
        <Pick label="Colour theme" hint="For the room, clothes and light" value={c.theme} onChange={theme => set({ theme })}
          items={[FROM_SCENARIO, ...themes.map(t => ({ id: t.id, title: t.description, label: <span className="chs-theme"><b>{t.swatches.map(x => <i key={x} style={{ background: x }} />)}</b>{t.name}</span> }))]} />
        <Pick label="Music" value={c.music} items={MUSIC} onChange={music => set({ music })} />
        {c.music !== "none" && sound.data && !sound.data.music && <p className="chs-note">Made-up music is off on this server. You can add your own track in the Video step.</p>}
        <Pick label="Caption style" value={c.captions} items={CAPTIONS} onChange={captions => set({ captions })} />
        {goals.length > 0 && <Pick label="Goal" value={c.goal} items={goals.map(g => ({ id: g.id, label: g.label, title: g.hint }))} onChange={goal => set({ goal })} />}
        <div className="chs-words">
          <div className="field"><label className="field-label" htmlFor="chs-offer">Offer</label><input id="chs-offer" className="input" value={c.offer} maxLength={OFFER_MAX} placeholder="Optional, e.g. 20% off this week" onChange={e => set({ offer: e.target.value })} /></div>
          <div className="field"><label className="field-label" htmlFor="chs-cta">Call to action</label><input id="chs-cta" className="input" value={c.cta} maxLength={CTA_MAX} placeholder="Optional, e.g. Find your bounce" onChange={e => set({ cta: e.target.value })} /></div>
        </div>
        {changed > 0 && <button type="button" className="link" onClick={() => set(Object.fromEntries(KEYS.map(k => [k, DEFAULTS[k]])))}>Put these back to how they were</button>}
      </div>
    </details>
  );
}
