import { test } from "node:test";
import assert from "node:assert/strict";
import type { Media, Project } from "../../../components/video-editor/project.ts";
import { HEADLINE, captionsAt, headlineFor, moments, newestOf, preview, readyFor, reworded, versionsOf, type Thumbnail } from "./thumbnails.ts";
import { otherSizes, shapesFor } from "./thumbnails.ts";

const clip = { speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, fit: "cover" as const };
const project: Project = { version: 2, format: "9:16", fps: 30, tracks: [
  { id: "v", kind: "video", items: [{ id: "a", source: "film", start: 0, in: 1, out: 13, ...clip, speed: 2 }, { id: "b", source: "film2", start: 6, in: 0, out: 6, ...clip }, { id: "e", source: "end", start: 12, in: 0, out: 3, ...clip }] },
  { id: "t", kind: "text", items: [{ id: "w", start: 1, end: 3, text: "Hi", look: "box", x: 0.5, y: 0.7, size: 0.06, color: "#e88d1f" }] },
  { id: "m", kind: "music", items: [] }] };
const media: Media[] = [{ id: "film", kind: "video", name: "", url: "/a" }, { id: "film2", kind: "video", name: "", url: "/b" }, { id: "end", kind: "image", name: "", url: "/c" }];
const t = (over: Partial<Thumbnail>): Thumbnail => ({ id: "a", root: "a", parent: null, version: 1, type: "frame", status: "done", ok: null, note: "", request: "", ai: false, at: 0, headline: null, captions: false, url: "/", current: true, by: null, shape: "video", w: 1080, h: 1920, made_at: "2026-12-31T10:00:00Z", ...over });

test("moments are spread over what was filmed, and not taken from the end card", () => {
  const all = moments(project, media);
  assert.deepEqual(all.map(m => [m.at, m.source, Math.round(m.second * 10) / 10]), [[1, "film", 3], [3, "film", 7], [5, "film", 11], [7, "film2", 1], [9, "film2", 3], [11, "film2", 5]]);
  assert.equal(moments({ ...project, tracks: [] }, media).length, 0);
  assert.equal(moments(project, [media[2]!])[0]!.at < 15, true);
});
test("a headline looks like the captions, and keeps a size somebody chose", () => {
  const h = headlineFor("Short", project);
  assert.deepEqual([h.look, h.color, h.size], ["box", "#e88d1f", 0.12]);
  assert.equal(reworded(h, "Quite a bit longer than that, really").size, 0.095);
  assert.equal(reworded({ ...h, size: 0.2 }, "Quite a bit longer than that").size, 0.2);
});
test("the preview has only what the thumbnail has", () => {
  const words = (p: Project) => p.tracks.flatMap(x => (x.kind === "text" ? x.items.map(i => i.id) : []));
  assert.deepEqual(words(preview(project, false, null)), []);
  assert.deepEqual(words(preview(project, true, headlineFor("A", project))), ["w", HEADLINE]);
  assert.deepEqual(words(preview(project, false, headlineFor(" ", project))), []);
  assert.deepEqual([captionsAt(project, 2), captionsAt(project, 5)], [true, false]);
});
test("only what can be done is offered, and the newest version stands for the rest", () => {
  assert.deepEqual(readyFor(t({ type: "product" })).map(r => r.id), ["tint"]);
  assert.equal(readyFor(t({})).some(r => r.for === "words"), false);
  assert.equal(readyFor(t({ headline: headlineFor("A", project) })).some(r => r.id === "bigger"), true);
  assert.equal(readyFor(t({ headline: headlineFor("A", project) })).some(r => r.id === "font"), false);
  assert.equal(readyFor(t({ headline: { ...headlineFor("A", project), look: "poster" } })).some(r => r.id === "font"), true);
  const all = [t({}), t({ id: "b", version: 2 }), t({ id: "c", root: "c", made_at: "2026-12-31T11:00:00Z" })];
  assert.deepEqual(newestOf(all).map(x => x.id), ["c", "b"]);
  assert.deepEqual(versionsOf(all, all[1]!).map(x => x.id), ["a", "b"]);
});

test("a size that is the video's own is not offered twice, and one it has already is not offered at all", () => {
  const tall = { format: "9:16" as const }, wide = { format: "16:9" as const };
  assert.deepEqual(shapesFor(tall).map(s => s.id), ["video", "wide", "square", "portrait"]);
  assert.deepEqual(shapesFor(wide).map(s => s.id), ["video", "tall", "square", "portrait"]);
  assert.deepEqual(otherSizes(tall, { w: 1920, h: 1080 }).map(s => s.id), ["video", "square", "portrait"]);
});
