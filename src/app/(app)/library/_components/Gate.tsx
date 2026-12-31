"use client";
/** Waits for what the API has switched on, and says so when the library is not. */
import type { ReactNode } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { TTL, useCached } from "@/app/lib/api";
import type { StudioOptions } from "../../studio/lib";

export default function Gate({ children }: { children: (videos: boolean, thumbnails: boolean) => ReactNode }) {
  const { data, error } = useCached<StudioOptions>("/admin/studio/options", TTL.options);
  if (error && !data) return <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>The library could not load: {error}</span></div>;
  if (!data) return <div className="skeleton" style={{ height: 480 }} aria-busy="true" />;
  if (!data.features?.library) return <div className="bw-gone"><strong>The library is not turned on yet</strong><Link href="/studio" className="btn">Back to Image Studio</Link></div>;
  return children(!!data.features.video_saving, !!data.features.video_thumbnails);
}
