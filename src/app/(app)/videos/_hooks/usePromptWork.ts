"use client";
/** Asking for a prompt, a script or a check. Kept outside any component, so changing steps does not lose the answer. */
import { ApiError, errorText, post } from "@/app/lib/api";
import { SCRIPT_MAX, typeScript } from "../choices";
import { summaryOld, textNow } from "../detail";
import { colorOf } from "../draft";
import { addVersion, captionMax, countWords, isWritten, promptInput, spokenFits, spokenOnly, versionOf, type Version, type Written } from "../prompt";
import { newId } from "@/app/lib/new-id";
import { perVideo } from "./perVideo";
import { LOCAL, activeVideo, changeDraft, readDraft, readOpen } from "./useVideoDraft";

export type PromptMode = "write" | "script" | "check" | /** Written again, with what a check found put right. */ "fix";
interface Work { busy: "" | PromptMode | "reject" | "directions" | "direction"; error: string | null }
const IDLE: Work = { busy: "", error: null };
const work = perVideo<Work>(IDLE);
/** Shared with step 5, which writes new words after a no. */
export const promptWork = work;
export const usePromptWork = work.use;

/** Lines that were too long come back shorter. Nothing else about the parts is taken from a check. */
function shorter(mine: Version, out: Written): Version["beats"] | null {
  const less = (was: string, now: string) => (countWords(now) < countWords(was) && now.trim() ? now : was), c = mine.input.choices;
  const beats = mine.beats.map((b, i) => ({ ...b, says: countWords(spokenOnly(c, b.says)) > spokenFits(b.seconds) ? less(b.says, out.beats[i]!.says) : b.says, caption: countWords(b.caption) > captionMax(b.seconds) ? less(b.caption, out.beats[i]!.caption) : b.caption }));
  return beats.some((b, i) => b.says !== mine.beats[i]!.says || b.caption !== mine.beats[i]!.caption) ? beats : null;
}

/** A few cents each. Only ever called from a button. */
export async function askForPrompt(mode: PromptMode, people: readonly { id: string }[], key = activeVideo(), /** Not from a button: right after a check. */ byItself = false) {
  const d = readDraft(key), v = versionOf(d), input = promptInput(d, colorOf(d), people);
  if (work.get(key).busy || !input || (mode !== "write" && !v)) return;
  work.set(key, { busy: mode, error: null });
  try {
    const out = await post<Written>("/admin/studio/videos/prompt", {
      ...input, mode: mode === "fix" ? "script" : mode, ...(mode === "fix" ? { fix: v!.checks.filter(c => c.ok === false && !(byItself && c.id === "script")).map(c => c.note).join(" ").slice(0, 900) } : {}), ...(key === LOCAL ? {} : { video_id: key }), prompt: mode === "script" || mode === "fix" ? textNow(d) : v?.prompt ?? "", ...(mode === "check" ? { beats: v!.beats.map(({ name, shows, caption, says, camera }) => ({ name, shows, caption, says, camera })) } : {}),
    });
    if (!isWritten(out)) throw new Error("The answer could not be used. Try again.");
    changeDraft(now => (mode === "check"
      // The words stay the person's. New is what was found, and the summary when it was from before the last
      // changes. An approval covers the summary too, so under one it stays as it is.
      ? { ...now, versions: now.versions.map((x, i) => (i === now.versionAt ? { ...x, ...(shorter(x, out) ? { beats: shorter(x, out)! } : {}), checks: out.checks, reviewed: out.reviewed, ...(summaryOld(x) && out.prompt !== x.prompt && !readOpen(key).approval ? { prompt: out.prompt, scriptFor: out.prompt } : {}) } : x)) }
      : addVersion(now, { ...out, by: mode === "script" || mode === "fix" ? "person" : "claude", input, scriptFor: out.prompt, id: newId(), answers: null })), key);
    work.set(key, IDLE);
    // What a check finds is put right at once. Undo brings the words from before back. What is not as in the script of
    // step 1 is only said: the person may have taken it out themselves, and "Fix it for me" puts it back.
    if (mode === "check" && !readOpen(key).approval && out.checks.some(c => c.ok === false && c.id !== "script")) await askForPrompt("fix", people, key, true);
  } catch (err) {
    // An API from before this step answers 404 as well.
    const off = err instanceof ApiError && err.status === 404;
    work.set(key, { busy: "", error: off ? "Writing prompts is not turned on for this server yet." : errorText(err, "The prompt could not be written.") });
  }
}

// ── The script of step 1 ─────────────────────────────────────────────────────

const scripting = perVideo<{ busy: boolean; error: string | null; /** What stood there before. */ before: string | null }>({ busy: false, error: null, before: null });
export const useScriptWork = scripting.use;
/** A script from a few words, or a better one from the one that is there. */
export async function askForScript(idea: string) {
  const key = activeVideo(), { kind, season, people, length, script = "" } = readDraft(key).choices;
  if (scripting.get(key).busy || idea.trim().length < 3) return;
  scripting.set(key, { busy: true, error: null, before: null });
  try {
    const out = await post<{ script: string }>("/admin/studio/videos/script", { idea: idea.slice(0, SCRIPT_MAX), length, ...(kind ? { kind } : {}), ...(season ? { season } : {}), ...(people ? { people } : {}), ...(key === LOCAL ? {} : { video_id: key }) });
    if (typeof out.script !== "string" || !out.script.trim()) throw new Error("The answer could not be used. Try again.");
    changeDraft(d => ({ ...d, choices: typeScript(d.choices, out.script) }), key);
    scripting.set(key, { busy: false, error: null, before: script });
  } catch (err) { scripting.set(key, { busy: false, error: errorText(err, "The script could not be written."), before: null }); }
}
export const scriptBack = () => { const key = activeVideo(), { before } = scripting.get(key); if (before !== null) changeDraft(d => ({ ...d, choices: typeScript(d.choices, before) }), key); scripting.set(key, { busy: false, error: null, before: null }); };
