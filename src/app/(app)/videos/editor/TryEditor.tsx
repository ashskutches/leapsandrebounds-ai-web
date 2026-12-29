"use client";
import { VideoEditor, localMedia, type Project } from "@/components/video-editor";

/** Lets a browser test stand in for the page: it hears what is saved or exported, and can refuse it. */
const tell = (name: string) => (project: Project) => { if (!window.dispatchEvent(new CustomEvent(name, { detail: project, cancelable: true }))) throw new Error("Refused by the test."); };
const save = tell("try-save"), make = tell("try-export");

/** Files stay in this tab, and nothing is saved. */
export default function TryEditor({ hooks }: { hooks: boolean }) { return <VideoEditor onUpload={localMedia} {...(hooks ? { onSave: save, onExport: make } : {})} />; }
