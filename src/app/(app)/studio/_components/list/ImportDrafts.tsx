"use client";
/** Work saved in this browser before batches existed, offered once as batches. Local copies go only when the server has them. */
import { useState } from "react";
import { FolderInput, Loader2 } from "lucide-react";
import { INITIAL_STATE, deleteDraft, errorText, listDrafts, loadCurrent, openState, post, type CreatorState } from "../../lib";
import { stable, toBrief } from "../../batches";
import { isReworded } from "../../_hooks/useStudioForm";

const CURRENT = "lr-creator-current-v1";
interface Item { key: string; name: string; saved_at?: string; state: CreatorState }

/** A short number for a piece of text, so two different pieces of work never share a key. */
const sum = (t: string) => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 33) ^ c; } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; };

function found(): Item[] {
  const drafts: Item[] = listDrafts().map(d => ({ key: d.id, name: d.name, saved_at: d.savedAt, state: openState(d.state, true) }));
  // What was open and never saved as a draft counts too, when there is something in it.
  const now = loadCurrent();
  const inDraft = now && drafts.some(d => d.state.images[0]?.url === now.images[0]?.url && d.state.idea === now.idea);
  if (now && !inDraft && (now.images.length || now.idea.trim() || now.sceneEdited)) drafts.unshift({ key: `current-${sum(stable(now))}`, name: now.name, state: now });
  return drafts;
}
const cut = (v: string, n: number) => v.slice(0, n);

function payload({ key, name, saved_at, state }: Item) {
  const s = { ...INITIAL_STATE, ...state };
  const at = saved_at && !Number.isNaN(Date.parse(saved_at)) ? { saved_at: new Date(saved_at).toISOString() } : {};
  return {
    key: cut(key, 80), name: cut(name, 60), ...at, selected: s.selected, layers: s.layers,
    brief: toBrief({ ...s, headline: cut(s.headline, 60), subline: cut(s.subline, 110), cta: cut(s.cta, 30), drafts: Math.min(3, Math.max(1, s.drafts)) }, isReworded(s)),
    images: s.images.filter(i => /^https?:/.test(i.url)).slice(0, 12).map(i => ({ url: i.url, score: i.score, verdict: i.verdict, issues: i.issues ?? null })),
  };
}

export default function ImportDrafts({ onDone }: { onDone: (count: number) => void }) {
  const [items, setItems] = useState<Item[]>(found);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!items.length) return null;
  const n = items.length;

  const run = async () => {
    setBusy(true); setError(null);
    let done = 0;
    // One at a time: a draft that cannot be read does not hold back the others.
    for (const item of items) {
      try {
        await post("/admin/studio/batches/import", { drafts: [payload(item)] });
        if (item.key.startsWith("current-")) localStorage.removeItem(CURRENT); else deleteDraft(item.key);
        done++;
      } catch (err) { setError(errorText(err, "Some drafts could not be imported.")); }
    }
    setItems(found()); setBusy(false);
    if (done) onDone(done);
  };
  return (
    <div className="notice bl-import">
      <FolderInput size={16} />
      <span>{error ? <><strong>{n} draft{n === 1 ? " was" : "s were"} not imported.</strong> {error} Nothing was removed from this browser.</>
        : <><strong>You have {n} draft{n === 1 ? "" : "s"} in this browser.</strong> Import {n === 1 ? "it" : "them"} to see {n === 1 ? "it" : "them"} here and open {n === 1 ? "it" : "them"} anywhere.</>}</span>
      <button type="button" className="btn btn-sm" onClick={() => void run()} disabled={busy}>{busy ? <><Loader2 size={15} className="spin" /> Importing</> : `Import ${n} draft${n === 1 ? "" : "s"} from this browser`}</button>
    </div>
  );
}
