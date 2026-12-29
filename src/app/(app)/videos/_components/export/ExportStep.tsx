"use client";
/**
 * Step 7: the finished video, to watch once more and download. Without an edit it is the video as
 * it was made. With one, the edited file is made here by itself, which costs nothing.
 */
import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2, Scissors } from "lucide-react";
import { api, errorText, post } from "@/app/lib/api";
import { beingMade, saved, type EditCard, type EditedFile } from "../../editing";
import type { MakingCard } from "../../making";
import { activeVideo } from "../../_hooks/useVideoDraft";
import DownloadButton from "../DownloadButton";

const POLL_MS = 3_000, HIDDEN_MS = 15_000;

export default function ExportStep({ shape, onEdit }: { shape: string; onEdit: () => void }) {
  const [id] = useState(activeVideo), at = `/admin/studio/videos/${id}`;
  const [made, setMade] = useState<MakingCard["make"] | undefined>(), [edit, setEdit] = useState<EditCard | null>(null), [file, setFile] = useState<EditedFile | null>(null);
  const [error, setError] = useState<string | null>(null), [lost, setLost] = useState(false), [picked, setPicked] = useState<"edit" | "made" | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      // A change made a moment ago in the editor is still on its way.
      setLost(!await saved(id));
      const [m, e] = await Promise.all([api<MakingCard>(`${at}/make`, { cache: "no-store" }), api<EditCard>(`${at}/edit`, { cache: "no-store" })]);
      setMade(m.make); setEdit(e); setFile(e.export);
    } catch (err) { setError(errorText(err, "Your video could not be opened.")); }
  }, [id, at]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);

  const edited = !!edit && edit.version > 0;
  // An edit of an earlier video is not what somebody means who has just made a new one.
  const show = !edited ? "made" : picked ?? (edit.newer ? "made" : "edit");
  const working = beingMade(file), ready = !!file && file.status === "done" && file.current && !!file.url, failed = file?.status === "failed" && file.current;
  const make = useCallback(async () => {
    if (!edit) return;
    setError(null);
    try { setFile({ ...(await post<{ export: EditedFile }>(`${at}/export`, { project: edit.project })).export, current: true }); }
    catch (err) { setError(errorText(err, "Your edited video could not be made.")); }
  }, [at, edit]);
  const needed = show === "edit" && !working && !ready && !failed && !error;
  useEffect(() => { if (!needed) return; const t = setTimeout(() => void make(), 0); return () => clearTimeout(t); }, [needed, make]);
  useEffect(() => {
    if (!working) return;
    let t: ReturnType<typeof setTimeout>, dead = false;
    const look = () => { t = setTimeout(async () => {
      try {
        const r = await api<{ export: EditedFile }>(`${at}/export`, { cache: "no-store" });
        // Which edit it was made from is only known together with the edit.
        if (!dead) { if (beingMade(r.export)) setFile(now => ({ ...r.export, current: !!now?.current })); else await load(); }
      } catch { /* a bad moment: ask again */ }
      if (!dead) look();
    }, document.hidden ? HIDDEN_MS : POLL_MS); };
    look();
    return () => { dead = true; clearTimeout(t); };
  }, [working, at, load]);

  if (made === undefined) return error ? <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => void load()}>Try again</button></div> : <div className="skeleton" style={{ height: 460 }} aria-busy="true" />;
  const film = show === "edit" ? (ready ? { url: file.url!, download: file.download, seconds: file.seconds } : null) : made?.cut?.url ? { ...made.cut, url: made.cut.url } : null;
  return (
    <div className="ed">
      {lost && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span><strong>Your last change was not saved,</strong> so it is not in this video. Go back to the editor and make it again.</span><button type="button" className="btn btn-sm" onClick={onEdit}>Open the editor</button></div>}
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => void load()}>Try again</button></div>}
      {edited && (
        <div className="ic-chips" role="group" aria-label="Which video">
          <button type="button" className="chip" aria-pressed={show === "edit"} onClick={() => setPicked("edit")}>With my edits</button>
          <button type="button" className="chip" aria-pressed={show === "made"} onClick={() => setPicked("made")}>Without edits</button>
        </div>
      )}
      {show === "edit" && failed && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{file!.note}</span><button type="button" className="btn btn-sm" onClick={() => void make()}>Try again</button></div>}
      {show === "edit" && !failed && !ready && !error && <div className="notice notice-brand" role="status"><Loader2 size={16} className="spin" /><span>Putting your edits into the video. It takes about a minute, costs nothing, and goes on if you close the page.</span></div>}
      {film ? (
        <section className="mk-whole" aria-label="Your video"><div className="mk-film">
          <video key={film.url} src={film.url} controls playsInline preload="metadata" aria-label="Your video" style={{ aspectRatio: (show === "edit" ? edit!.project.format : shape).replace(":", " / ") }} />
          <div className="pv-side"><h3>Your video is ready</h3>
            <p>{film.seconds} seconds, {show === "edit" ? "with your edits." : "as it was made."}</p>
            <div className="ic-inline">{film.download && <DownloadButton url={film.download} />}<button type="button" className="btn" onClick={onEdit}><Scissors size={16} /> Edit it</button></div>
          </div>
        </div></section>
      ) : show === "made" && <div className="notice"><AlertCircle size={16} /><span>This video is not in one file yet. Finish it in the Video step first.</span></div>}
    </div>
  );
}
