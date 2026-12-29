"use client";
/** Saves a video on the person's computer with one press. A plain link to another address opens the video in the browser instead. */
import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { readDraft, readOpen, activeVideo } from "../_hooks/useVideoDraft";
import { describe, videoName } from "../saved";
import { fileName } from "../editing";

export default function DownloadButton({ url }: { /** A link that saves by itself, for when the file cannot be fetched here. */ url: string }) {
  const [busy, setBusy] = useState(false);
  const press = async () => {
    setBusy(true);
    try {
      const key = activeVideo(), r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const file = URL.createObjectURL(await r.blob()), a = document.createElement("a");
      a.href = file; a.download = fileName(videoName({ name: readOpen(key).name, title: describe(readDraft(key)).title }));
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(file), 60_000);
    } catch { window.location.assign(url); }
    setBusy(false);
  };
  return <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void press()}>{busy ? <><Loader2 size={16} className="spin" /> Downloading</> : <><Download size={16} /> Download MP4</>}</button>;
}
