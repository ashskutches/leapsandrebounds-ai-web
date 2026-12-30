import { INITIAL_STATE, defaultName } from "../studio/lib";
import { videoName } from "../videos/saved";
import type { Collection } from "./library";

/** What a collection goes by in its own studio, so both places say the same. */
export const collectionName = (c: Pick<Collection, "source" | "name" | "title" | "mode" | "content_type" | "created_at">): string =>
  c.source === "video" ? videoName({ name: c.name, title: c.title })
  : c.name || defaultName({ ...INITIAL_STATE, mode: c.mode === "image" ? "image" : "post", idea: c.title, contentType: c.content_type ?? "" }, new Date(c.created_at));
