"use client";
/** Step 7: a thumbnail, for whoever wants one. The video itself is downloaded in Edit, with or without one. */
import { useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { api, errorText } from "@/app/lib/api";
import type { EditCard } from "../../editing";
import { newestOf, type Thumbnail } from "../../thumbnails";
import { useThumbnails } from "../../_hooks/useThumbnails";
import { editSaved, forgetLost, rememberFile, saveEdit, useVideoFile } from "../../_hooks/useVideoFile";
import { activeVideo } from "../../_hooks/useVideoDraft";
import ThumbnailMaker from "./ThumbnailMaker";
import ThumbnailResult from "./ThumbnailResult";

const /** Links to files last six hours. */ REFRESH_MS = 4 * 60 * 60_000;

export default function ThumbnailStep() {
  const [id] = useState(activeVideo), file = useVideoFile(id), thumbs = useThumbnails(id), { load: loadThumbs, page } = thumbs;
  const [card, setCard] = useState<EditCard | null>(null), [error, setError] = useState<string | null>(null), [lost, setLost] = useState<Awaited<ReturnType<typeof editSaved>>>(null);
  /** The one that is looked at. Null is a new one, and undefined is not decided yet. */
  const [at, setAt] = useState<string | null | undefined>(undefined), [from, setFrom] = useState<Thumbnail | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      // The editor may still be saving what was changed a moment ago. The thumbnail is made from that.
      setLost(await editSaved(id));
      const [c, p] = await Promise.all([api<EditCard>(`/admin/studio/videos/${id}/edit`, { cache: "no-store" }), loadThumbs()]);
      rememberFile(id, c); setCard(c);
      if (p) setAt(x => (x === undefined ? newestOf(p.thumbnails)[0]?.id ?? null : x));
    } catch (err) { setError(errorText(err, "This step could not be opened. You can still download your video in Edit.")); }
  }, [id, loadThumbs]);
  useEffect(() => { const t = setTimeout(() => void load(), 0), every = setInterval(() => void load(), REFRESH_MS); return () => { clearTimeout(t); clearInterval(every); }; }, [load]);
  const saveAgain = async () => {
    if (!lost) return;
    try { await saveEdit(id, lost.version, lost.project); await load(); } catch (err) { setError(errorText(err, "Your last change could still not be saved.")); }
  };

  const chosen = page?.thumbnails.find(t => t.id === at);
  return (
    <div className="th">
      {[error, file.error, thumbs.error].filter(Boolean).map(e => <div key={e} className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{e}</span>{(error || !page) && <button type="button" className="btn btn-sm" onClick={() => void load()}>Try again</button>}</div>)}
      {lost && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span><strong>Your last change in Edit was not saved.</strong> {lost.clash ? "Somebody else changed this edit. What you see here is theirs." : "What you see here is the edit before it."}</span>
        {lost.clash ? <button type="button" className="btn btn-sm" onClick={() => { forgetLost(id); setLost(null); }}>Go on with theirs</button> : <button type="button" className="btn btn-sm" onClick={() => void saveAgain()}>Save it again</button>}</div>}
      {!card || !page || at === undefined ? !error && !thumbs.error && <div className="skeleton" style={{ height: 520 }} aria-busy="true" />
        : chosen ? <ThumbnailResult project={card.project} key={chosen.root} t={chosen} all={page.thumbnails} thumbs={thumbs} videoId={id} onOpen={x => { thumbs.clear(); setAt(x); }} onNew={x => { thumbs.clear(); setFrom(x ?? null); setAt(null); }} />
        : <ThumbnailMaker key={from?.id ?? "new"} card={card} page={page} from={from} thumbs={thumbs} onMade={setAt} />}
    </div>
  );
}
