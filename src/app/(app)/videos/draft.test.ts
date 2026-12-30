import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chooseKind } from "./choices.ts";
import { EMPTY, OWN_MAX, SCENES, addOwnPicture, backToOwn, takeOwnJob, parseDraft, reach, scenarioMissing, scenePicture, scenarioName, typeOwn, type OwnPicture, type VideoDraft } from "./draft.ts";

/** Every video needs a script. */
const SCRIPTED = { ...EMPTY.choices, script: "She takes ten minutes." }, READY: VideoDraft = { ...EMPTY, choices: SCRIPTED };

test("the next steps open only once a scenario is chosen", () => {
  assert.equal(reach(EMPTY, 8), 0);
  assert.equal(scenarioMissing({ ...EMPTY, start: "scene", scene: "deck" }), "Add your script to continue");
  assert.equal(reach({ ...READY, start: "scene", scene: "deck" }, 8), 2);
  // With a script and no background, the script says where it is. A logo needs neither.
  assert.deepEqual([reach(READY, 8), scenarioName(READY)], [2, "The place in your script"]);
  assert.equal(scenarioMissing({ ...EMPTY, start: "scene", scene: "fresh", choices: chooseKind(EMPTY.choices, "logo") }), null);
});

test("typing an idea chooses it, emptying it lets go, and neither touches another choice", () => {
  const scene: VideoDraft = { ...EMPTY, start: "scene", scene: "deck" };
  const typed = typeOwn(scene, "a mum takes ten minutes");
  assert.equal(typed.start, "own");
  assert.equal(typed.scene, "deck");
  assert.equal(typeOwn(typed, "").start, null);
  assert.equal(typeOwn(scene, "").start, "scene");
  assert.equal(typeOwn(EMPTY, "x".repeat(OWN_MAX + 50)).own.length, OWN_MAX);
});

const shot = (url: string, idea: string): OwnPicture => ({ url, idea, color: "green", who: "saved:1", whoName: "Maya", score: 86, passed: true, issue: null });

test("the person's own words need their picture, and a new one when the words change", () => {
  let d = typeOwn(READY, "a mum rests ");
  // Words without a picture are not a background, so the script decides.
  assert.equal(scenarioName(d), "The place in your script");
  d = addOwnPicture(d, shot("/1", "a mum rests"));
  assert.equal(scenarioName(d), "Your own background");
  assert.equal(scenarioMissing(d), null);
  d = typeOwn(d, "a dad rests");
  assert.equal(scenarioName(d), "The place in your script");
  // The new one is used, and the first can be had back with its words.
  d = addOwnPicture(d, shot("/2", "a dad rests"));
  assert.equal(d.ownUrl, "/2");
  d = backToOwn(d, d.ownPictures[1]!);
  assert.deepEqual([d.own, d.ownUrl, reach(d, 8)], ["a mum rests", "/1", 2]);
  assert.deepEqual(parseDraft(JSON.stringify(d)), d);
});

test("a picture made in the background arrives with what it was asked for, once", () => {
  const ownJob = [{ id: "j", idea: "a mum rests", color: "blue", who: "dog", whoName: "A dog" }];
  const d: VideoDraft = { ...typeOwn({ ...EMPTY, choices: SCRIPTED }, "a mum rests"), ownJob };
  assert.deepEqual(parseDraft(JSON.stringify(d)).ownJob, ownJob);
  const answer = { id: "j", status: "done" as const, shots: [{ url: "/1", score: 61, ok: false, note: "Four legs" }] };
  assert.equal(scenarioMissing(d), "Your background is being made");
  const now = takeOwnJob(d, answer);
  assert.deepEqual(now.ownPictures, [{ url: "/1", idea: "a mum rests", color: "blue", who: "dog", whoName: "A dog", score: 61, passed: false, issue: "Four legs" }]);
  assert.deepEqual([now.ownJob, scenarioMissing(now)], [[], null]);
  assert.equal(takeOwnJob(now, answer), now);
  // One that failed leaves the pictures as they were.
  assert.deepEqual(takeOwnJob(d, { ...answer, shots: [{ url: null, score: null, ok: false, note: "Refused." }] }).ownPictures, []);
});

test("a picture that arrives after another scenario was chosen does not take over", () => {
  const d = addOwnPicture({ ...typeOwn(EMPTY, "a mum rests"), start: "scene", scene: "deck" }, shot("/1", "a mum rests"));
  assert.equal(scenarioName(d), "Outdoors");
});

test("one of their own that was chosen meanwhile stays chosen, and is never the one let go", () => {
  let d = addOwnPicture(typeOwn(EMPTY, "first"), shot("/first", "first"));
  for (let i = 1; i <= 8; i++) d = takeOwnJob({ ...d, ownJob: [{ id: "j", idea: `idea ${i}`, color: "blue", who: "dog", whoName: "A dog" }] }, { id: "j", status: "done", shots: [{ url: `/${i}`, score: 90, ok: true, note: "" }] });
  assert.equal(scenarioName(d), "Your own background");
  assert.deepEqual(d.ownPictures.map(p => p.url), ["/8", "/7", "/6", "/5", "/4", "/first"]);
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
