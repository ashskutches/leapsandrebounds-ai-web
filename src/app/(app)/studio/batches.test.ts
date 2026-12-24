import { test } from "node:test";
import assert from "node:assert/strict";
import { ago, autoImage, fromBrief, newId, stable, statusMeta, timeLeft, toBrief, touch, wordsFor, type BatchImage, type Round } from "./batches.ts";
import type { CreatorState } from "./lib.ts";

const BASE = {
  mode: "post", contentType: "social_post", step: 1, reached: 1, goal: "lifestyle", audience: "busy_parents", placement: "instagram_feed", idea: "", inspiration: "",
  pick: { kind: "set", id: "a" }, color: "grey", avatarId: "", themeId: "", accent: "#ffffff", answers: { setting: "living_room", person: "bouncing", light: "morning" },
  layout: "text_top", headline: "", subline: "", cta: "", font: "montserrat", scene: "", sceneEdited: false, rewordedFor: "", model: "m", drafts: 1, images: [], selected: 0,
  copy: null, layers: [], name: "", confidence: null, confidenceBefore: null, imageChosen: false,
} as unknown as CreatorState;
const key = (s: CreatorState) => JSON.stringify([s.idea, s.answers]);
const img = (over: Partial<BatchImage>) => ({ id: "i", status: "ready", created_at: "2026-01-01T00:00:00Z", finished_at: "2026-01-01T00:01:00Z", ...over }) as BatchImage;
const round = (images: BatchImage[]) => ({ images, copy_status: "none" }) as unknown as Round;

test("a prompt written from the choices is not saved, an edited or reworded one is", () => {
  assert.deepEqual([toBrief({ ...BASE, scene: "auto" }, false).scene, toBrief({ ...BASE, scene: "auto" }, false).sceneSource], ["", "composed"]);
  assert.equal(toBrief({ ...BASE, scene: "mine", sceneEdited: true }, false).sceneSource, "edited");
  assert.equal(toBrief({ ...BASE, scene: "better" }, true).scene, "better");
});

test("a form survives saving and opening", () => {
  const s = { ...BASE, idea: "patio", scene: "better", touched: ["light"] } as CreatorState;
  const back = fromBrief(BASE, toBrief(s, true, "Set A"), "Named", key);
  assert.equal(back.name, "Named");
  assert.equal(back.rewordedFor, key(back));
  assert.deepEqual(toBrief(back, true, "Set A"), toBrief(s, true, "Set A"));
});

test("only a person's own choices are touched, not what a format preset sets", () => {
  assert.deepEqual(touch(BASE, { contentType: "ad", goal: "promo", layout: "text_left" }), []);
  assert.deepEqual(touch(BASE, { answers: { ...BASE.answers, setting: "patio" } }), ["setting"]);
  assert.deepEqual(touch({ ...BASE, touched: ["setting"] } as CreatorState, { avatarId: "x", goal: "lifestyle" }), ["setting", "person"]);
});

test("the picture on show is the first to finish in the newest round, and does not jump", () => {
  const a = img({ id: "a", finished_at: "2026-01-01T00:02:00Z" }), b = img({ id: "b", finished_at: "2026-01-01T00:01:00Z" });
  assert.equal(autoImage([round([a, b])])?.id, "b");
  assert.equal(autoImage([round([img({ status: "pending" })]), round([a])]), null);
  assert.equal(autoImage([round([img({ status: "failed" })]), round([a])])?.id, "a");
  assert.equal(autoImage([]), null);
});

test("words typed in the form win over written ones", () => {
  const copy = { headline: "Written", subline: "Line", cta: "Go" } as never;
  assert.deepEqual(wordsFor({ headline: "Mine", subline: "", cta: "" }, copy), { headline: "Mine", subline: "Line", cta: "Go" });
});

test("status, time and ids read plainly", () => {
  assert.equal(statusMeta("partial").label, "Needs attention");
  assert.equal(statusMeta("queued").label, "In progress");
  assert.equal(timeLeft(null), "");
  assert.equal(timeLeft(10), "less than a minute left");
  assert.equal(timeLeft(130), "about 2 min left");
  const now = Date.parse("2026-06-02T12:00:00Z");
  assert.equal(ago("2026-06-02T11:56:00Z", now), "4 min ago");
  assert.equal(ago("2026-06-01T11:00:00Z", now), "1 day ago");
  assert.match(newId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("the same content is the same, whatever order its keys come back in", () => {
  assert.equal(stable({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: null } }), stable({ a: { c: null, d: [1, { x: 1, y: 2 }] }, b: 1 }));
  assert.notEqual(stable([1, 2]), stable([2, 1]));
});
