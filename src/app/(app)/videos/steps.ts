/**
 * The eight steps of Video Studio, in order. The line of steps and the panel both
 * read this list, so a step is named and described in one place.
 */

export type StepId = "scenario" | "choices" | "prompt" | "previews" | "decision" | "video" | "edit" | "export";

export interface Step {
  id: StepId;
  /** Short name, for the line of steps. */
  label: string;
  /** One line, shown when it is pointed at. */
  blurb: string;
  /** Heading and introduction of the panel under the steps. */
  title: string;
  intro: string;
  /** The button that leads on, when it does more than open the next step. */
  go?: string;
}

export const STEPS: readonly Step[] = [
  { id: "scenario", label: "Scenario", blurb: "Pick a picture of what the video should show, or describe your own.", title: "Choose a scenario", intro: "You start with pictures, not a form. Pick one and carry on." },
  { id: "choices", label: "Choices", blurb: "Pick the rebounder, the colour, the person and the length.", title: "Pick the rebounder, colour and person", intro: "Everything is already chosen for you. Change only what you want.", go: "Write my prompt" },
  { id: "prompt", label: "Prompt", blurb: "Read the prompt and the short script. Change anything you like.", title: "Review the prompt", intro: "The studio turns your choices into a clear prompt and a short script. You can change it, add to it, or ask for a new one.", go: "Show me 6 previews" },
  { id: "previews", label: "Previews", blurb: "See six images in the order of the video, before paying for any video.", title: "See six preview images", intro: "Always six, in the order of the video. This is where you judge if it is on the right track." },
  { id: "decision", label: "Decision", blurb: "Approve the previews, or say what to change.", title: "Approve or reject", intro: "Video is only made after you approve, with the price shown first." },
  { id: "video", label: "Video", blurb: "Approved previews become moving shots, each checked against the real product.", title: "The video is made", intro: "It takes a few minutes and runs in the background. You can close the page." },
  { id: "edit", label: "Edit", blurb: "Trim, reorder and change the captions, voice and music.", title: "Edit your video", intro: "The video opens already cut together, with captions, voice and music in place. Editing is free." },
  { id: "export", label: "Export", blurb: "Check the score, then download every shape with its post text.", title: "Score, export and use it", intro: "One last look, then download. Nothing is posted without a person approving it." },
];

/** Where a step sits in the list. An unknown or missing id is the first step, so an old link still opens. */
export function stepIndex(id: string | null | undefined): number {
  return Math.max(0, STEPS.findIndex(s => s.id === id));
}
