"use client";
/** Asking for a prompt, a script or a check. Kept outside any component, so changing steps does not lose the answer. */
import { useSyncExternalStore } from "react";
import { ApiError, errorText, post } from "@/app/lib/api";
import { colorOf } from "../draft";
import { addVersion, isWritten, promptInput, versionOf, type Written } from "../prompt";
import { changeDraft, readDraft } from "./useVideoDraft";

export type PromptMode = "write" | "script" | "check";
interface Work { busy: "" | PromptMode; error: string | null }
const IDLE: Work = { busy: "", error: null };
let work = IDLE;
const watching = new Set<() => void>();
const tell = (next: Work) => { work = next; watching.forEach(f => f()); };
const subscribe = (f: () => void) => { watching.add(f); return () => { watching.delete(f); }; };
export const usePromptWork = () => useSyncExternalStore(subscribe, () => work, () => IDLE);

/** A few cents each. Only ever called from a button. */
export async function askForPrompt(mode: PromptMode, people: readonly { id: string }[]) {
  const d = readDraft(), v = versionOf(d), input = promptInput(d, colorOf(d), people);
  if (work.busy || !input || (mode !== "write" && !v)) return;
  tell({ busy: mode, error: null });
  try {
    const out = await post<Written>("/admin/studio/videos/prompt", {
      ...input, mode, prompt: v?.prompt ?? "", ...(mode === "check" ? { beats: v!.beats.map(({ name, shows, caption, says, camera }) => ({ name, shows, caption, says, camera })) } : {}),
    });
    if (!isWritten(out)) throw new Error("The answer could not be used. Try again.");
    changeDraft(now => (mode === "check"
      // The words stay the person's. Only what was found is new.
      ? { ...now, versions: now.versions.map((x, i) => (i === now.versionAt ? { ...x, checks: out.checks, reviewed: out.reviewed } : x)) }
      : addVersion(now, { ...out, by: mode === "script" ? "person" : "claude", input, scriptFor: out.prompt })));
    tell(IDLE);
  } catch (err) {
    // An API from before this step answers 404 as well.
    const off = err instanceof ApiError && err.status === 404;
    tell({ busy: "", error: off ? "Writing prompts is not turned on for this server yet." : errorText(err, "The prompt could not be written.") });
  }
}
