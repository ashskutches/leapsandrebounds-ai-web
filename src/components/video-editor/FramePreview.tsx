"use client";
/** One moment of a project, exactly as the editor shows it. For a page that needs a still picture and not an editor. */
import { useEffect, useMemo, useState } from "react";
import { Clock } from "./clock";
import { totalOf, type Media, type Project } from "./project";
import Stage from "./Stage";
import { EditorContext, type Editor } from "./state";

export default function FramePreview({ project, media, at, free, onChange }: {
  project: Project; media: readonly Media[]; /** Seconds. */ at: number;
  /** The words that can be moved and resized. The others only show. */ free?: string; onChange?: (project: Project) => void;
}) {
  const [clock] = useState(() => new Clock()), [chosen, choose] = useState<string | null>(null), total = totalOf(project);
  const files = useMemo(() => new Map(media.map(m => [m.id, m])), [media]);
  useEffect(() => { clock.setTotal(total); clock.seek(at); }, [clock, total, at]);
  const editor: Editor = { project, total, clock, media: files, chosen: chosen === free ? chosen : null, choose, change: make => { if (free && chosen === free) onChange?.(make(project)); }, cropping: false, setCropping: () => {}, guide: false, setGuide: () => {} };
  return <EditorContext value={editor}><Stage /></EditorContext>;
}
