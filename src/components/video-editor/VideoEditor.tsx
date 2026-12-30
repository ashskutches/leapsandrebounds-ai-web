"use client";
/**
 * The video editor, for any page: preview, timeline, and what can be added and changed.
 *
 * It knows nothing about where it is used. The page gives it files and a project, and is told
 * when there is something to save or to make into a file. Each one on a page has its own state.
 * `project` is read once, when it opens: give it a `key` to open another.
 */
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { AlertCircle, Check, Copy, Download, Loader2, Pause, Play, Redo2, Scissors, Trash2, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import { Clock, useClock } from "./clock";
import { kindOf, secondsOf } from "./files";
import Library from "./Library";
import { FPS, addClip, addSound, clock as said, duplicate, find, newId, newProject, remove, split, toSplit, totalOf, type Media, type Project } from "./project";
import Settings from "./Settings";
import Stage from "./Stage";
import { EditorContext, useProject, useSaving, type Editor } from "./state";
import Timeline from "./Timeline";

export interface VideoEditorProps {
  /** The files that can be used. Give new addresses here when old ones expire: the project only holds ids. */
  media?: Media[];
  /** Where to begin. An empty tall video when left out. */
  project?: Project;
  /** Keeps the project. Called a second after the last change, never twice at once. Throw when it failed. */
  onSave?: (project: Project) => void | Promise<void>;
  /** Stores a file and says where it is. Without it, no files can be added. */
  onUpload?: (file: File) => Promise<Media>;
  /** Makes the final file. Without it, there is no Export button. */
  onExport?: (project: Project) => void | Promise<void>;
  /** What that button says. */ exportName?: string;
}
const NONE: Media[] = [], ZOOMS = [1, 1.5, 2, 3, 4, 6, 8];
const words = (e: unknown, other: string) => (e instanceof Error && e.message ? e.message : other);

export default function VideoEditor({ media = NONE, project: first, onSave, onUpload, onExport, exportName = "Export" }: VideoEditorProps) {
  const { project, change, undo, redo, canUndo, canRedo } = useProject(() => first ?? newProject());
  const [clock] = useState(() => new Clock()), [chosen, choose] = useState<string | null>(null), [zoom, setZoom] = useState(0), [guide, setGuide] = useState(false), [cropping, setCropping] = useState(false);
  const [added, setAdded] = useState<Media[]>(NONE), [read, setRead] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(0), [exporting, setExporting] = useState(false), [error, setError] = useState("");
  const saving = useSaving(project, onSave), total = totalOf(project);
  const files = useMemo(() => new Map([...added, ...media].map(m => [m.id, m.seconds || !read[m.id] ? m : { ...m, seconds: read[m.id] }])), [added, media, read]);
  useEffect(() => clock.setTotal(total), [clock, total]);
  // The thing that had the focus can be gone after a change. The keys go on working from here.
  const root = useRef<HTMLDivElement>(null), touched = canUndo || canRedo;
  useEffect(() => { const el = document.activeElement; if (touched && (!el || el === document.body || (el as HTMLButtonElement).disabled)) root.current?.focus({ preventScroll: true }); }, [project, touched]);
  const item = find(project, chosen)?.item ?? null;
  const editor = useMemo<Editor>(() => ({ project, total, clock, media: files, chosen: item?.id ?? null, choose, change, cropping, setCropping, guide, setGuide }), [project, total, clock, files, item?.id, change, cropping, guide]);

  const add = async (m: Media, as: "voice" | "music" = "music") => {
    setError("");
    try {
      const seconds = m.kind === "image" ? undefined : m.seconds ?? await secondsOf(m.url, m.kind);
      if (seconds && !m.seconds) setRead(r => ({ ...r, [m.id]: seconds }));
      const id = newId(), at = clock.get().time, file = { ...m, seconds };
      change(p => (m.kind === "audio" ? addSound(p, file, as, at, id) : addClip(p, file, at, id)));
      choose(id);
    } catch (e) { setError(`${m.name}: ${words(e, "This file could not be opened.")}`); }
  };
  const upload = onUpload && (async (list: File[]) => {
    setError(""); setBusy(n => n + 1);
    for (const f of list) {
      try {
        if (!kindOf(f.type)) throw new Error("This is not a video, an image or a sound.");
        const m = await onUpload(f);
        setAdded(a => [...a, m]);
        // One file is meant for the video. Several are a choice still to make.
        if (list.length === 1 && m.kind !== "audio") await add(m);
      } catch (e) { setError(`${f.name}: ${words(e, "This file could not be added.")}`); }
    }
    setBusy(n => n - 1);
  });
  const doExport = async () => {
    setError(""); setExporting(true); clock.pause();
    try { await onExport!(project); } catch (e) { setError(words(e, "The video could not be exported.")); } finally { setExporting(false); }
  };
  const cut = () => { const at = clock.get().time, id = toSplit(project, item?.id ?? null, at), right = newId(); if (id) { change(p => split(p, id, at, right)); choose(right); } };
  const drop = () => { if (item) { change(p => remove(p, item.id)); choose(null); } };
  const copy = () => { if (item) { const id = newId(); change(p => duplicate(p, item.id, id)); choose(id); } };

  const keys = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement, mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    // While typing, every key belongs to the words. A slider or a list keeps its arrows.
    if (el.closest("textarea, select, input")) return;
    if (k === " " && el.closest("button:not(.ve-item, .ve-words), [role=tab]")) return;
    const run = mod ? (k === "z" ? (e.shiftKey ? redo : undo) : k === "y" ? redo : k === "d" ? copy : null)
      : e.altKey ? null : k === " " ? () => clock.toggle() : k === "s" ? cut : k === "delete" || k === "backspace" ? drop : k === "escape" ? () => (cropping ? setCropping(false) : choose(null))
      : k === "arrowleft" || k === "arrowright" ? () => { clock.pause(); clock.seek(clock.get().time + (k === "arrowleft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / FPS)); } : k === "home" ? () => clock.seek(0) : k === "end" ? () => clock.seek(total) : null;
    if (run) { e.preventDefault(); run(); }
  };
  const hasFiles = (e: DragEvent) => !!upload && e.dataTransfer.types.includes("Files");

  return (
    <EditorContext value={editor}>
      <div ref={root} className="ve" role="region" aria-label="Video editor" tabIndex={-1} onKeyDown={keys} onDragOver={e => { if (hasFiles(e)) e.preventDefault(); }} onDrop={e => { if (hasFiles(e)) { e.preventDefault(); void upload!([...e.dataTransfer.files]); } }}>
        <div className="ve-in">
          {error && <div className="notice notice-bad ve-error" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" className="icon-btn" aria-label="Close" onClick={() => setError("")}><X size={16} /></button></div>}
          <Library busy={busy > 0} onAdd={(m, as) => void add(m, as)} onFiles={upload && (l => void upload(l))} />
          <Stage />
          <Settings />
          <div className="ve-bar" role="toolbar" aria-label="Editing">
            <Playing clock={clock} total={total} />
            <span className="ve-gap" />
            <Tool name="Undo" icon={<Undo2 size={18} />} off={!canUndo} onPress={undo} /><Tool name="Redo" icon={<Redo2 size={18} />} off={!canRedo} onPress={redo} />
            <span className="ve-gap" />
            <Split clock={clock} project={project} chosen={item?.id ?? null} onPress={cut} />
            <Tool name="Duplicate" icon={<Copy size={18} />} off={!item} onPress={copy} /><Tool name="Delete" icon={<Trash2 size={18} />} off={!item} onPress={drop} />
            <span className="grow" />
            <Tool name="Zoom out" icon={<ZoomOut size={18} />} off={zoom === 0} onPress={() => setZoom(z => z - 1)} /><Tool name="Zoom in" icon={<ZoomIn size={18} />} off={zoom === ZOOMS.length - 1} onPress={() => setZoom(z => z + 1)} />
            {saving.state && <span className="ve-saved" role="status">{saving.state === "failed" ? <button type="button" className="link" onClick={() => void saving.save()}>Not saved. Try again</button> : saving.state === "saving" ? "Saving" : <><Check size={14} /> Saved</>}</span>}
            {onExport && <button type="button" className="btn btn-primary btn-sm" disabled={!total || exporting} onClick={() => void doExport()}>{exporting ? <Loader2 size={15} className="spin" /> : <Download size={15} />} {exportName}</button>}
          </div>
          <Timeline zoom={ZOOMS[zoom]!} />
        </div>
      </div>
    </EditorContext>
  );
}

const Tool = ({ name, icon, off, onPress }: { name: string; icon: React.ReactNode; off?: boolean; onPress: () => void }) => <button type="button" className="icon-btn" aria-label={name} title={name} disabled={off} onClick={onPress}>{icon}</button>;
/** These two follow the time, so they are on their own: the rest does not draw again with every frame. */
function Playing({ clock, total }: { clock: Clock; total: number }) {
  const { time, playing } = useClock(clock);
  return <><button type="button" className="icon-btn ve-play" aria-label={playing ? "Pause" : "Play"} disabled={!total} onClick={() => clock.toggle()}>{playing ? <Pause size={18} /> : <Play size={18} />}</button><span className="ve-time"><strong>{said(time)}</strong> / {said(total)}</span></>;
}
function Split({ clock, project, chosen, onPress }: { clock: Clock; project: Project; chosen: string | null; onPress: () => void }) {
  return <Tool name="Split" icon={<Scissors size={18} />} off={!toSplit(project, chosen, useClock(clock).time)} onPress={onPress} />;
}
