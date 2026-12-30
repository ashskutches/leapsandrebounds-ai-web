import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY, addOwnPicture, parseDraft, typeOwn, type VideoDraft } from "./draft.ts";
import { copyDraft, describe, isEmpty, openDraft, videoName } from "./saved.ts";

const beats = [1, 2, 3, 4, 5, 6].map(() => ({ name: "A", shows: "S", caption: "C", says: "", camera: "still" as const, seconds: 2.5 }));
const version = (id: string) => ({ id, by: "claude" as const, prompt: "P", scriptFor: "P", beats, checks: [], reviewed: true, input: { scenario: { kind: "scene" as const, id: "deck" }, choices: { ...EMPTY.choices, color: "red", who: { kind: "anyone" } } } });
const deck: VideoDraft = { ...EMPTY, start: "scene", scene: "deck" };

test("the list says what a video is about and where to carry on", () => {
  assert.deepEqual(describe(EMPTY), { title: "", step: 1, cover_url: null });
  // The choices all have defaults, so the prompt is the next thing to do.
  assert.deepEqual(describe({ ...deck, choices: { ...deck.choices, script: "Hi." } }), { title: "Outdoors", step: 3, cover_url: "/brand/scenarios/deck.webp" });
  assert.equal(describe({ ...deck, versions: [version("a")], versionAt: 0 }).step, 4);
  const own = addOwnPicture(typeOwn(EMPTY, "a mum rests"), { url: "/own.png", idea: "a mum rests", color: "green", who: "saved:1", whoName: "Maya", score: 86, passed: true, issue: null });
  assert.deepEqual([describe(own).title, describe(own).cover_url], ["a mum rests", "/own.png"]);
});

test("a video goes by its own name, then by what it is about", () => {
  assert.equal(videoName({ name: "Spring", title: "Outdoors" }), "Spring");
  assert.equal(videoName({ name: "", title: "" }), "Untitled video");
  assert.equal(videoName({ name: "", title: "x".repeat(90) }).length, 60);
});

test("an untouched video is empty, also after it was read back", () => {
  assert.equal(isEmpty(EMPTY), true);
  assert.equal(isEmpty(parseDraft(JSON.stringify(EMPTY))), true);
  assert.equal(isEmpty(deck), false);
});

test("versions from before they had ids get one, once, and a copy gets its own", () => {
  const old = openDraft({ ...deck, versions: [{ ...version(""), id: undefined }], versionAt: 0 });
  assert.match(old.versions[0]!.id, /^[0-9a-f-]{36}$/);
  assert.equal(openDraft(old).versions[0]!.id, old.versions[0]!.id);
  const copy = copyDraft({ ...old, previews: { ...old.previews, job: { id: "j", keys: {}, over: [] } } });
  assert.notEqual(copy.versions[0]!.id, old.versions[0]!.id);
  assert.equal(copy.previews.job, null);
  assert.equal(openDraft("nonsense").start, null);
});
