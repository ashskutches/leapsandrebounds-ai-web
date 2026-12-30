"use client";
/**
 * Which model, and the yes. An approval covers exactly what is saved: change that, and it is asked for again.
 * Prices are not shown, by choice. The yes still carries the most that may be spent, and the API stops there.
 */
import { useState } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { TTL, useCached } from "@/app/lib/api";
import { firstQuote, type Quote } from "../../decision";
import type { VideoDraft } from "../../draft";
import { approve, quotePath, takeBack, useDecisionWork } from "../../_hooks/useDecision";
import { LOCAL, useOpenVideo } from "../../_hooks/useVideoDraft";

const day = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** What people know a model by. The API's own line about it is longer. */
const MODEL: Record<string, string> = { "kling-4.5": "Kling 4.5", "kling-3.0-pro": "Kling 3.0 Pro" };

export default function Approve({ draft, onNo }: { draft: VideoDraft; onNo: () => void }) {
  const { busy } = useDecisionWork(), { key, approval } = useOpenVideo();
  const { length, voice, music, kind } = draft.choices;
  const quotes = useCached<{ models: Quote[]; default: string }>(quotePath({ length, voice, music, ...(kind ? { kind } : {}) }), TTL.options);
  const [picked, setPicked] = useState<string | null>(null);
  const models = quotes.data?.models, q = models && (models.find(m => m.model === (picked ?? approval?.model)) ?? firstQuote(models, quotes.data!.default));
  const agreed = !!approval?.holds;

  if (agreed) {
    const label = models?.find(m => m.model === approval.model)?.label;
    return (
      <section className="dc-ask" aria-labelledby="dc-yes">
        <h3 id="dc-yes">Approved{approval.approved_by ? ` by ${approval.approved_by}` : ""}</h3>
        <p>{label ? `${label}, ` : ""}{day(approval.created_at)}</p>
        <div className="dc-row"><button type="button" className="btn" disabled={!!busy} onClick={() => void takeBack()}>Take the approval back</button></div>
      </section>
    );
  }
  return (
    <section className="dc-ask" aria-labelledby="dc-look">
      <h3 id="dc-look">Does the video look good so far?</h3>
      {approval && <div className="notice notice-brand"><AlertCircle size={16} /><span>Something was changed after {approval.approved_by ?? "somebody"} approved this video, so it needs a new yes.</span></div>}
      {quotes.error && !q ? <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{quotes.error}</span><button type="button" className="btn btn-sm" onClick={quotes.refresh}>Try again</button></div>
        : !q ? <div className="skeleton dc-wait-models" /> : <>
          <div className="dc-models" role="group" aria-label="How it is made">
            {models!.map(m => <button key={m.model} type="button" className="tile" aria-pressed={m.model === q.model} disabled={!!busy} onClick={() => setPicked(m.model)}><strong>{m.label}</strong><small>{MODEL[m.model] ?? m.model}</small></button>)}
          </div>
          {q.refused && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{q.refused}</span></div>}
        </>}
      {key === LOCAL && <div className="notice"><AlertCircle size={16} /><span>An approval is saved with the video, so it needs saving to be turned on for this server.</span></div>}
      <div className="dc-row">
        <button type="button" className="btn btn-primary" disabled={!q || !!q.refused || !!busy || key === LOCAL} onClick={() => { if (q) void approve(q).then(quotes.refresh); }}>{busy === "approving" ? <><Loader2 size={16} className="spin" /> Approving</> : <><Check size={16} /> Yes, approve</>}</button>
        <button type="button" className="btn" disabled={!!busy} onClick={onNo}>No, something is not right</button>
      </div>
    </section>
  );
}
