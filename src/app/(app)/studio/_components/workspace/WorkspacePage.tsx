"use client";
/** Opens the batch named in the address, or an empty one. */
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { useStudioData } from "../../_hooks/useStudioData";
import BatchWorkspace from "./BatchWorkspace";
import { StudioSkeleton } from "./bits";

const idIn = (path: string) => /^\/studio\/([0-9a-f-]{36})$/.exec(path)?.[1] ?? null;

export default function WorkspacePage() {
  const router = useRouter();
  const inAddress = idIn(usePathname());
  const { data, setData, loadError } = useStudioData();
  const [seen, setSeen] = useState(inAddress);
  const [open, setOpen] = useState({ key: 0, id: inAddress });
  // A new batch gets its address on the first save, without starting over. Any other change of address opens another batch.
  if (inAddress !== seen) {
    setSeen(inAddress);
    if (inAddress !== open.id) setOpen({ key: open.key + 1, id: inAddress });
  }
  const off = !!data && !data.options.features?.batches;
  useEffect(() => { if (off) router.replace("/studio"); }, [off, router]);

  if (loadError) return <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>Image Studio could not load: {loadError}</span></div>;
  if (!data || off) return <StudioSkeleton />;
  return <BatchWorkspace key={open.key} startId={open.id} onCreated={id => setOpen(o => ({ ...o, id }))} data={data} setData={setData} />;
}
