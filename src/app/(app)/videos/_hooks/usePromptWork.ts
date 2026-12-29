"use client";
/** Asking for a prompt, a script or a check. Kept outside any component, so changing steps does not lose the answer. */
import { ApiError, errorText, post } from "@/app/lib/api";
import { colorOf } from "../draft";
import { addVersion, isWritten, promptInput, versionOf, type Written } from "../prompt";
import { newId } from "@/app/lib/new-id";
import { perVideo } from "./perVideo";
import { LOCAL, activeVideo, changeDraft, readDraft } from "./useVideoDraft";

export type PromptMode = "write" | "script" | "check";
interface Work { busy: "" | PromptMode | "reject" | "directions" | "direction"; error: string | null }
const IDLE: Work = { busy: "", error: null };
const work = perVideo<Work>(IDLE);
/** Shared with step 5, which writes new words after a no. */
export const promptWork = work;
export const usePromptWork = work.use;

/** A few cents each. Only ever called from a button. */
export async function askForPrompt(mode: PromptMode, people: readonly { id: string }[]) {
  const key = activeVideo(), d = readDraft(key), v = versionOf(d), input = promptInput(d, colorOf(d), people);
  if (work.get(key).busy || !input || (mode !== "write" && !v)) return;
  work.set(key, { busy: mode, error: null });
  try {
    const out = await post<Written>("/admin/studio/videos/prompt", {
      ...input, mode, ...(key === LOCAL ? {} : { video_id: key }), prompt: v?.prompt ?? "", ...(mode === "check" ? { beats: v!.beats.map(({ name, shows, caption, says, camera }) => ({ name, shows, caption, says, camera })) } : {}),
    });
    if (!isWritten(out)) throw new Error("The answer could not be used. Try again.");
    changeDraft(now => (mode === "check"
      // The words stay the person's. Only what was found is new.
      ? { ...now, versions: now.versions.map((x, i) => (i === now.versionAt ? { ...x, checks: out.checks, reviewed: out.reviewed } : x)) }
      : addVersion(now, { ...out, by: mode === "script" ? "person" : "claude", input, scriptFor: out.prompt, id: newId(), answers: null })), key);
    work.set(key, IDLE);
  } catch (err) {
    // An API from before this step answers 404 as well.
    const off = err instanceof ApiError && err.status === 404;
    work.set(key, { busy: "", error: off ? "Writing prompts is not turned on for this server yet." : errorText(err, "The prompt could not be written.") });
  }
}
