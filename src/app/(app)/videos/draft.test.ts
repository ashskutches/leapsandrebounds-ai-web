import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { EMPTY, OWN_MAX, SCENES, parseDraft, reach, scenePicture, scenarioName, typeOwn, type VideoDraft } from "./draft.ts";

test("the next steps open only once a scenario is chosen", () => {
  assert.equal(reach(EMPTY, 8), 0);
  assert.equal(reach({ ...EMPTY, start: "scene", scene: "deck" }, 8), 7);
  assert.equal(reach({ ...EMPTY, start: "own", own: "   " }, 8), 0);
  assert.equal(reach({ ...EMPTY, start: "picture" }, 8), 0);
});

test("typing an idea chooses it, emptying it lets go, and neither touches another choice", () => {
  const scene: VideoDraft = { ...EMPTY, start: "scene", scene: "deck" };
  const typed = typeOwn(scene, "a mum takes ten minutes");
  assert.equal(scenarioName(typed), "Your own idea");
  assert.equal(typed.scene, "deck");
  assert.equal(typeOwn(typed, "").start, null);
  assert.equal(typeOwn(scene, "").start, "scene");
  assert.equal(typeOwn(EMPTY, "x".repeat(OWN_MAX + 50)).own.length, OWN_MAX);
});

test("a saved draft comes back, and a damaged one opens empty", () => {
  const d: VideoDraft = { ...EMPTY, start: "picture", picture: { thumb: "data:,", note: "Soft light." } };
  assert.deepEqual(parseDraft(JSON.stringify(d)), d);
  for (const raw of [null, "", "{", "null", "7", '"x"']) assert.deepEqual(parseDraft(raw), EMPTY);
  assert.deepEqual(parseDraft('{"start":"nope","scene":"gone","own":4,"research":{},"picture":{"thumb":1}}'), EMPTY);
});

test("every scenario has its picture", () => {
  for (const s of SCENES) assert.ok(existsSync(`public${scenePicture(s.id)}`), s.id);
});
