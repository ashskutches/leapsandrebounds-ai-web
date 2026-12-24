import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, PencilLine } from "lucide-react";
import { statusMeta, type BatchStatus } from "../../batches";

const ICON = { "": PencilLine, ok: CheckCircle2, warn: AlertTriangle, bad: AlertCircle, run: Loader2 };
/** Always words and an icon, never colour alone. */
export default function StatusBadge({ status }: { status: BatchStatus }) {
  const { label, tone } = statusMeta(status);
  const Icon = ICON[tone];
  return <span className={`badge bl-status${tone ? ` badge-${tone}` : ""}`}><Icon size={13} className={tone === "run" ? "spin" : ""} /> {label}</span>;
}
