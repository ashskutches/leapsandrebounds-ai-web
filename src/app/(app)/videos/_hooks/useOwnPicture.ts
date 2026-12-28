"use client";
/**
 * The picture made from the person's own scenario, the way Image Studio makes
 * one: the same scene writer, the same locked product photos, the same product
 * check. It is made outside any component, so changing steps does not lose it.
 */
import { useSyncExternalStore } from "react";
import { TTL, cached, errorText, invalidate, post } from "@/app/lib/api";
import { INITIAL_STATE, type Avatar, type ReferenceSet, type StudioOptions, type StudioProduct } from "../../studio/lib";
import { withDefaults } from "../../studio/_hooks/useStudioData";
import { NO_PEOPLE, OTHER_SUBJECTS } from "../../studio/_components/workspace/bits";
import { savedPerson, whoKey, whoName, type Who } from "../choices";
import { addOwnPicture, colorOf } from "../draft";
import { changeDraft, readDraft } from "./useVideoDraft";

interface Work { busy: boolean; error: string | null }
const IDLE: Work = { busy: false, error: null };
let work = IDLE;
const watching = new Set<() => void>();
const tell = (next: Work) => { work = next; watching.forEach(f => f()); };
const subscribe = (f: () => void) => { watching.add(f); return () => { watching.delete(f); }; };
export const useOwnPictureWork = () => useSyncExternalStore(subscribe, () => work, () => IDLE);

/** Who is in it, as the scene writer takes it. Empty when the idea, or the saved person, says it already. */
function subject(who: Who): string {
  switch (who.kind) {
    case "dog": return OTHER_SUBJECTS[0]!.text;
    case "cat": return OTHER_SUBJECTS[1]!.text;
    case "animal": return `Beside the rebounder: ${who.text.trim()}. ${NO_PEOPLE}`;
    case "none": return "none";
    default: return "";
  }
}

interface Made { url: string; variants?: { url: string; accuracy?: { score?: number; verdict?: string; issues?: string[] } | null }[] }

/** One paid picture of what is typed, with the colour and the person chosen now. Only ever called from a button. */
export async function makeOwnPicture() {
  const d = readDraft(), idea = d.own.trim();
  if (work.busy || !idea) return;
  tell({ busy: true, error: null });
  try {
    const [options, { products }, { sets }, { avatars }] = await Promise.all([
      cached<StudioOptions>("/admin/studio/options", TTL.options), cached<{ products: StudioProduct[] }>("/admin/studio/products", TTL.list),
      cached<{ sets: ReferenceSet[] }>("/admin/studio/reference-sets", TTL.list), cached<{ avatars: Avatar[] }>("/admin/studio/avatars", TTL.list),
    ]);
    const { pick, model } = withDefaults(INITIAL_STATE, { options, products, sets, avatars });
    // Without its photos the rebounder would be drawn from words.
    if (!pick) throw new Error("There are no rebounder photos to copy from. Add them in Image Studio first.");
    const { who } = d.choices, person = savedPerson(who, avatars), color = colorOf(d), about = subject(who);
    const { scene } = await post<{ scene: string }>("/admin/studio/compose", {
      idea, polish: false, answers: about ? { person: about } : {}, ...(person ? { avatar_id: person.id } : {}),
      brief: { goal: d.choices.goal, audience: "", layout: "image_only", inspiration: "" },
    });
    const made = await post<Made>("/admin/generate/image", {
      prompt: scene, engine: model || "gpt-image-2", size: "1024x1024", resolution: "1K", count: 1,
      ...(pick.kind === "set" ? { reference_set_id: pick.id } : { product_id: pick.id }), color,
      ...(person ? { person_reference_url: person.image_url } : {}), shot_type: who.kind === "none" ? "packshot" : "lifestyle", realism: true, full_product: true,
    });
    const first = made.variants?.[0], url = first?.url ?? made.url;
    if (!url) throw new Error("The picture could not be made. Try again.");
    changeDraft(now => addOwnPicture(now, {
      url, idea, color, who: whoKey(who, avatars), whoName: whoName(who, avatars),
      score: first?.accuracy?.score ?? null, passed: first?.accuracy?.verdict ? first.accuracy.verdict === "pass" : null, issue: first?.accuracy?.issues?.[0] ?? null,
    }));
    invalidate("/admin/studio/summary"); invalidate("/admin/studio/earlier-images");
    tell(IDLE);
  } catch (err) { tell({ busy: false, error: errorText(err, "The picture could not be made.") }); }
}
