"use client";
/** Step 5 at work: new words and pictures after a no, and the saved approval after a yes. */
import { ApiError, del, errorText, post } from "@/app/lib/api";
import { newId } from "@/app/lib/new-id";
import { inWords, rejections, type Answers, type Approval, type Direction, type Quote } from "../decision";
import type { Who } from "../choices";
import { colorOf, type VideoDraft } from "../draft";
import { NUMBERS } from "../previews";
import { addVersion, isWritten, promptInput, versionOf, type Written } from "../prompt";
import { perVideo } from "./perVideo";
import { makePreviews } from "./usePreviewWork";
import { promptWork } from "./usePromptWork";
import { activeVideo, changeDraft, readDraft, readOpen, save, setApproval, videoIdOf } from "./useVideoDraft";

type People = readonly { id: string }[];
const path = "/admin/studio/videos";

interface Work { busy: "" | "approving" | "taking"; error: string | null; /** Three other ways to tell it, until one is used. */ directions: Direction[] | null; /** Somebody else, for the way that is chosen. */ who: Who | null }
const IDLE: Work = { busy: "", error: null, directions: null, who: null };
const work = perVideo<Work>(IDLE);
export const useDecisionWork = work.use;

/** What the API needs, with somebody else in it when a different person was asked for. */
const inputWith = (d: VideoDraft, people: People, who: Who | null) => promptInput(who ? { ...d, choices: { ...d.choices, who } } : d, colorOf(d), people);

/** One question to Claude for this video. The words and the prompt step share one lock, so two answers never race. */
async function ask<T>(key: string, busy: "reject" | "directions" | "direction", people: People, who: Who | null, call: (base: Record<string, unknown>) => Promise<T>): Promise<T | null> {
  const d = readDraft(key), v = versionOf(d), input = inputWith(d, people, who);
  if (promptWork.get(key).busy || d.previews.job || !v || !input) return null;
  promptWork.set(key, { busy, error: null });
  work.set(key, { ...work.get(key), error: null });
  try {
    const out = await call({ ...input, prompt: v.prompt, ...videoIdOf(key) });
    promptWork.set(key, { busy: "", error: null });
    return out;
  } catch (err) {
    promptWork.set(key, { busy: "", error: null });
    work.set(key, { ...work.get(key), error: err instanceof ApiError && err.status === 404 ? "This is not turned on for this server yet." : errorText(err, "The words could not be written.") });
    return null;
  }
}

/** Puts new words in place and pays for the pictures that go with them. */
function putIn(key: string, out: Written | null, people: People, only: readonly number[], answers: Answers | null, input: ReturnType<typeof promptInput>, who: Who | null) {
  if (!out || !input) return;
  if (!isWritten(out)) { work.set(key, { ...work.get(key), error: "The answer could not be used. Try again." }); return; }
  changeDraft(d => {
    const now = addVersion(d, { ...out, by: "claude", input, scriptFor: out.prompt, id: newId(), answers });
    return { ...now, choices: who ? { ...now.choices, who } : now.choices, previews: { ...now.previews, marks: [] } };
  }, key);
  work.set(key, IDLE);
  void makePreviews(only, people, { key, fix: answers ? inWords(answers) : "" });
}

/** No, with what to change: new words, and new pictures only where they were named. Somebody else means all of them. */
export async function reject(answers: Answers, people: People, who: Who | null) {
  const key = activeVideo(), d = readDraft(key), v = versionOf(d), input = inputWith(d, people, who);
  const out = await ask<Written>(key, "reject", people, who, base => post(`${path}/reject`, {
    ...base, look: v!.look ?? "", beats: v!.beats.map(({ name, shows, caption, says, camera }) => ({ name, shows, caption, says, camera })), answers,
  }));
  putIn(key, out, people, answers.images.length && !who ? answers.images : NUMBERS, answers, input, who);
  return !!out;
}
/** The second no in a row: something else instead of the same thing once more. */
export async function askDirections(answers: Answers, people: People, who: Who | null) {
  const key = activeVideo(), before = rejections(readDraft(key));
  const out = await ask<{ directions: Direction[] }>(key, "directions", people, who, base => post(`${path}/directions`, { ...base, rejected: [...before, answers].slice(-6) }));
  if (out) work.set(key, { ...work.get(key), directions: out.directions, who });
}
export async function takeDirection(x: Direction, people: People) {
  const key = activeVideo(), { who } = work.get(key), input = inputWith(readDraft(key), people, who);
  const out = await ask<Written>(key, "direction", people, who, base => post(`${path}/prompt`, { ...base, mode: "write", direction: `${x.title}. ${x.what}`.slice(0, 600) }));
  putIn(key, out, people, NUMBERS, null, input, who);
  return !!out;
}
export const dropDirections = () => { const key = activeVideo(); work.set(key, { ...work.get(key), directions: null, who: null }); };

/** Yes, to what is saved, at the price on the screen. */
export async function approve(q: Quote) {
  const key = activeVideo();
  if (work.get(key).busy) return;
  work.set(key, { ...work.get(key), busy: "approving", error: null });
  try {
    // The approval names a version, so everything on the screen has to be saved first.
    await save(key);
    const v = readOpen(key);
    if (v.state !== "saved") throw new Error("Your last changes are not saved yet. Wait until it says Saved, then approve it.");
    setApproval(key, (await post<{ approval: Approval }>(`${path}/${key}/approval`, { version: v.version, model: q.model, max_usd: q.max_usd })).approval);
    work.set(key, { ...work.get(key), busy: "" });
  } catch (err) { work.set(key, { ...work.get(key), busy: "", error: err instanceof ApiError || !(err instanceof Error) ? errorText(err, "It could not be approved.") : err.message }); }
}
export async function takeBack() {
  const key = activeVideo();
  if (work.get(key).busy) return;
  work.set(key, { ...work.get(key), busy: "taking", error: null });
  try { await del(`${path}/${key}/approval`); setApproval(key, null); work.set(key, { ...work.get(key), busy: "" }); }
  catch (err) { work.set(key, { ...work.get(key), busy: "", error: errorText(err, "The approval could not be taken back.") }); }
}
export const spentPath = (id: string) => `${path}/${id}/spent`;
export const quotePath = (c: { length: number; voice: string; music: string }) => `${path}/quote?${new URLSearchParams({ length: String(c.length), voice: c.voice, music: c.music })}`;
