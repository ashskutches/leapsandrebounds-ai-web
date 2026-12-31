"use client";
/**
 * The form on the left, and everything worked out from it. Both workspaces use
 * it: the one that keeps drafts in the browser and the one that keeps batches on
 * the server. What differs between them comes in as the `host`.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  FRAME_COLORS, INITIAL_STATE, api, aspectOf, errorText, invalidate, post, postCached, shortTitle, sizeFor,
  type Avatar, type CreatorState, type Layer, type PostCopy,
} from "../lib";
import { whileGenerating } from "@/components/LeaveWarning";
import { anglePicture } from "@/components/rebounder/picture";
import type { StudioData } from "./useStudioData";
import { NO_PEOPLE } from "../_components/workspace/bits";

export type Busy = "" | "compose" | "generate" | "copy" | "inspiration" | "avatar" | "export" | "edit";
export type WordField = "headline" | "subline" | "cta";
export interface Lock { references: number; prompt: string }
export type EditLayers = (fn: (layers: Layer[]) => Layer[]) => void;

export interface FormHost {
  s: CreatorState;
  /** A choice somebody made. `shape` is true when it moves where the words go, so placed words no longer fit. */
  set: (patch: Partial<CreatorState>, shape?: boolean) => void;
  /** Written by the page, not by a person: does not count as an edit. */
  setQuiet: (patch: Partial<CreatorState>) => void;
  data: StudioData;
  setData: Dispatch<SetStateAction<StudioData | null>>;
  /** The copy on show, which may belong to the picture rather than the form. */
  copy: PostCopy | null;
  editLayers: EditLayers;
  busy: Busy;
  setBusy: (b: Busy) => void;
  setError: (e: string | null) => void;
  /** After "With post copy" or "Image only" changes. */
  onMode?: (mode: CreatorState["mode"]) => Partial<CreatorState>;
  /** The full prompt as it would be sent. By default the form's own scene, through the preview route. */
  fullPrompt?: () => Promise<Lock | null>;
  /** Changes whenever `fullPrompt` would. */
  promptKey?: string;
}

export const briefOf = (s: CreatorState) => ({ goal: s.goal, audience: s.audience, layout: s.mode === "post" ? s.layout : "image_only", inspiration: s.inspiration });
/** The choices a prompt is written from. A reworded prompt is current only while these are unchanged. */
export const choicesKey = (s: CreatorState) => JSON.stringify([s.idea, s.answers, s.avatarId, briefOf(s)]);
export const isReworded = (s: CreatorState) => !s.sceneEdited && !!s.scene.trim() && s.rewordedFor === choicesKey(s);

export function useStudioForm(host: FormHost) {
  const { s, set, setQuiet, data, setData, copy, editLayers, busy, setBusy, setError, onMode, fullPrompt, promptKey } = host;
  const { options, products, sets, avatars } = data;
  const [promptOpen, setPromptOpen] = useState(false);
  const [wordsOpen, setWordsOpen] = useState(false);
  const [lock, setLock] = useState<Lock | null>(null);
  const [newAvatar, setNewAvatar] = useState("");
  const [ideas, setIdeas] = useState<Record<WordField, string[]> | null>(null);
  const [ideasBusy, setIdeasBusy] = useState(false);

  const refSet = s.pick?.kind === "set" ? sets.find(x => x.id === s.pick!.id) ?? null : null;
  const product = s.pick?.kind === "product" ? products.find(x => x.product_id === s.pick!.id) ?? null : null;
  const avatar = avatars.find(a => a.id === s.avatarId) ?? null;
  const theme = options.themes.find(t => t.id === s.themeId) ?? null;
  const layout = options.layouts.find(l => l.id === s.layout);
  const size = sizeFor(options.placements, s.placement);
  /** Something typed or picked in place of a person: a pet, an object. */
  const customSubject = !!s.answers.person && s.answers.person.endsWith(NO_PEOPLE);
  const noPerson = s.answers.person === "none" || customSubject;
  // Photos of the chosen colour when there are any, else all of them: the colour is then carried by the prompt.
  const colorPhotos = refSet?.images.filter(i => i.color === s.color) ?? [];
  const refPhotos = colorPhotos.length ? colorPhotos : refSet?.images ?? [];
  const isPost = s.mode === "post";

  // Work saved with a colour that is no longer offered goes back to grey. None at all is a choice: the colour in the photos.
  useEffect(() => {
    if (s.color && !FRAME_COLORS.some(c => c.id === s.color)) setQuiet({ color: "grey" });
  }, [s.color, setQuiet]);

  const brief = useMemo(() => ({ goal: s.goal, audience: s.audience, layout: isPost ? s.layout : "image_only", inspiration: s.inspiration }), [s.goal, s.audience, s.layout, s.inspiration, isPost]);
  const shotType = noPerson && !customSubject ? "packshot" : "lifestyle";
  const productFields = useMemo(() => ({
    ...(refSet ? { reference_set_id: refSet.id } : {}),
    ...(product ? { product_id: product.product_id } : {}),
    ...(s.color ? { color: s.color } : {}),
    ...(refSet && s.rebounder === "48" ? { size_label: "48" } : {}), ...(refSet && s.view?.lock === false ? { rebounder_free: true } : {}),
    ...(avatar && !noPerson ? { person_reference_url: avatar.image_url } : {}),
    ...(theme ? { color_theme: theme.description } : {}),
    shot_type: shotType, realism: true, full_product: true,
  }), [refSet, product, s.color, s.rebounder, s.view?.lock, avatar, noPerson, theme, shotType]);

  // ── The scene: written from the choices until somebody edits it ────────────
  /** The rebounder from the angle it was turned to, stored when a picture is really made. Null from the front, where the photograph itself is used. */
  const angleField = async (): Promise<{ rebounder_view_url?: string; rebounder_tilt?: number }> => {
    const url = refSet && s.view && s.view.lock ? await anglePicture({ color: s.color || "grey", size: s.rebounder ?? "40", view: s.view }) : null;
    return url ? { rebounder_view_url: url, rebounder_tilt: s.view!.tilt } : {};
  };
  const choices = choicesKey(s);
  const reworded = isReworded(s);
  const composeBody = useCallback((polish: boolean) => ({ idea: s.idea, answers: s.answers, polish, brief, ...(s.avatarId ? { avatar_id: s.avatarId } : {}) }), [s.idea, s.answers, s.avatarId, brief]);
  const composeScene = async () => (await postCached<{ scene: string }>("/admin/studio/compose", composeBody(false))).scene;
  /** The prompt as it stands. Switching between post and image clears it, so then it is written afresh. */
  const currentScene = async () => ((s.sceneEdited || reworded) && s.scene.trim() ? s.scene : composeScene());

  const latest = useRef(s);
  useEffect(() => { latest.current = s; }, [s]);
  const compose = useCallback(async (polish: boolean) => {
    const before = latest.current.scene;
    setBusy("compose"); setError(null);
    try {
      // The plain composition is the same for the same choices, so it is cached. A rewording is asked for fresh each time.
      const out = await (polish ? post : postCached)<{ scene: string; source?: string }>("/admin/studio/compose", composeBody(polish));
      // Typed while this was on its way: the person's words stay.
      if (latest.current.sceneEdited && latest.current.scene !== before) { setBusy(""); return; }
      setQuiet({ scene: out.scene, sceneEdited: false, rewordedFor: out.source === "reworded" ? choices : "" });
      if (polish && out.source !== "reworded") setError("The prompt could not be reworded just now. Try again in a moment.");
    } catch (err) { setError(errorText(err, "Could not write the prompt")); }
    setBusy("");
  }, [composeBody, choices, setQuiet, setBusy, setError]);

  useEffect(() => {
    if (s.sceneEdited || reworded || !promptOpen) return;
    // Typed in the moment before it starts: the person's words stay.
    const t = setTimeout(() => { if (!latest.current.sceneEdited) void compose(false); }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptOpen, choices]);

  // The rebounder lock, shown read-only on the prompt step.
  const lockKey = promptKey ?? JSON.stringify([s.scene, productFields]);
  useEffect(() => {
    if (!promptOpen || !s.scene.trim() || !s.pick) return;
    const t = setTimeout(async () => {
      try {
        if (fullPrompt) { setLock(await fullPrompt()); return; }
        const out = await postCached<{ matched: boolean; prompt: string; references: unknown[] }>("/admin/generate/preview", { prompt: s.scene.trim(), ...productFields });
        setLock(out.matched ? { references: out.references.length, prompt: out.prompt } : null);
      } catch { setLock(null); }
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptOpen, lockKey, s.pick, !s.scene.trim()]);

  // ── Words ──────────────────────────────────────────────────────────────────
  const writeCopy = async (scene: string, avoid?: string): Promise<PostCopy | null> => {
    try {
      return (await post<{ copy: PostCopy }>("/admin/studio/post-copy", {
        brief, idea: s.idea, scene, placement: s.placement,
        product: refSet?.name ?? (product ? shortTitle(product.title) : ""), ...(avoid ? { avoid } : {}),
      })).copy;
    } catch { return null; }
  };

  /** Options for the headline, supporting line and button. Cached for the same idea and brief; "More ideas" asks fresh. */
  const loadIdeas = useCallback(async (fresh: boolean, seen: string[] = []) => {
    setIdeasBusy(true);
    try {
      const body = { idea: s.idea, brief, placement: s.placement, ...(fresh ? { avoid: seen } : {}) };
      setIdeas((await (fresh ? post : postCached)<{ ideas: Record<WordField, string[]> }>("/admin/studio/text-ideas", body)).ideas);
    } catch { setIdeas({ headline: [], subline: [], cta: [] }); }
    setIdeasBusy(false);
  }, [s.idea, s.placement, brief]);
  useEffect(() => {
    if (!wordsOpen || !isPost) return;
    const t = setTimeout(() => void loadIdeas(false), 500);
    return () => clearTimeout(t);
  }, [wordsOpen, isPost, loadIdeas]);

  /** Put a word choice into its field, and into the matching text on the image if it is already made. */
  const setWord = (field: WordField, value: string) => {
    const old = s[field] || copy?.[field] || "";
    if (old) editLayers(ls => ls.map(l => (l.kind === "text" && l.text === old ? { ...l, text: value } : l)));
    set({ [field]: value, ...(s.copy ? { copy: { ...s.copy, [field]: value }, confidence: null } : {}), ...(s.fromResearch ? { fromResearch: s.fromResearch.filter(x => x !== field) } : {}) } as Partial<CreatorState>);
  };

  // ── Post or picture ────────────────────────────────────────────────────────
  /**
   * What changes with "With post copy" and "Image only". The prompt says whether
   * to leave room for words, so it is dropped. The words are kept for switching back.
   */
  const switchMode = (mode: CreatorState["mode"]): Partial<CreatorState> => {
    if (mode === s.mode) return {};
    setWordsOpen(false);
    return { mode, scene: "", sceneEdited: false, ...onMode?.(mode) };
  };
  const chooseMode = (mode: CreatorState["mode"]) => set({ ...switchMode(mode), imageChosen: mode === "image" });

  // ── Inspiration and people ─────────────────────────────────────────────────
  const readInspiration = async (file: File) => {
    setBusy("inspiration"); setError(null);
    try {
      const form = new FormData(); form.append("file", file);
      const out = await api<{ note: string }>("/admin/studio/inspiration", { method: "POST", body: form });
      set({ inspiration: [s.inspiration.trim(), out.note].filter(Boolean).join(" ").slice(0, 400) });
    } catch (err) { setError(errorText(err, "That image could not be read")); }
    setBusy("");
  };
  /** Choose who is in the picture ("" is anyone). It replaces a pet, an object or "no person": only one of them can be true. */
  const pickPerson = (id: string) => set({ avatarId: id, ...(noPerson ? { answers: { ...s.answers, person: INITIAL_STATE.answers.person! }, sceneEdited: false } : {}) });
  /** Put something other than a person in the picture. It replaces the chosen person; "" goes back to a person. */
  const pickSubject = (text: string) => set({ answers: { ...s.answers, person: text || INITIAL_STATE.answers.person! }, avatarId: "", sceneEdited: false });
  const addAvatar = (a: Avatar) => {
    setData(prev => (prev ? { ...prev, avatars: [a, ...prev.avatars] } : prev));
    invalidate("/admin/studio/avatars"); pickPerson(a.id);
  };
  const makeAvatar = async () => {
    if (!newAvatar.trim() || busy) return;
    setBusy("avatar"); setError(null);
    try { addAvatar((await whileGenerating("avatar", () => post<{ avatar: Avatar }>("/admin/studio/avatars/generate", { description: newAvatar }))).avatar); setNewAvatar(""); }
    catch (err) { setError(errorText(err, "Could not make the avatar")); }
    setBusy("");
  };
  const uploadAvatar = async (file: File) => {
    setBusy("avatar"); setError(null);
    try {
      const form = new FormData();
      form.append("file", file); form.append("name", file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 40));
      form.append("description", newAvatar.trim() || "the person in the reference image");
      addAvatar((await api<{ avatar: Avatar }>("/admin/studio/avatars/upload", { method: "POST", body: form })).avatar);
    } catch (err) { setError(errorText(err, "Upload failed")); }
    setBusy("");
  };

  return {
    s, set, setQuiet, copy, editLayers, busy, options, products, sets, avatars, refSet, product, avatar, theme, layout, size, aspect: aspectOf(size),
    placementLabel: options.placements.find(p => p.id === s.placement)?.label ?? "", hasText: !!layout?.textBox,
    customSubject, noPerson, refPhotos, isPost, brief, productFields, angleField, choices, reworded, composeScene, currentScene, compose, lock,
    promptOpen, setPromptOpen, setWordsOpen, writeCopy, ideas, ideasBusy, loadIdeas, setWord, switchMode, chooseMode,
    readInspiration, pickPerson, pickSubject, newAvatar, setNewAvatar, makeAvatar, uploadAvatar,
  };
}
export type StudioForm = ReturnType<typeof useStudioForm>;
