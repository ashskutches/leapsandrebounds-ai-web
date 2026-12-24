"use client";
/** Everything a batch has made, newest round first. Pictures still being made hold their place, so nothing jumps when they arrive. */
import { AlertCircle, Ban, FileText, Loader2, RefreshCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { ago, imageWorking, type BatchImage, type Round } from "../../batches";

const DOING: Record<string, string> = { pending: "Waiting", generating: "Making", checking: "Checking" };

function Tile({ image, n, on, onPick }: { image: BatchImage; n: number; on: boolean; onPick: () => void }) {
  const kind = image.kind === "edited" ? "Changed" : image.kind === "redo" ? "Made again" : `Image ${n}`;
  if (image.status === "ready") {
    const said = image.verdict === "approved" ? ", approved" : image.verdict === "rejected" ? ", turned down" : "";
    return (
      <button type="button" className="rd-tile" aria-pressed={on} onClick={onPick} aria-label={`${kind}${said}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image.thumb_url ?? image.url ?? ""} alt="" loading="lazy" />
        {image.verdict && <span className="rd-verdict" data-v={image.verdict} aria-hidden="true">{image.verdict === "approved" ? <ThumbsUp size={12} /> : <ThumbsDown size={12} />}</span>}
      </button>
    );
  }
  const failed = image.status === "failed";
  return (
    <button type="button" className={`rd-tile is-${failed ? "failed" : image.status === "cancelled" ? "off" : "working"}`} aria-pressed={on} onClick={onPick} aria-label={`${kind}: ${failed ? "failed" : DOING[image.status] ?? "cancelled"}`}>
      {failed ? <AlertCircle size={18} /> : image.status === "cancelled" ? <Ban size={18} /> : <Loader2 size={18} className="spin" />}
      <small>{failed ? "Failed" : DOING[image.status] ?? "Cancelled"}</small>
    </button>
  );
}

export default function Rounds({ rounds, current, onPick, onRetry, onCancel, onBrief, busy }: {
  rounds: Round[]; current: string | null; onPick: (id: string) => void; onRetry: () => void; onCancel: () => void; onBrief: (r: Round) => void; busy: boolean;
}) {
  return (
    <div className="rd" aria-label="Everything made in this batch">
      {rounds.map((r, i) => {
        const shown = r.images.filter(x => x.status !== "cancelled");
        const failed = shown.filter(x => x.status === "failed").length;
        const waiting = shown.some(x => x.status === "pending");
        return (
          <section key={r.id} className="rd-round" aria-label={`Round ${r.number}`}>
            <header>
              <strong>Round {r.number}</strong>
              <small suppressHydrationWarning>{[ago(r.created_at), r.requested_by, r.research_direction ? "Research used" : ""].filter(Boolean).join(" · ")}</small>
              <span className="grow" />
              <button type="button" className="link" onClick={() => onBrief(r)} aria-label={`Brief for round ${r.number}`}><FileText size={14} /> Brief</button>
              {i === 0 && failed > 0 && !shown.some(x => imageWorking(x.status)) && <button type="button" className="link" onClick={onRetry} disabled={busy}><RefreshCw size={14} /> Retry failed</button>}
              {waiting && <button type="button" className="link" onClick={onCancel} disabled={busy} data-tip="Stops images that have not started. One already being made will finish.">Cancel waiting</button>}
            </header>
            {shown.length ? <div className="rd-tiles">{shown.map((x, n) => <Tile key={x.id} image={x} n={n + 1} on={x.id === current} onPick={() => onPick(x.id)} />)}</div> : <small className="rd-none">Cancelled before it started.</small>}
          </section>
        );
      })}
    </div>
  );
}
