import { test } from "node:test";
import assert from "node:assert/strict";
import { counted, extOf, fileNames, mediaName, sections, type Media } from "./library.ts";

const m = (over: Partial<Media>): Media => ({
  ref: "r", source: "image", collection: "c", collection_name: null, kind: "picture", section: "round", section_n: 1, n: 0, url: "u", thumb_url: null, prompt: null, note: "", score: null, passed: null,
  made_at: "2026-12-30T10:00:00Z", made_by: null, seconds: null, in_use: false, size: null, name: null, favorite: false, deleted_at: null, deleted_by: null, ...over,
});

test("a picture is called by its own name, or by where it comes from", () => {
  assert.equal(mediaName(m({ name: "Hero" })), "Hero");
  assert.equal(mediaName(m({ section_n: 2, n: 0 })), "Generate 2, picture 1");
  assert.equal(mediaName(m({ section: "preview", n: 3, in_use: true })), "Preview 3");
  assert.equal(mediaName(m({ section: "finished", note: "export" })), "Edited video");
  assert.equal(mediaName(m({ section: "thumbnail", section_n: 2 })), "Thumbnail, version 2");
});

test("a batch goes by press of Generate, newest first", () => {
  const s = sections("image", [m({ ref: "a" }), m({ ref: "c", section_n: 2, n: 1 }), m({ ref: "b", section_n: 2 })]);
  assert.deepEqual(s.map(x => [x.title, x.items.map(i => i.ref)]), [["Generate 2", ["b", "c"]], ["Generate 1", ["a"]]]);
});

test("a video leaves nothing out, and empty parts are not shown", () => {
  const all = [m({ ref: "t", section: "try" }), m({ ref: "o", section: "preview", n: 1 }), m({ ref: "p", section: "preview", n: 2, in_use: true }), m({ ref: "f", section: "finished", kind: "video" }), m({ ref: "h", section: "thumbnail" })];
  assert.deepEqual(sections("video", all).map(x => [x.id, x.items.map(i => i.ref)]), [["finished", ["f"]], ["thumbnails", ["h"]], ["previews", ["p"]], ["before", ["t", "o"]]]);
});

test("counts and file names read plainly", () => {
  assert.deepEqual([counted(1, 0), counted(4, 1), counted(0, 2), counted(0, 0)], ["1 picture", "4 pictures, 1 video", "2 videos", "0 pictures"]);
  assert.deepEqual(fileNames([{ name: "Hero shot!", ext: "jpg" }, { name: "hero shot", ext: "jpg" }, { name: "…", ext: "png" }]), ["hero-shot.jpg", "hero-shot-2.jpg", "picture.png"]);
  assert.deepEqual([extOf("image/png", "picture"), extOf("", "video"), extOf("image/jpeg", "picture")], ["png", "mp4", "jpg"]);
});
