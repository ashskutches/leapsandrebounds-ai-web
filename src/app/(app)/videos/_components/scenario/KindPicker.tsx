"use client";
/** What kind of video it is. It decides who is in it, where it happens and what the script has to say. */
import { Cake, Lightbulb, MessagesSquare, Route, Sparkle, UserRound } from "lucide-react";
import { KINDS, SEASONS, chooseKind, type Kind } from "../../choices";
import type { VideoDraft } from "../../draft";
import { changeDraft } from "../../_hooks/useVideoDraft";
import Pick from "../choices/Pick";

const ICON: Record<Kind, typeof Cake> = { product: UserRound, talk: MessagesSquare, story: Route, seasonal: Cake, logo: Sparkle, free: Lightbulb };

export default function KindPicker({ draft }: { draft: VideoDraft }) {
  const c = draft.choices, kind = c.kind ?? "product", set = (change: object) => changeDraft(d => ({ ...d, choices: { ...d.choices, ...change } }));
  return (
    <section className="scn-kind">
      <h3>What do you want to make?</h3>
      <div className="scn-kinds" role="group" aria-label="Kind of video">
        {KINDS.map(k => { const Icon = ICON[k.id]; return (
          <button key={k.id} type="button" className="tile" aria-pressed={kind === k.id} onClick={() => changeDraft(d => ({ ...d, choices: chooseKind(d.choices, k.id) }))}><Icon size={20} /><span><strong>{k.label}</strong><small>{k.hint}</small></span></button>
        ); })}
      </div>
      {kind === "talk" && <Pick label="How many people talk" value={c.people ?? 2} items={[{ id: 2, label: "Two" }, { id: 3, label: "Three" }]} onChange={people => set({ people })} />}
      {kind === "seasonal" && <Pick label="Which season" value={c.season ?? "Christmas"} items={SEASONS.map(id => ({ id: id as string, label: id }))} onChange={season => set({ season })} />}
    </section>
  );
}
