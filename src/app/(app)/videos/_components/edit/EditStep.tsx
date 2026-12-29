"use client";
/** Step 7: the finished video in the editor, already cut together. The editor itself knows nothing of videos, prices or servers. */
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Download, Loader2, RotateCcw } from "lucide-react";
import { ApiError, api, del, errorText, post, put } from "@/app/lib/api";
import { Confirm } from "@/components/Dialog";
import { VideoEditor, type Media, type Project } from "@/components/video-editor";
import { FILE_MAX, beingMade, type EditCard, type EditedFile } from "../../editing";
import { activeVideo } from "../../_hooks/useVideoDraft";

const POLL_MS = 3_000, HIDDEN_MS = 15_000, /** Links to files last six hours. */ REFRESH_MS = 4 * 60 * 60_000;

export default function EditStep() {
  const [id] = useState(activeVideo), at = `/admin/studio/videos/${id}`;
  // Another `open` is another editor: it reads the project once.
  const [card, setCard] = useState<EditCard | null>(null), [open, setOpen] = useState(0), [media, setMedia] = useState<Media[]>([]);
  const [file, setFile] = useState<EditedFile | null>(null), [error, setError] = useState<string | null>(null), [clash, setClash] = useState(false), [asking, setAsking] = useState(false), [busy, setBusy] = useState(false);
  const version = useRef(0);

  const take = useCallback((c: EditCard) => { version.current = c.version; setCard(c); setMedia(c.media); setFile(c.export); setClash(false); setError(null); setOpen(n => n + 1); }, []);
  const load = useCallback(async () => {
    try { take(await api<EditCard>(`${at}/edit`, { cache: "no-store" })); } catch (err) { setError(errorText(err, "The editor could not be opened.")); }
  }, [at, take]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { const t = setInterval(() => { api<EditCard>(`${at}/edit`, { cache: "no-store" }).then(c => setMedia(c.media), () => undefined); }, REFRESH_MS); return () => clearInterval(t); }, [at]);

  const working = beingMade(file);
  useEffect(() => {
    if (!working) return;
    let t: ReturnType<typeof setTimeout>, dead = false;
    const look = () => { t = setTimeout(async () => { try { const r = await api<{ export: EditedFile }>(`${at}/export`, { cache: "no-store" }); if (!dead) setFile(now => ({ ...r.export, current: now?.current ?? r.export.current })); } catch { /* a bad moment: ask again */ } if (!dead) look(); }, document.hidden ? HIDDEN_MS : POLL_MS); };
    look();
    return () => { dead = true; clearTimeout(t); };
  }, [working, at]);

  const save = async (project: Project) => {
    try { version.current = (await put<{ version: number }>(`${at}/edit`, { version: version.current, project })).version; }
    catch (err) { if (err instanceof ApiError && err.code === "studio_video_conflict") setClash(true); throw err; }
    setFile(f => (f?.current ? { ...f, current: false } : f));
  };
  const upload = async (f: File): Promise<Media> => {
    const kind = f.type.startsWith("video/") ? "video" : f.type.startsWith("image/") ? "image" : "audio";
    if (f.size > FILE_MAX) throw new Error("This file is larger than 24 MB. Make it shorter or smaller first.");
    const place = await post<{ id: string; url: string }>(`${at}/files`, { kind, name: f.name.slice(0, 120) });
    // Straight to the storage: a film is too large to go through the app.
    const sent = await fetch(place.url, { method: "PUT", headers: { "content-type": f.type || "application/octet-stream" }, body: f }).catch(() => null);
    if (!sent?.ok) throw new Error("The file could not be sent. Check your connection and try again.");
    return (await post<{ media: Media }>(`${at}/files/${place.id}`, {})).media;
  };
  const make = async (project: Project) => { const r = await post<{ export: EditedFile }>(`${at}/export`, { project }); setFile({ ...r.export, current: true }); };
  const again = async () => { setBusy(true); try { take(await del<EditCard>(`${at}/edit`)); setAsking(false); } catch (err) { setError(errorText(err, "It could not be done. Try again.")); setAsking(false); } setBusy(false); };

  if (!card) return error ? <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => void load()}>Try again</button></div> : <div className="skeleton" style={{ height: 560 }} aria-busy="true" />;
  return (
    <div className="ed">
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      {clash && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span><strong>Somebody else changed this edit.</strong> Your last changes are not saved.</span><button type="button" className="btn btn-sm" onClick={() => void load()}>Load theirs</button></div>}
      {card.newer && !clash && <div className="notice notice-brand"><AlertCircle size={16} /><span>The video was made again after this edit was begun. The new shots are under Media. You can also begin again from the new video.</span><button type="button" className="btn btn-sm" onClick={() => setAsking(true)}>Begin again</button></div>}
      <VideoEditor key={open} project={card.project} media={media} onSave={save} onUpload={upload} onExport={make} exportName="Make the video" />
      {file && (
        <section className="mk-whole" aria-label="Your edited video">
          {working ? <div className="notice notice-brand" role="status"><Loader2 size={16} className="spin" /><span>Making your edited video. It takes about a minute, and you can go on editing or close the page.</span></div>
            : file.status === "failed" ? <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{file.note}</span></div>
            : file.url && (
              <div className="mk-film">
                <video key={file.url} src={file.url} controls playsInline preload="metadata" aria-label="Your edited video" />
                <div className="pv-side"><h3>Your edited video</h3>
                  <p>{file.seconds} seconds. {file.current ? <><Check size={14} /> This is your edit as it is now.</> : "You changed something since. Press Make the video again to put it in."}</p>
                  {file.download && <p><a className="btn btn-primary" href={file.download} download><Download size={16} /> Download MP4</a></p>}
                </div>
              </div>
            )}
        </section>
      )}
      <div className="ed-foot">
        <p>Your changes stay in the editor and never change the script, the shots or your approval. Your own files can be up to 24 MB each. Only add music and films you have the rights to use.</p>
        <button type="button" className="btn btn-sm" onClick={() => setAsking(true)}><RotateCcw size={14} /> Begin again</button>
      </div>
      {asking && <Confirm title="Begin again?" body="The editor goes back to the finished video as it was made. Your changes in the editor are lost. Files you added and videos you made stay." action="Begin again" busy={busy} onConfirm={() => void again()} onClose={() => setAsking(false)} />}
    </div>
  );
}
