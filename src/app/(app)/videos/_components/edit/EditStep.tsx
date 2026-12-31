"use client";
/** Step 6: the finished video in the editor, already cut together. The editor itself knows nothing of videos, prices or servers. */
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, RotateCcw } from "lucide-react";
import { ApiError, api, del, errorText, post, put } from "@/app/lib/api";
import { Confirm } from "@/components/Dialog";
import { useGenerating } from "@/components/LeaveWarning";
import { VideoEditor, type Media, type Project } from "@/components/video-editor";
import { FILE_MAX, beingMade, type EditCard, type EditedFile } from "../../editing";
import type { MakingCard } from "../../making";
import { saveFile } from "../../_hooks/saveFile";
import { activeVideo } from "../../_hooks/useVideoDraft";

const POLL_MS = 3_000, /** Links to files last six hours. */ REFRESH_MS = 4 * 60 * 60_000;

export default function EditStep() {
  const [id] = useState(activeVideo), at = `/admin/studio/videos/${id}`;
  // Another `open` is another editor: it reads the project once.
  const [card, setCard] = useState<EditCard | null>(null), [open, setOpen] = useState(0), [media, setMedia] = useState<Media[]>([]);
  const [error, setError] = useState<string | null>(null), [clash, setClash] = useState(false), [asking, setAsking] = useState(false), [busy, setBusy] = useState(false);
  const version = useRef(0);
  // The file made last, and what it was made from: the same edit is not made twice.
  const file = useRef<EditedFile | null>(null), from = useRef<Project | null>(null), here = useRef(true);
  const [doing, setDoing] = useState<"" | "making" | "saved">("");
  useGenerating("video", doing === "making");
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const take = useCallback((c: EditCard) => { version.current = c.version; setCard(c); setMedia(c.media); file.current = c.export; from.current = c.export?.current && c.export.status !== "failed" ? c.project : null; setDoing(""); setClash(false); setError(null); setOpen(n => n + 1); }, []);
  const load = useCallback(async () => {
    try { take(await api<EditCard>(`${at}/edit`, { cache: "no-store" })); } catch (err) { setError(errorText(err, "The editor could not be opened.")); }
  }, [at, take]);
  useEffect(() => { const t = setTimeout(() => void load(), 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { const t = setInterval(() => { api<EditCard>(`${at}/edit`, { cache: "no-store" }).then(c => setMedia(c.media), () => undefined); }, REFRESH_MS); return () => clearInterval(t); }, [at]);

  const save = async (project: Project) => {
    try { version.current = (await put<{ version: number }>(`${at}/edit`, { version: version.current, project })).version; }
    catch (err) { if (err instanceof ApiError && err.code === "studio_video_conflict") setClash(true); throw err; }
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
  /** One press: the file is made if this edit has none yet, and then saved on the person's computer. */
  const download = async (project: Project) => {
    setDoing("making");
    try {
      let url: string | null | undefined;
      // Nothing was ever changed, so it is the finished video itself.
      if (!version.current && project === card!.project) url = (await api<MakingCard>(`${at}/make`, { cache: "no-store" })).make?.cut?.download;
      if (!url) {
        if (from.current !== project || !file.current) {
          file.current = (await post<{ export: EditedFile }>(`${at}/export`, { project })).export; from.current = project;
        }
        while (beingMade(file.current)) {
          await new Promise(r => setTimeout(r, POLL_MS));
          if (!here.current) return;
          // A bad moment: ask again.
          file.current = await api<{ export: EditedFile }>(`${at}/export`, { cache: "no-store" }).then(r => r.export, () => file.current);
        }
        if (file.current?.status === "failed") { from.current = null; throw new Error(file.current.note); }
        url = file.current?.download;
      }
      if (!url) throw new Error("The file could not be found. Try again.");
      await saveFile(url, id);
      setDoing("saved");
    } catch (err) { setDoing(""); throw err; }
  };
  const again = async () => { setBusy(true); try { take(await del<EditCard>(`${at}/edit`)); setAsking(false); } catch (err) { setError(errorText(err, "It could not be done. Try again.")); setAsking(false); } setBusy(false); };

  if (!card) return error ? <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" className="btn btn-sm" onClick={() => void load()}>Try again</button></div> : <div className="skeleton" style={{ height: 560 }} aria-busy="true" />;
  return (
    <div className="ed">
      {error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
      {clash && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span><strong>Somebody else changed this edit.</strong> Your last changes are not saved.</span><button type="button" className="btn btn-sm" onClick={() => void load()}>Load theirs</button></div>}
      {card.newer && !clash && <div className="notice notice-brand"><AlertCircle size={16} /><span>The video was made again after this edit was begun. The new shots are under Media. You can also begin again from the new video.</span><button type="button" className="btn btn-sm" onClick={() => setAsking(true)}>Begin again</button></div>}
      <div className="ed-foot">
        <p role="status">{doing === "making" ? <><Loader2 size={14} className="spin" /> Making your video. It takes about a minute, and then it downloads by itself. Stay on this page.</>
          : doing === "saved" ? <><Check size={14} /> Your video was downloaded.</>
          : "Your script and approval stay as they are. Add your own files up to 24 MB each, and only what you have the rights to use."}</p>
        <button type="button" className="btn btn-sm" onClick={() => setAsking(true)}><RotateCcw size={14} /> Begin again</button>
      </div>
      <VideoEditor key={open} project={card.project} media={media} onSave={save} onUpload={upload} onExport={download} exportName="Download MP4" />
      {asking && <Confirm title="Begin again?" body="The editor goes back to the finished video as it was made. Your changes in the editor are lost. Files you added and videos you made stay." action="Begin again" busy={busy} onConfirm={() => void again()} onClose={() => setAsking(false)} />}
    </div>
  );
}
