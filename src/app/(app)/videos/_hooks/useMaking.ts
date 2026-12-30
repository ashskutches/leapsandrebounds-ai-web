"use client";
/** Making the video. The server works on it whether this page is open or not; this asks how far it is while the step is open. */
import { useEffect } from "react";
import { api, errorText, post } from "@/app/lib/api";
import { going, type Answer, type MakingCard } from "../making";
import { perVideo } from "./perVideo";
import { LOCAL, activeVideo, readOpen, save, setApproval } from "./useVideoDraft";

interface Work { card: MakingCard | null; busy: boolean; error: string | null }
const work = perVideo<Work>({ card: null, busy: false, error: null });
export const useMakingWork = work.use;

const POLL_MS = 3_000, HIDDEN_MS = 20_000;
const at = (key: string) => `/admin/studio/videos/${key}/make`;

/** A finished video opens the editor at once, without waiting for the next save to say so. */
function opened(key: string, { make }: MakingCard) {
  const { approval } = readOpen(key);
  if (approval && !approval.made && make?.current && make.status === "done") setApproval(key, { ...approval, started: true, made: true });
}
async function ask(key: string, call: () => Promise<MakingCard>, fallback: string) {
  if (work.get(key).busy) return;
  work.set(key, { ...work.get(key), busy: true, error: null });
  try { const card = await call(); work.set(key, { card, busy: false, error: null }); opened(key, card); }
  catch (err) { work.set(key, { ...work.get(key), busy: false, error: errorText(err, fallback) }); }
}
/** Pays, up to the price that was approved. Only ever called from a button. Pressed twice, it is one video. */
export async function startMaking() {
  const key = activeVideo();
  await ask(key, async () => {
    await save(key);
    if (readOpen(key).state !== "saved") throw new Error("Your last changes are not saved yet. Wait until it says Saved, then press it again.");
    return post<MakingCard>(at(key), {});
  }, "The video could not be started.");
}
export const stopMaking = () => { const key = activeVideo(); return ask(key, () => post<MakingCard>(`${at(key)}/stop`, {}), "It could not be stopped. Try again."); };
export const answerShot = (shot: string, choice: Answer) => { const key = activeVideo(); return ask(key, () => post<MakingCard>(`${at(key)}/shots/${shot}`, { choice }), "Your answer was not taken. Try again."); };

/** Reads it when the step opens, and goes on while there is something to see. */
export function useFollowMaking() {
  useEffect(() => {
    const key = activeVideo();
    if (key === LOCAL) return;
    let dead = false, t: ReturnType<typeof setTimeout>;
    const again = () => { t = setTimeout(look, document.hidden ? HIDDEN_MS : POLL_MS); };
    const look = async () => {
      const now = work.get(key);
      // An answer that was asked for before a press must not take the place of the press's own.
      if (!now.busy && (!now.card || going(now.card.make))) {
        try { const card = await api<MakingCard>(at(key), { cache: "no-store" }); if (!dead && !work.get(key).busy) { work.set(key, { ...work.get(key), card, ...(now.card ? {} : { error: null }) }); opened(key, card); } }
        catch (err) { if (!dead && !work.get(key).card) work.set(key, { ...work.get(key), error: errorText(err, "The video could not be read.") }); }
      }
      if (!dead) again();
    };
    // Somebody else may have gone on with it since this was last open.
    work.set(key, { ...work.get(key), card: work.get(key).busy ? work.get(key).card : null });
    void look();
    return () => { dead = true; clearTimeout(t); };
  }, []);
}
