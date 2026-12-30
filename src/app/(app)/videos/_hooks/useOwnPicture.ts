"use client";
/**
 * The picture made from the person's own scenario. The server makes it in the
 * background, the way Image Studio makes one, so changing steps, opening another
 * video or closing the page does not lose it.
 */
import { useEffect } from "react";
import { ApiError, TTL, cached, errorText, invalidate, post } from "@/app/lib/api";
import { newId } from "@/app/lib/new-id";
import type { Avatar } from "../../studio/lib";
import { savedPerson, whoKey, whoName, type Who } from "../choices";
import { OWN_AT_ONCE, OWN_MAX, colorOf, takeOwnJob, typeOwn, type OwnJobAnswer, type Replaced } from "../draft";
import { followJob, isAsking, noAnswer, whileAsking } from "./followJob";
import { perVideo } from "./perVideo";
import { replaceScenario, saveScenario, tellScenario } from "./useScenarios";
import { LOCAL, activeVideo, changeDraft, readDraft } from "./useVideoDraft";

interface Work { /** The places are being read from the script. */ reading: boolean; error: string | null }
const work = perVideo<Work>({ reading: false, error: null });
export const useOwnPictureWork = work.use;

const path = "/admin/studio/videos/scenario";
const forget = (key: string, id: string) => changeDraft(d => ({ ...d, ownJob: d.ownJob.filter(j => j.id !== id) }), key);
const say = (key: string, error: string | null) => work.set(key, { ...work.get(key), error });

const follow = (key: string, id: string, first?: OwnJobAnswer) => {
  return followJob<OwnJobAnswer>({
    key, id, path, first,
    take: job => {
      if (!readDraft(key).ownJob.some(j => j.id === id)) return false;
      if (job.status === "running") return true;
      const shot = job.shots[0], replaces = readDraft(key).ownJob.find(j => j.id === id)?.replaces;
      changeDraft(d => takeOwnJob(d, job), key);
      if (!shot?.url) say(key, shot?.note || "The background could not be made.");
      invalidate("/admin/studio/summary"); invalidate("/admin/studio/earlier-images");
      const made = readDraft(key).ownPictures.find(p => p.url === shot?.url);
      if (made) void (replaces ? replaceScenario(replaces, made) : saveScenario(made)).then(tellScenario, err => { say(key, `The picture is ready for this video, but it is not in the team's scenarios. ${errorText(err, "It could not be saved.")}`); });
      return false;
    },
    lost: () => { forget(key, id); say(key, "The server restarted while the picture was being made, or never got the request. If it was finished, it is under \"Start from a picture\"."); },
    refused: error => say(key, error),
  });
};

/** The person as the API takes it: a saved one by id, and an animal in the words that were typed. */
const send = (who: Who, person: Avatar | null) => (person ? { kind: "saved", id: person.id } : who.kind === "saved" ? { kind: "anyone" } : who.kind === "animal" ? { kind: "animal", text: who.text.trim() } : { kind: who.kind });

/** One paid picture of an empty place, from its words. Several can be made side by side. Only ever called from a button. */
export async function makeOwnPicture(words: string, /** The saved scenario it changes. */ replaces?: Replaced) {
  const key = activeVideo(), idea = words.trim().slice(0, OWN_MAX);
  if (!idea || readDraft(key).ownJob.length >= OWN_AT_ONCE) return;
  say(key, null);
  const id = newId();
  try {
    const { avatars } = await cached<{ avatars: Avatar[] }>("/admin/studio/avatars", TTL.list), d = readDraft(key), { who, goal } = d.choices, color = colorOf(d);
    // Kept before it is asked for, so a page closed in between still finds it.
    changeDraft(now => ({ ...now, ownJob: [...now.ownJob, { id, idea, color, who: whoKey(who, avatars), whoName: whoName(who, avatars), ...(replaces ? { replaces } : {}) }] }), key);
    const job = await whileAsking(id, () => post<OwnJobAnswer>(path, { id, idea, color, who: send(who, savedPerson(who, avatars)), goal, ...(key === LOCAL ? {} : { video_id: key }) }));
    void follow(key, id, job);
  } catch (err) {
    if (noAnswer(err) && readDraft(key).ownJob.some(j => j.id === id)) { void follow(key, id); return; }
    forget(key, id);
    say(key, err instanceof ApiError && err.status === 404 ? "Making pictures is not turned on for this server yet." : errorText(err, "The background could not be made."));
  }
}

/** The places the script plays in, each made as a background of its own, side by side. The first is used, and a story uses them all. */
export async function makeFromScript() {
  const key = activeVideo(), { script = "", kind } = readDraft(key).choices;
  if (!script.trim() || work.get(key).reading) return;
  work.set(key, { reading: true, error: null });
  try {
    const { places } = await post<{ places: string[] }>("/admin/studio/videos/places", { script, ...(kind ? { kind } : {}), ...(key === LOCAL ? {} : { video_id: key }) });
    const ideas = places.map(p => p.trim().slice(0, OWN_MAX)).filter(Boolean);
    if (!ideas.length) throw new Error("No place was found in the script. Describe one yourself.");
    changeDraft(d => ({ ...typeOwn(d, ideas[0]!), choices: { ...d.choices, places: ideas } }), key);
    work.set(key, { reading: false, error: null });
    for (const idea of ideas) void makeOwnPicture(idea);
  } catch (err) { work.set(key, { reading: false, error: errorText(err, "The places could not be read from the script.") }); }
}

/** Carry on with pictures that were being made when the page was closed or refreshed. */
export function useFollowOwnPictures(ids: string) {
  useEffect(() => {
    if (!ids) return;
    // After the press that started them, which follows them itself. One that is followed already is not followed twice.
    const key = activeVideo(), t = setTimeout(() => ids.split(" ").forEach(id => { if (!isAsking(id)) void follow(key, id); }), 1500);
    return () => clearTimeout(t);
  }, [ids]);
}
