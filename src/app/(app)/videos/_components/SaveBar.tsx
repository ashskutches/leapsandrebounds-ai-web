"use client";
/** Above a saved video: the way back, its name, whether everything is saved, and what to do when somebody else changed it. */
import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Check, CloudOff, Loader2 } from "lucide-react";
import { errorText } from "@/app/lib/api";
import { changeCard, openVideo, renameVideo, save, saveAsCopy, useOpenVideo } from "../_hooks/useVideoDraft";
import { describe, videoName } from "../saved";

function Status({ state, error }: { state: string; error: string | null }) {
  if (state === "new") return <span className="vs-save">Not saved yet</span>;
  if (state === "saved") return <span className="vs-save"><Check size={14} /> Saved</span>;
  if (state === "conflict" || state === "gone" || error) return <button type="button" className="vs-save is-bad" onClick={() => void save()} data-tip={error ?? "See below"}><CloudOff size={14} /> Not saved</button>;
  return <span className="vs-save"><Loader2 size={14} className="spin" /> Saving</span>;
}

export default function SaveBar({ onOpen }: { onOpen: (id: string) => void }) {
  const v = useOpenVideo();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const act = async (run: () => Promise<unknown>) => {
    setBusy(true); setProblem(null);
    try { await run(); } catch (err) { setProblem(errorText(err, "That did not work. Try again.")); }
    setBusy(false);
  };
  const copy = () => act(async () => onOpen(await saveAsCopy(v.key)));
  return (
    <>
      <div className="vs-bar">
        <Link href="/videos" className="btn btn-quiet btn-sm"><ArrowLeft size={15} /> All videos</Link>
        <h1>Video Studio</h1>
        <span className="grow" />
        <span role="status"><Status state={v.state} error={v.error} /></span>
        <input className="input" value={v.name} maxLength={60} aria-label="Video name" placeholder={videoName({ name: "", title: describe(v.draft).title })} onChange={e => renameVideo(e.target.value)} />
      </div>
      {problem && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{problem}</span></div>}
      {v.refused && v.error && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span><strong>This could not be saved.</strong> {v.error} It will be tried again when you change something.</span></div>}
      {v.state === "conflict" && (
        <div className="notice notice-bad" role="alert"><AlertCircle size={16} />
          <span><strong>Somebody else changed this video.</strong> Your changes are still here, but they are not saved.</span>
          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void act(() => openVideo(v.key, false))}>Load theirs</button>
          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void copy()}>Keep mine as a copy</button>
        </div>
      )}
      {v.state === "gone" && (
        <div className="notice notice-bad" role="alert"><AlertCircle size={16} />
          <span><strong>This video was deleted.</strong> What you see is only in this browser.</span>
          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void copy()}>Save it as a new video</button>
        </div>
      )}
      {v.archived && v.state !== "conflict" && v.state !== "gone" && (
        <div className="notice"><AlertCircle size={16} /><span>This video is archived. It is out of the list, but you can still work on it.</span>
          <button type="button" className="btn btn-sm" disabled={busy || v.state !== "saved"} onClick={() => void act(async () => { await changeCard(v.key, { archived: false }); await openVideo(v.key); })}>Restore</button></div>
      )}
    </>
  );
}
