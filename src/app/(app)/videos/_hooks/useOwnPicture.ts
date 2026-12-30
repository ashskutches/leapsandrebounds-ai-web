"use client";
/**
 * The picture made from the person's own scenario. The server makes it in the
 * background, the way Image Studio makes one, so changing steps, opening another
 * video or closing the page does not lose it.
 */
import { useEffect } from "react";
import { ApiError, TTL, cached, errorText, invalidate, post } from "@/app/lib/api";
import { anglePicture } from "@/components/rebounder/picture";
import { newId } from "@/app/lib/new-id";
import type { Avatar } from "../../studio/lib";
import { savedPerson, whoKey, whoName, type Who } from "../choices";
import { colorOf, takeOwnJob, type OwnJobAnswer, type Replaced } from "../draft";
import { followJob, noAnswer } from "./followJob";
import { perVideo } from "./perVideo";
import { replaceScenario, saveScenario, tellScenario } from "./useScenarios";
import { LOCAL, activeVideo, changeDraft, readDraft } from "./useVideoDraft";

interface Work { busy: boolean; error: string | null }
const work = perVideo<Work>({ busy: false, error: null });
export const useOwnPictureWork = work.use;

const path = "/admin/studio/videos/scenario";
const forget = (key: string) => changeDraft(d => ({ ...d, ownJob: null }), key);

const follow = (key: string, id: string, first?: OwnJobAnswer) => {
  work.set(key, { busy: true, error: null });
  return followJob<OwnJobAnswer>({
    key, id, path, first,
    take: job => {
      if (readDraft(key).ownJob?.id !== id) { work.set(key, { busy: false, error: null }); return false; }
      if (job.status === "running") return true;
      const shot = job.shots[0], replaces = readDraft(key).ownJob?.replaces;
      changeDraft(d => takeOwnJob(d, job), key);
      work.set(key, { busy: false, error: shot?.url ? null : shot?.note || "The picture could not be made." });
      invalidate("/admin/studio/summary"); invalidate("/admin/studio/earlier-images");
      const made = readDraft(key).ownPictures.find(p => p.url === shot?.url);
      if (made) void (replaces ? replaceScenario(replaces, made) : saveScenario(made)).then(tellScenario, err => { if (!work.get(key).busy) work.set(key, { busy: false, error: `The picture is ready for this video, but it is not in the team's scenarios. ${errorText(err, "It could not be saved.")}` }); });
      return false;
    },
    lost: () => { forget(key); work.set(key, { busy: false, error: "The server restarted while the picture was being made, or never got the request. If it was finished, it is under \"Start from a picture\"." }); },
    refused: error => work.set(key, { busy: false, error }),
  });
};

/** The person as the API takes it: a saved one by id, and an animal in the words that were typed. */
const send = (who: Who, person: Avatar | null) => (person ? { kind: "saved", id: person.id } : who.kind === "saved" ? { kind: "anyone" } : who.kind === "animal" ? { kind: "animal", text: who.text.trim() } : { kind: who.kind });

/** One paid picture of what is typed, with the colour and the person chosen now. Only ever called from a button. */
export async function makeOwnPicture(/** The saved scenario it changes. */ replaces?: Replaced) {
  const key = activeVideo(), d = readDraft(key), idea = d.own.trim();
  if (work.get(key).busy || d.ownJob || !idea) return;
  work.set(key, { busy: true, error: null });
  try {
    const { avatars } = await cached<{ avatars: Avatar[] }>("/admin/studio/avatars", TTL.list);
    const { who, goal, view, size } = d.choices, color = colorOf(d), id = newId();
    // Kept before it is asked for, so a page closed in between still finds it.
    changeDraft(now => ({ ...now, ownJob: { id, idea, color, who: whoKey(who, avatars), whoName: whoName(who, avatars), ...(replaces ? { replaces } : {}) } }), key);
    const angle = await anglePicture({ color, size: size === "48" ? "48" : "40", view });
    const job = await post<OwnJobAnswer>(path, { id, idea, color, size, ...(angle ? { rebounder_view_url: angle, rebounder_tilt: view.tilt } : {}), who: send(who, savedPerson(who, avatars)), goal, ...(key === LOCAL ? {} : { video_id: key }) });
    void follow(key, id, job);
  } catch (err) {
    const asked = readDraft(key).ownJob?.id;
    if (asked && noAnswer(err)) { void follow(key, asked); return; }
    forget(key);
    const off = err instanceof ApiError && err.status === 404;
    work.set(key, { busy: false, error: off ? "Making pictures is not turned on for this server yet." : errorText(err, "The picture could not be made.") });
  }
}

/** Carry on with a picture that was being made when the page was closed or refreshed. */
export function useFollowOwnPicture(id: string | undefined) {
  useEffect(() => {
    if (!id) return;
    // After the press that started it, which follows it itself.
    const key = activeVideo(), t = setTimeout(() => { if (!work.get(key).busy) void follow(key, id); }, 1500);
    return () => clearTimeout(t);
  }, [id]);
}
