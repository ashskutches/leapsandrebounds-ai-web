"use client";
/**
 * Video Studio: the heading, a line of steps, and the open step's
 * panel under them. The open step is in the address (?step=prompt), so
 * refresh, Back and a shared link all keep the person's place.
 */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TTL, del, invalidate, patch, useCached } from "@/app/lib/api";
import { useGenerating } from "@/components/LeaveWarning";
import type { Avatar } from "../../studio/lib";
import { missing } from "../choices";
import { colorOf, reach, scenarioMissing, scenarioName, summary } from "../draft";
import { reachDecided } from "../decision";
import { going, makingNote } from "../making";
import { MADE, NUMBERS, notMade, outOfDate, previewsMissing } from "../previews";
import { needsWriting, promptInput, promptMissing, versionOf } from "../prompt";
import { stepIndex, stepsFor } from "../steps";
import { isChosen } from "../scenarios";
import { useScenarios } from "../_hooks/useScenarios";
import { useFollowOwnPictures } from "../_hooks/useOwnPicture";
import { startMaking, useMakingWork } from "../_hooks/useMaking";
import { makePreviews, useFollowPreviews } from "../_hooks/usePreviewWork";
import { askForPrompt, usePromptWork } from "../_hooks/usePromptWork";
import { activeVideo, readDraft, readOpen, useOpenVideo, useVideoDraft } from "../_hooks/useVideoDraft";
import ChoicesStep from "./choices/ChoicesStep";
import DecisionStep from "./decision/DecisionStep";
import PreviewsStep from "./previews/PreviewsStep";
import PromptStep from "./prompt/PromptStep";
import EditStep from "./edit/EditStep";
import ThumbnailStep from "./thumbnail/ThumbnailStep";
import VideoStep from "./video/VideoStep";
import ScenarioStep from "./scenario/ScenarioStep";
import Stepper from "./Stepper";
import StepPanel from "./StepPanel";

const PREVIEWS = stepIndex("previews"), VIDEO = stepIndex("video"), EDIT = stepIndex("edit");

export default function VideoStudio({ titled = false, thumbnails = false }: { /** The name of the page is above it already. */ titled?: boolean; /** This server makes thumbnails. Known before this opens, so a link to that step is not sent back. */ thumbnails?: boolean }) {
  const draft = useVideoDraft(), steps = stepsFor(thumbnails);
  const asked = stepIndex(useSearchParams().get("step"));
  const { approval } = useOpenVideo(), last = reachDecided(draft, reach(draft, steps.length), PREVIEWS, approval);
  const current = Math.min(asked, last);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  // A link to a step that is not open yet lands on the first one. A step that closes while it is
  // open, such as the video once new pictures are on their way, leaves the person at the last open one.
  const arrived = useRef(false);
  useEffect(() => {
    const open = reachDecided(readDraft(), reach(readDraft(), steps.length), PREVIEWS, readOpen(activeVideo()).approval);
    if (asked > open) {
      if (arrived.current) moveFocus.current = true;
      window.history.replaceState(null, "", `?step=${steps[arrived.current ? open : 0]!.id}`);
    }
    arrived.current = true;
  }, [asked, last, steps]);

  const open = (index: number) => {
    const step = steps[index];
    if (step && index !== current && index <= last) window.history.pushState(null, "", `?step=${step.id}`);
  };

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [current]);

  const saved = useCached<{ avatars: Avatar[]; suggestions?: string[] }>("/admin/studio/avatars", TTL.list);
  // Added on this page. The stored list is dropped, so the next visit reads the new one.
  const [added, setAdded] = useState<Avatar[]>([]);
  // Changed on this page, as the server answered. Null is removed.
  const [changed, setChanged] = useState<Record<string, Avatar | null>>({});
  const people = saved.data && [...added.filter(a => !saved.data!.avatars.some(x => x.id === a.id)), ...saved.data.avatars].flatMap(a => { const now = a.id in changed ? changed[a.id] : a; return now ? [now] : []; });
  const editPerson = async (id: string, to: { name?: string; favorite?: boolean } | null) => {
    const now = to ? (await patch<{ avatar: Avatar }>(`/admin/studio/avatars/${id}`, to)).avatar : (await del(`/admin/studio/avatars/${id}`), null);
    invalidate("/admin/studio/avatars"); setChanged(x => ({ ...x, [id]: now }));
  };
  const scenarios = useScenarios(draft.ownPictures);
  const addPerson = (a: Avatar) => { invalidate("/admin/studio/avatars"); setAdded(x => [a, ...x]); };

  const { busy } = usePromptWork(), making = useMakingWork();
  const input = people ? promptInput(draft, colorOf(draft), people) : null;
  const toWrite = needsWriting(draft, input), /** None yet, or all of them are of an older script. */ toMake = !draft.previews.job && (notMade(draft).length === MADE || (!!input && outOfDate(draft, input).length === MADE));
  useFollowPreviews(draft.previews.job?.id);
  useFollowOwnPictures(draft.ownJob.map(j => j.id).join(" "));
  // How far the video is, is only followed while its step is open.
  useGenerating("video", making.busy || (current === VIDEO && going(making.card?.make)));
  useGenerating("prompt", !!busy);
  useGenerating("images", !!draft.previews.job || draft.ownJob.length > 0);
  // Back and Next change what is under the button, so focus goes to the new step's heading.
  const walk = (index: number) => {
    moveFocus.current = true; open(index);
    if (current === 1 && index === 2 && toWrite && people) void askForPrompt("write", people);
    if (current === 2 && index === 3 && toMake && people) void makePreviews(NUMBERS, people);
    if (current === PREVIEWS && index === VIDEO && approval?.holds && !approval.started) void startMaking();
  };

  const chosen = scenarioName(draft) && (scenarios.shown.find(t => isChosen(draft, t))?.title ?? scenarioName(draft));
  const look = versionOf(draft)?.checks.filter(c => c.ok === false).length ?? 0;
  const promptNote = busy ? "Working on the words" : promptMissing(draft) ?? (look ? `Ready, but ${look === 1 ? "one check needs" : `${look} checks need`} a look` : "Ready for the previews");
  const note = current === 0 ? scenarioMissing(draft) ?? `Chosen: ${chosen}` : current === 1 ? missing(draft.choices) ?? `${chosen}. ${summary(draft, people ?? [])}` : current === 2 ? promptNote
    : current === PREVIEWS ? (busy ? "Working on the words" : null) ?? previewsMissing(draft, input) ?? (approval?.holds ? "Approved" : draft.previews.marks.length ? `${draft.previews.marks.length} marked` : "Approve it to go on") : current === VIDEO ? makingNote(making.card?.make) : current === EDIT ? "Every change is saved by itself" : "Optional";
  // What is open here may still be held back by something on this step: words being written, or pictures that no longer match.
  const held = (current === 2 && !!busy) || (current === PREVIEWS && (!!busy || !!previewsMissing(draft, input) || !approval?.holds));
  const go = current === 1 && !toWrite ? "Next: Prompt" : current === 2 && !toMake ? "Next: Previews" : current === PREVIEWS && approval?.holds && !approval.started ? "Make my video" : undefined;
  return (
    <div className="vs">
      {!titled && <header className="vs-head"><h1>Video Studio</h1></header>}
      <Stepper steps={steps} current={current} last={last} onOpen={open} />
      <StepPanel steps={steps} current={current} last={held ? current : last} headingRef={heading} onWalk={walk} note={note} go={go}>
        {current === 0 ? <ScenarioStep draft={draft} people={people} scenarios={scenarios} />
          : current === 1 ? <ChoicesStep draft={draft} people={people} suggestions={saved.data?.suggestions ?? []} peopleError={saved.error} onAdded={addPerson} onEdit={editPerson} />
          : current === 2 ? <PromptStep draft={draft} people={people} />
          : current === PREVIEWS ? <PreviewsStep draft={draft} people={people}>
            <DecisionStep key={draft.versionAt} draft={draft} people={people} suggestions={saved.data?.suggestions ?? []} peopleError={saved.error} onAdded={addPerson} onSent={() => heading.current?.focus()} />
          </PreviewsStep>
          : current === VIDEO ? <VideoStep draft={draft} onDecision={() => walk(PREVIEWS)} />
          : current === EDIT ? <EditStep />
          : <ThumbnailStep />}
      </StepPanel>
    </div>
  );
}
