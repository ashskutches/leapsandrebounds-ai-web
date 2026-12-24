"use client";
/** What a round was made from, as it was when Generate was pressed. */
import Dialog from "@/components/Dialog";
import type { StudioOptions } from "../../lib";
import { ago, type Round } from "../../batches";
import { CopyButton } from "./bits";

export default function BriefDialog({ round, options, onClose }: { round: Round; options: StudioOptions; onClose: () => void }) {
  const f = round.form;
  const name = (list: { id: string; label: string }[], id: string | undefined) => list.find(x => x.id === id)?.label ?? id ?? "";
  const answer = (id: string) => { const v = f?.answers[id], q = options.questions.find(x => x.id === id); return v ? q?.options?.find(o => o.id === v)?.label ?? v : ""; };
  const rows: [string, string][] = f ? [
    ["Idea", f.idea], ["Goal", name(options.goals, f.goal)], ["Audience", name(options.audiences, f.audience)], ["Where it runs", name(options.placements, f.placement)],
    ["Rebounder", [f.pick?.name, f.color].filter(Boolean).join(", ")], ["Setting", answer("setting")], ["Person", answer("person")], ["Light", answer("light")], ["Inspiration", f.inspiration],
    ...(f.mode === "post" ? [["Words sit", name(options.layouts, f.layout)], ["Headline", f.headline || round.copy?.headline || ""], ["Supporting line", f.subline || round.copy?.subline || ""], ["Button", f.cta || round.copy?.cta || ""]] as [string, string][] : []),
  ] : [];
  const shown = rows.filter(([, v]) => v);
  const text = [...shown.map(([k, v]) => `${k}: ${v}`), "", `Prompt: ${round.scene}`, ...(round.research_direction ? ["", `Research direction: ${round.research_direction}`] : [])].join("\n");
  return (
    <Dialog label={`Brief for round ${round.number}`} onClose={onClose} className="bv" footer={<><span className="grow" /><CopyButton text={text} label="Copy the brief" /><button type="button" className="btn btn-primary" onClick={onClose}>Close</button></>}>
      <p className="ic-note">{[`Made ${ago(round.created_at)}`, round.requested_by && `by ${round.requested_by}`].filter(Boolean).join(" ")}. These are the settings this round was made with, whatever the form says now.</p>
      {!f && <p className="ic-note">The settings of this round were not kept. It was imported from a browser draft.</p>}
      <dl>{shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {round.scene && <><h4>Prompt</h4><p>{round.scene}</p></>}
      {round.research_direction && <><h4>Research direction</h4><p>{round.research_direction}</p></>}
    </Dialog>
  );
}
