"use client";
import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { saveFile } from "../_hooks/saveFile";
import { activeVideo } from "../_hooks/useVideoDraft";

/** Saves the video with one press. */
export default function DownloadButton({ url }: { /** A link that saves by itself, for when the file cannot be fetched here. */ url: string }) {
  const [busy, setBusy] = useState(false);
  const press = async () => { setBusy(true); await saveFile(url, activeVideo()); setBusy(false); };
  return <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void press()}>{busy ? <><Loader2 size={16} className="spin" /> Downloading</> : <><Download size={16} /> Download MP4</>}</button>;
}
