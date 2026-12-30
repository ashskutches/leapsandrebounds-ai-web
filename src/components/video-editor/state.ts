/** The state of one open editor, and saving it. */
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from "react";
import type { Clock } from "./clock";
import { begin, change, redo, undo, type History } from "./history";
import type { Media, Project } from "./project";

export type Change = (make: (p: Project) => Project, /** The same step again is joined to the one before, for undo. */ step?: string) => void;
export interface Editor {
  project: Project; total: number; clock: Clock;
  media: ReadonlyMap<string, Media>;
  /** The item being worked on. */
  chosen: string | null; choose: (id: string | null) => void;
  change: Change;
  /** The whole frame is shown, with the crop on it. */ cropping: boolean; setCropping: (on: boolean) => void;
  /** Shows where the apps cover the video. Only here, never in the file. */ guide: boolean; setGuide: (on: boolean) => void;
}
export const EditorContext = createContext<Editor | null>(null);
export function useEditor(): Editor {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("This part only works inside VideoEditor");
  return editor;
}

type Act = { do: "change"; make: (p: Project) => Project; step: string | null; at: number } | { do: "undo" | "redo" };
const act = (h: History<Project>, a: Act) => ("make" in a ? change(h, a.make(h.now), a.step, a.at) : a.do === "undo" ? undo(h) : redo(h));
export function useProject(start: () => Project) {
  const [h, send] = useReducer(act, null, () => begin(start()));
  const make = useCallback<Change>((f, step) => send({ do: "change", make: f, step: step ?? null, at: Date.now() }), []);
  const back = useCallback(() => send({ do: "undo" }), []), again = useCallback(() => send({ do: "redo" }), []);
  return { project: h.now, change: make, undo: back, redo: again, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

const WAIT_MS = 1000;
/** Saves a second after the last change, one save at a time, and once more when the editor closes. */
export function useSaving(project: Project, onSave?: (p: Project) => void | Promise<void>) {
  const [saved, setSaved] = useState(project), [failed, setFailed] = useState(false);
  const held = useRef({ project, saved: project, busy: false, onSave });
  useEffect(() => { held.current.project = project; held.current.onSave = onSave; });
  const save = useCallback(async () => {
    const h = held.current;
    if (h.busy || !h.onSave) return;
    h.busy = true;
    try {
      while (h.saved !== h.project) { const p = h.project; await h.onSave(p); h.saved = p; setSaved(p); }
      setFailed(false);
    } catch { setFailed(true); } finally { h.busy = false; }
  }, []);
  const waiting = !!onSave && saved !== project;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => void save(), WAIT_MS);
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => { clearTimeout(t); window.removeEventListener("beforeunload", ask); };
  }, [waiting, project, save]);
  useEffect(() => () => void save(), [save]);
  return { state: !onSave ? null : failed && waiting ? "failed" as const : waiting ? "saving" as const : "saved" as const, save };
}
