/** The library's shapes, names and order. No network and no React. */

export type Source = "image" | "video";
export interface Collection {
  source: Source; id: string; name: string; title: string; mode: string | null; content_type: string | null; created_at: string; created_by: string | null;
  archived_at: string | null; favorite: boolean; deleted_at: string | null; deleted_by: string | null;
}
export interface CollectionCard extends Collection { pictures: number; videos: number; covers: string[] }
export interface CollectionPage { collections: CollectionCard[]; next_cursor: string | null; earlier: { pictures: number; covers: string[] } | null }
export interface Media {
  ref: string; source: Source; collection: string | null; collection_name: string | null; kind: "picture" | "video"; section: "round" | "scenario" | "preview" | "try" | "clip" | "thumbnail" | "finished" | "earlier"; section_n: number; n: number;
  url: string | null; thumb_url: string | null; prompt: string | null; note: string; score: number | null; passed: boolean | null; made_at: string; made_by: string | null; seconds: number | null;
  /** Its video shows it now, so it cannot be deleted on its own. */ in_use: boolean;
  size: string | null; name: string | null; favorite: boolean; deleted_at: string | null; deleted_by: string | null;
}
export type MarkAction = "favorite" | "unfavorite" | "rename" | "delete" | "restore" | "purge";

export const STUDIO: Record<Source, string> = { image: "Image Studio", video: "Video Studio" };
export const EARLIER = "Earlier images";
export const collectionHref = (source: Source, id: string | null) => `/library/${source}/${id ?? "earlier"}`;
export const studioHref = (source: Source, id: string, section?: Media["section"]) => (source === "image" ? `/studio/${id}` : `/videos/${id}${section === "thumbnail" ? "?step=thumbnail" : ""}`);

/** What a picture is called: the name somebody gave it, or where it comes from. */
export function mediaName(m: Pick<Media, "name" | "section" | "section_n" | "n" | "in_use" | "note">): string {
  if (m.name) return m.name;
  switch (m.section) {
    case "round": return `Generate ${m.section_n}, picture ${m.n + 1}`;
    case "scenario": return "Scenario picture";
    case "preview": return m.in_use ? `Preview ${m.n}` : `Earlier preview ${m.n}`;
    case "try": return "Replaced preview";
    case "clip": return `Shot ${m.n}`;
    case "thumbnail": return m.section_n > 1 ? `Thumbnail, version ${m.section_n}` : "Thumbnail";
    case "finished": return m.note === "export" ? "Edited video" : "Finished video";
    default: return "Earlier image";
  }
}

const some = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
export const counted = (pictures: number, videos: number) => [pictures || !videos ? some(pictures, "picture") : "", videos ? some(videos, "video") : ""].filter(Boolean).join(", ");

export interface Section { id: string; title: string; items: Media[] }
/** A batch by press of Generate, newest first. A video from its finished file back to its scenario. */
export function sections(source: Source, items: Media[]): Section[] {
  const out = new Map<string, Section>();
  const put = (id: string, title: string, m: Media) => { const s = out.get(id) ?? { id, title, items: [] }; s.items.push(m); out.set(id, s); };
  const newest = (a: Media, b: Media) => Date.parse(b.made_at) - Date.parse(a.made_at) || a.n - b.n;
  if (source === "image") {
    for (const m of [...items].sort((a, b) => b.section_n - a.section_n || a.n - b.n)) put(`round-${m.section_n}`, m.section === "earlier" ? EARLIER : `Generate ${m.section_n}`, m);
    return [...out.values()];
  }
  const ORDER: [string, string, (m: Media) => boolean, (a: Media, b: Media) => number][] = [
    ["finished", "Finished videos", m => m.section === "finished", newest],
    ["thumbnails", "Thumbnails", m => m.section === "thumbnail", newest],
    ["previews", "Previews", m => m.section === "preview" && m.in_use, (a, b) => a.n - b.n],
    ["scenario", "Scenario pictures", m => m.section === "scenario", (a, b) => a.n - b.n],
    ["clips", "Clips", m => m.section === "clip", (a, b) => Number(b.in_use) - Number(a.in_use) || newest(a, b)],
    ["before", "Earlier previews", m => (m.section === "preview" && !m.in_use) || m.section === "try", newest],
  ];
  for (const [id, title, is, order] of ORDER) for (const m of items.filter(is).sort(order)) put(id, title, m);
  return [...out.values()];
}

/** Names for files, none of them twice. */
export function fileNames(items: { name: string; ext: string }[]): string[] {
  const used = new Map<string, number>();
  return items.map(({ name, ext }) => {
    const plain = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "picture", n = (used.get(plain) ?? 0) + 1;
    used.set(plain, n);
    return `${plain}${n > 1 ? `-${n}` : ""}.${ext}`;
  });
}
export const extOf = (type: string, kind: Media["kind"]) => (/png/.test(type) ? "png" : /webp/.test(type) ? "webp" : /mp4/.test(type) || kind === "video" ? "mp4" : "jpg");
