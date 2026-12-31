/**
 * The steps of Video Studio, in order. The line of steps and the panel both
 * read this list, so a step is named and described in one place.
 */

export type StepId = "scenario" | "choices" | "prompt" | "previews" | "video" | "edit" | "thumbnail";

export interface Step {
  id: StepId;
  /** Short name, for the line of steps. */
  label: string;
  /** One line, shown when it is pointed at. */
  blurb: string;
  /** Heading and introduction of the panel under the steps. */
  title: string;
  intro?: string; /** Its heading is only for screen readers. */ bare?: true;
  /** The button that leads on, when it does more than open the next step. */
  go?: string;
}

export const STEPS: readonly Step[] = [
  { id: "scenario", label: "Scenario", blurb: "Choose the kind of video, write the script and pick a background.", title: "Your script and its scenario", intro: "The whole video is made from your script." },
  { id: "choices", label: "Choices", blurb: "Pick the rebounder, the colour, the person and the length.", title: "Pick the rebounder, colour and person", intro: "Everything is already chosen for you. Change only what you want.", go: "Write my prompt" },
  { id: "prompt", label: "Prompt", blurb: "Read the hook, the middle and the outro. Change anything you like.", title: "Review the prompt", intro: "The studio turns your choices into one prompt with a hook, a middle and an outro. You can change it, add to it, or ask for a new one.", go: "Show me 6 previews" },
  { id: "previews", label: "Previews", blurb: "See six images in the order of the video, then approve them or say what to change.", title: "See your previews and approve", intro: "Press an image if something is wrong with it." },
  { id: "video", label: "Video", blurb: "Your full video is made in one go and checked against the real product.", title: "Your video", intro: "" },
  { id: "edit", label: "Edit", blurb: "Trim it and change the captions, voice and music, then download it.", title: "Edit and download", intro: "Your video opens already cut together. Change what you like, then press Download MP4. Editing is free." },
];

/** The last one, for a server that makes thumbnails. Nobody has to do it. */
const THUMBNAIL: Step = { id: "thumbnail", label: "Thumbnail", blurb: "Optional. Make a picture for the front of your video.", title: "Thumbnail", bare: true };
const ALL: readonly Step[] = [...STEPS, THUMBNAIL];
export const stepsFor = (thumbnails: boolean): readonly Step[] => (thumbnails ? ALL : STEPS);

/** Approving and exporting had steps of their own. A link to one opens the step where it is now. */
const MOVED: Record<string, StepId> = { decision: "previews", export: "edit" };
/** Where a step sits in the list. An unknown or missing id is the first step, so an old link still opens. */
export function stepIndex(id: string | null | undefined): number {
  return Math.max(0, ALL.findIndex(s => s.id === (MOVED[id ?? ""] ?? id)));
}
