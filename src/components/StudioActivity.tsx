"use client";
/**
 * The person's own Image Studio work, watched from every page: a count beside
 * the navigation link while it runs, and a message when a batch finishes.
 *
 * It looks once on opening and when something is started, then keeps looking only
 * while there is work, so an idle page asks for nothing.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { TTL, api, cached } from "@/app/lib/api";

interface Row { id: string; name: string; description: string; status: string; ready: number; failed: number; mine?: boolean }
const RUNNING_MS = 6_000, HIDDEN_MS = 30_000;

export function useStudioActivity(userId: string | undefined) {
  const [count, setCount] = useState(0);
  const [done, setDone] = useState<Row | null>(null);
  useEffect(() => {
    if (!userId) return;
    let dead = false, timer: ReturnType<typeof setTimeout> | undefined, watching = new Set<string>();
    const look = async () => {
      clearTimeout(timer);
      try {
        const options = await cached<{ features?: { batches: boolean } }>("/admin/studio/options", TTL.options);
        if (dead || !options.features?.batches) return;
        const { batches } = await api<{ batches: Row[] }>(`/admin/studio/batches/activity?user=${encodeURIComponent(userId)}&ids=${[...watching].join(",")}`, { cache: "no-store" });
        if (dead) return;
        const running = new Set(batches.filter(b => b.mine).map(b => b.id));
        const finished = batches.find(b => watching.has(b.id) && !running.has(b.id));
        // Not for the batch already on screen: its page shows it.
        if (finished && !window.location.pathname.endsWith(finished.id)) setDone(finished);
        watching = running;
        setCount(running.size);
      } catch { /* the next look will do */ }
      if (!dead && watching.size) timer = setTimeout(look, document.hidden ? HIDDEN_MS : RUNNING_MS);
    };
    void look();
    const start = () => void look();
    window.addEventListener("studio:work", start);
    return () => { dead = true; clearTimeout(timer); window.removeEventListener("studio:work", start); };
  }, [userId]);
  return { count, done, dismiss: () => setDone(null) };
}

export function StudioDone({ row, onClose }: { row: Row; onClose: () => void }) {
  const pathname = usePathname();
  useEffect(() => { const t = setTimeout(onClose, 12_000); return () => clearTimeout(t); }, [row, onClose]);
  if (pathname.endsWith(row.id)) return null;
  const name = row.name || row.description || "Your batch";
  return (
    <div className="toast toast-done" role="status">
      <CheckCircle2 size={16} />
      <span>{row.ready ? `${name.length > 50 ? `${name.slice(0, 49)}…` : name} is ready${row.failed ? `, with ${row.failed} failed` : ""}` : `${name} needs attention`}</span>
      <Link href={`/studio/${row.id}`} onClick={onClose}>Open</Link>
      <button type="button" onClick={onClose} aria-label="Dismiss"><X size={15} /></button>
    </div>
  );
}
