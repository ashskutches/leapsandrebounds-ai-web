"use client";
/** Rename, delete and delete forever for a collection, asked the same way on the list and on its own page. */
import { Confirm } from "@/components/Dialog";
import { api, del, patch, post } from "@/app/lib/api";
import { STUDIO, type Collection, type Source } from "../library";
import { collectionName } from "../names";
import { NameDialog } from "./bits";

const at = (c: { source: Source; id: string }) => `/admin/studio/library/${c.source}/${c.id}`;
export const readCollection = <T,>(source: Source, id: string) => api<T>(at({ source, id }), { cache: "no-store" });
export const patchCollection = (c: Collection, change: { name?: string; favorite?: boolean }) => patch(at(c), change);
export const removeCollection = (c: Collection) => del(at(c));
export const restoreCollection = (c: Collection) => post(`${at(c)}/restore`, {});
export const purgeCollection = (c: Collection) => post(`${at(c)}/purge`, {});

export interface Asking { what: "name" | "delete" | "purge"; c: Collection }
export default function CollectionDialogs({ asking, inside, busy, onClose, onRename, onDelete, onPurge }: {
  asking: Asking; /** What is in it, in words. */ inside: string; busy: boolean; onClose: () => void; onRename: (name: string) => Promise<void>; onDelete: () => void; onPurge: () => void;
}) {
  const { what, c } = asking, name = collectionName(c), one = c.source === "image" ? "batch" : "video";
  if (what === "name") return <NameDialog what="collection" now={c.name} fallback={collectionName({ ...c, name: "" })} onSave={onRename} onClose={onClose} />;
  if (what === "delete") return <Confirm title="Delete this collection?" action="Delete collection" busy={busy} onClose={onClose} onConfirm={onDelete}
    body={`"${name}" has ${inside}. The ${one} leaves ${STUDIO[c.source]} too, for everyone. You can restore it from Recently deleted.`} />;
  return <Confirm title="Delete this collection forever?" action="Delete forever" busy={busy} onClose={onClose} onConfirm={onPurge}
    body={`"${name}" and its ${one} will be gone for everyone, with ${inside}. This cannot be undone.`} />;
}
