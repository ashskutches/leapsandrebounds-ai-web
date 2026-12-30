"use client";
/** The price, and the yes. An approval covers exactly what is saved: change that, and it is asked for again. */
import { useState } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { TTL, useCached } from "@/app/lib/api";
import { firstQuote, money, type Quote } from "../../decision";
import type { VideoDraft } from "../../draft";
import { approve, quotePath, spentPath, takeBack, useDecisionWork } from "../../_hooks/useDecision";
import { LOCAL, useOpenVideo } from "../../_hooks/useVideoDraft";

const day = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** What the words and pictures of this video have used already. Not part of the price above. */
function Spent({ id }: { id: string }) {
  const { data } = useCached<{ usd: number }>(spentPath(id), 0);
  return data?.usd ? <p className="dc-hint">This video has used about {money(data.usd)} so far.</p> : null;
}

export default function Approve({ draft, onNo }: { draft: VideoDraft; onNo: () => void }) {
  const { busy } = useDecisionWork(), { key, approval } = useOpenVideo();
  const { length, voice, music } = draft.choices;
  const quotes = useCached<{ models: Quote[]; default: string }>(quotePath({ length, voice, music }), TTL.options);
  const [picked, setPicked] = useState<string | null>(null);
  const models = quotes.data?.models, q = models && (models.find(m => m.model === (picked ?? approval?.model)) ?? firstQuote(models, quotes.data!.default));
  const agreed = !!approval?.holds;

  if (agreed) {
    const label = models?.find(m => m.model === approval.model)?.label;
    return (
      <section className="dc-ask" aria-labelledby="dc-yes">
        <div className="notice notice-ok" role="status"><Check size={16} /><span><strong id="dc-yes">Approved{approval.approved_by ? ` by ${approval.approved_by}` : ""}, {day(approval.created_at)}.</strong> {label ? `${label}: ` : ""}{approval.shots === 1 ? "One full video" : `${approval.shots} moving shots`}, {approval.seconds} seconds and the end card, and never more than {money(approval.max_usd)} without asking you again.</span></div>
        <p className="dc-hint">{approval.started ? "" : "Nothing is made or paid for until you press Make my video. "}If you change the script, an image or a choice, you will be asked to approve it again.</p>
        <div className="dc-row"><button type="button" className="btn" disabled={!!busy} onClick={() => void takeBack()}>Take the approval back</button></div>
      </section>
    );
  }
  return (
    <section className="dc-ask" aria-labelledby="dc-look">
      <h3 id="dc-look">Does the video look good so far?</h3>
      {approval && <div className="notice notice-brand"><AlertCircle size={16} /><span>Something was changed after {approval.approved_by ?? "somebody"} approved this video, so it needs a new yes.</span></div>}
      {quotes.error && !q ? <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{quotes.error}</span><button type="button" className="btn btn-sm" onClick={quotes.refresh}>Try again</button></div>
        : !q ? <div className="skeleton dc-price" /> : <>
          <div className="dc-models" role="group" aria-label="How it is made">
            {models!.map(m => <button key={m.model} type="button" className="tile" aria-pressed={m.model === q.model} disabled={!!busy} onClick={() => setPicked(m.model)}><strong>{m.label}, about {money(m.estimate_usd)}</strong><small>{m.hint}</small></button>)}
          </div>
          <dl className="dc-price">
            {q.lines.map(l => <div key={l.label}><dt>{l.label}</dt><dd>{money(l.usd)}</dd></div>)}
            <div className="is-sum"><dt>About</dt><dd>{money(q.estimate_usd)}</dd></div>
            <div className="is-sum"><dt>Never more than</dt><dd>{money(q.max_usd)}</dd></div>
          </dl>
          <p className="dc-hint">The highest price leaves room for one more try if something goes wrong. Past it, you are asked first.</p>
          {key !== LOCAL && <Spent id={key} />}
          {q.refused && <div className="notice notice-bad" role="alert"><AlertCircle size={16} /><span>{q.refused}</span></div>}
        </>}
      {key === LOCAL && <div className="notice"><AlertCircle size={16} /><span>An approval is saved with the video, so it needs saving to be turned on for this server.</span></div>}
      <div className="dc-row">
        <button type="button" className="btn btn-primary" disabled={!q || !!q.refused || !!busy || key === LOCAL} onClick={() => { if (q) void approve(q).then(quotes.refresh); }}>{busy === "approving" ? <><Loader2 size={16} className="spin" /> Approving</> : <><Check size={16} /> Yes, approve{q ? ` up to ${money(q.max_usd)}` : ""}</>}</button>
        <button type="button" className="btn" disabled={!!busy} onClick={onNo}>No, something is not right</button>
      </div>
    </section>
  );
}
