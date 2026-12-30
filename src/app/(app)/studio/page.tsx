"use client";
/** Image Studio's front door: the batch list, or the browser-only workspace while batches are switched off in the API. */
import { AlertCircle } from "lucide-react";
import BatchList from "./_components/list/BatchList";
import { StudioSkeleton } from "./_components/workspace/bits";
import BrowserWorkspace from "./_components/workspace/BrowserWorkspace";
import { useStudioData } from "./_hooks/useStudioData";

export default function StudioPage() {
  const { data, setData, loadError } = useStudioData();
  if (loadError) return <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>Image Studio could not load: {loadError}</span></div>;
  if (!data) return <StudioSkeleton />;
  if (data.options.features?.batches) return <BatchList library={!!data.options.features.library} />;
  return <BrowserWorkspace data={data} setData={setData} />;
}
