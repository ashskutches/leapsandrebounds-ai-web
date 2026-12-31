"use client";
/** Opens the video named in the address, or a new one, which gets its address with its first save. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, RefreshCw } from "lucide-react";
import { ApiError, TTL, errorText, useCached } from "@/app/lib/api";
import type { StudioOptions } from "../../studio/lib";
import { activeVideo, openNew, openVideo, useOpenVideo } from "../_hooks/useVideoDraft";
import SaveBar from "./SaveBar";
import VideoStudio from "./VideoStudio";

const idIn = (path: string) => /^\/videos\/([0-9a-f-]{36})$/i.exec(path)?.[1]?.toLowerCase() ?? null;

export default function SavedWorkspace() {
  const router = useRouter();
  const inAddress = idIn(usePathname());
  const { data, error: unread } = useCached<StudioOptions>("/admin/studio/options", TTL.options);
  const video = useOpenVideo();
  const [open, setOpen] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ text: string; missing: boolean } | null>(null);
  const [again, setAgain] = useState(0);
  const off = !!data && !data.features?.video_saving;
  useEffect(() => { if (off) router.replace("/videos"); }, [off, router]);

  useEffect(() => {
    if (off || (open && open === (inAddress ?? open))) return;
    let dead = false;
    const t = setTimeout(async () => {
      if (dead) return;
      setFailed(null);
      if (!inAddress) { setOpen(openNew()); return; }
      try { await openVideo(inAddress); if (!dead) setOpen(inAddress); }
      catch (err) { if (!dead) setFailed({ text: errorText(err, "This video could not be opened."), missing: err instanceof ApiError && err.status === 404 }); }
    }, 0);
    return () => { dead = true; clearTimeout(t); };
  }, [inAddress, open, off, again]);

  // The address changes without a new page, so typing is not interrupted.
  const { key, onServer } = video;
  useEffect(() => { if (open && open === key && onServer && !inAddress) window.history.replaceState(null, "", `/videos/${key}${window.location.search}`); }, [open, key, onServer, inAddress]);

  if (failed) return (
    <div className="empty bl-empty" role="alert">
      <AlertCircle size={26} /><strong>{failed.missing ? "This video no longer exists" : "This video could not be opened"}</strong>
      <p>{failed.missing ? "It may have been deleted by somebody in your team." : failed.text}</p>
      <div className="ic-inline">
        {!failed.missing && <button type="button" className="btn" onClick={() => setAgain(n => n + 1)}><RefreshCw size={16} /> Try again</button>}
        <Link href="/videos" className="btn"><ArrowLeft size={16} /> All videos</Link>
      </div>
    </div>
  );
  if (!open || open !== activeVideo() || (!data && !unread)) return <div className="skeleton" style={{ height: 480 }} aria-busy="true" />;
  return <div className="vs-saved"><SaveBar onOpen={id => { setOpen(id); window.history.replaceState(null, "", `/videos/${id}${window.location.search}`); }} /><VideoStudio key={open} titled thumbnails={!!data?.features?.video_thumbnails} /></div>;
}
