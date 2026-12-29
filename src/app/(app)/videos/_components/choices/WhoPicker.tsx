"use client";
import { useState } from "react";
import { Ban, Cat, Dog, PawPrint, Plus, UserRound, type LucideIcon } from "lucide-react";
import type { Avatar } from "../../../studio/lib";
import { Photo } from "../../../studio/_components/workspace/bits";
import { ANIMAL_MAX, savedPerson, type Who } from "../../choices";
import { favoritesFirst } from "../../scenarios";
import TileActions from "../TileActions";
import NewPersonDialog from "./NewPersonDialog";

const OTHERS: { kind: "anyone" | "dog" | "cat" | "animal" | "none"; label: string; icon: LucideIcon }[] = [
  { kind: "anyone", label: "Anyone", icon: UserRound }, { kind: "dog", label: "A dog", icon: Dog }, { kind: "cat", label: "A cat", icon: Cat },
  { kind: "animal", label: "Other animal", icon: PawPrint }, { kind: "none", label: "No one", icon: Ban },
];

/** Changes a saved person for the whole team. Null removes them. */
export type EditPerson = (id: string, to: { name?: string; favorite?: boolean } | null) => Promise<unknown>;

/** A saved person, somebody new, an animal, or nobody. */
export default function WhoPicker({ who, people, suggestions, error, onChange, onAdded, onEdit }: {
  who: Who; people: Avatar[] | undefined; suggestions: string[]; error: string | null; onChange: (w: Who) => void; onAdded: (a: Avatar) => void; /** Without it, people can only be chosen. */ onEdit?: EditPerson;
}) {
  const [adding, setAdding] = useState(false);
  const saved = savedPerson(who, people ?? []);
  // With nobody saved, the default is anyone.
  const kind = who.kind === "saved" && people && !saved ? "anyone" : who.kind;
  return (
    <div className="chs-field" role="group" aria-label="Who is in it">
      <h3>Who is in it<small>A saved person keeps the same face in every shot</small></h3>
      <div className="chs-who">
        {!people && !error && [0, 1, 2].map(i => <span key={i} className="skeleton" aria-busy="true" />)}
        {/* Favourites, then oldest first, so a tile keeps its place when somebody is added. */}
        {people && favoritesFirst(people.toReversed()).map(p => (
          <div key={p.id} className="vs-tile"><button type="button" aria-pressed={saved?.id === p.id} title={p.description} onClick={() => onChange({ kind: "saved", id: p.id, name: p.name })}>
            <i><Photo src={p.image_url} alt="" width={180} /></i><span>{p.name}</span>
          </button>
          {onEdit && <TileActions name={p.name} max={40} favorite={!!p.favorite} onFavorite={favorite => onEdit(p.id, { favorite })} onRename={name => onEdit(p.id, { name })} onRemove={() => onEdit(p.id, null)}
            removing="They are deleted for the whole team, in Image Studio too, and cannot be brought back. Videos already made do not change, but one still in progress with this person will need new previews." />}
          </div>
        ))}
        {OTHERS.map(({ kind: k, label, icon: Icon }) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => { if (kind !== k) onChange(k === "animal" ? { kind: k, text: "" } : { kind: k }); }}>
            <i><Icon size={30} strokeWidth={1.75} /></i><span>{label}</span>
          </button>
        ))}
        <button type="button" className="is-new" onClick={() => setAdding(true)}><i><Plus size={26} /></i><span>New person</span></button>
      </div>
      {error && !people && <p className="chs-note">Your saved people could not be loaded: {error}</p>}
      {who.kind === "animal" && <input className="input" autoFocus={!who.text} value={who.text} maxLength={ANIMAL_MAX} aria-label="Which animal" placeholder="e.g. a small white rabbit" onChange={e => onChange({ kind: "animal", text: e.target.value })} />}
      {adding && <NewPersonDialog suggestions={suggestions} onClose={() => setAdding(false)} onAdded={a => { onAdded(a); onChange({ kind: "saved", id: a.id, name: a.name }); setAdding(false); }} />}
    </div>
  );
}
