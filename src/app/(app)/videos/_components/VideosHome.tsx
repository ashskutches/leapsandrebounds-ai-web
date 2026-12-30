"use client";
/** Video Studio's front door: the team's videos, or the one in this browser while saving is switched off in the API. */
import { useEffect, useState } from "react";
import { TTL, useCached } from "@/app/lib/api";
import type { StudioOptions } from "../../studio/lib";
import { LOCAL, activeVideo, openLocal } from "../_hooks/useVideoDraft";
import VideoList from "./list/VideoList";
import VideoStudio from "./VideoStudio";

export default function VideosHome() {
  const { data, error } = useCached<StudioOptions>("/admin/studio/options", TTL.options);
  const saving = !!data?.features?.video_saving, known = !!data || !!error;
  const [ready, setReady] = useState(() => activeVideo() === LOCAL);
  useEffect(() => {
    if (!known || saving) return;
    const t = setTimeout(() => { openLocal(); setReady(true); }, 0);
    return () => clearTimeout(t);
  }, [known, saving]);
  if (saving) return <VideoList library={!!data?.features?.library} />;
  return known && ready ? <VideoStudio /> : <div className="skeleton" style={{ height: 480 }} aria-busy="true" />;
}
