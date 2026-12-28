"use client";
/** Start from what works for competitors: Image Studio's research, giving back one idea for the video. */
import { useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
import Dialog from "@/components/Dialog";
import { INITIAL_STATE, type StudioOptions } from "../../../studio/lib";
import { toBrief } from "../../../studio/batches";
import ResearchDialog from "../../../studio/_components/research/ResearchDialog";
import { ResearchStatus } from "../../../studio/_components/research/ResearchSection";
import { useResearch } from "../../../studio/_hooks/useResearch";
import type { VideoDraft } from "../../draft";
import { changeDraft } from "../../_hooks/useVideoDraft";
import Way from "./Way";

/** Research writes its ideas for a brief. Nothing about the video is chosen yet, so it gets the one a new picture starts with. */
const FORM = { ...INITIAL_STATE, mode: "image" as const };

export default function CompetitorStart({ draft, options, error }: { draft: VideoDraft; options: StudioOptions | undefined; error: string | null }) {
  const on = !!options?.features?.research;
  const r = useResearch(on);
  const [open, setOpen] = useState<"" | "status" | "report">("");
  const brief = useMemo(() => toBrief(FORM, false), []);
  const { active = null, run = null } = r.latest ?? {};
  const idea = draft.research;

  return (
    <Way title="Competitor analysis" on={draft.start === "research"} onUse={idea ? () => changeDraft({ start: "research" }) : undefined}>
      {idea ? <p className="scn-idea">{idea.idea || idea.text}</p> : <p>See what is working for bellicon, JumpSport and BCAN, then get three ideas from it.</p>}
      {options && !on ? <p className="scn-off">Not turned on for this server yet.</p>
        : error && !options ? <p className="scn-off">Not available right now: {error}</p>
        : <button type="button" className="btn btn-sm" disabled={!on} onClick={() => setOpen(run?.fresh && !active ? "report" : "status")}>
            {active ? <><Loader2 size={15} className="spin" /> Research is running</> : <><Search size={15} /> {idea ? "Choose another idea" : "See what works"}</>}
          </button>}
      {open === "status" && (
        <Dialog label="Competitor analysis" className="scn-research" onClose={() => setOpen("")}>
          <ResearchStatus r={r} onView={() => setOpen("report")} />
        </Dialog>
      )}
      {open === "report" && run && options && (
        <ResearchDialog key={run.id} runId={run.id} r={r} purpose="video" form={{ s: FORM, research: idea }} brief={brief} options={options} startLayout={FORM.layout}
          onApply={next => { changeDraft({ start: "research", research: next.research }); setOpen(""); }} onClose={() => setOpen("")} />
      )}
    </Way>
  );
}
