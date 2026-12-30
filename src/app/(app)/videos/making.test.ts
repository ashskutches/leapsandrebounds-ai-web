import { test } from "node:test";
import assert from "node:assert/strict";
import { findings, inTakes, allReady, makingNote, said, soundTrouble, type Making, type MakingShot } from "./making.ts";

const shot = (over: Partial<MakingShot> = {}): MakingShot => ({ id: "s", n: 1, covers: [1], kind: "moving", seconds: 3, image_url: "/1", state: "ready", tries: 0, note: "", score: 88, passed: true, url: null, final: false, by: null, ...over });
const make = (over: Partial<Making> = {}): Making => ({ id: "m", status: "running", note: "", stopping: false, by: null, current: true, shots: [shot(), shot({ state: "making" })], ...over });

test("a shot never says it passed when nobody said so", () => {
  assert.equal(said(shot(), make()), "Ready");
  assert.equal(said(shot({ passed: false }), make()), "Ready, as you chose");
  assert.equal(said(shot({ passed: null }), make()), "Ready, as you chose");
  assert.equal(said(shot({ kind: "still", passed: null }), make()), "Your image, with a slow zoom");
  assert.equal(said(shot({ state: "making", tries: 1 }), make()), "Making it once more, calmer");
  assert.equal(said(shot({ state: "waiting" }), make({ status: "stopped" })), "Not started");
});

test("the note says what the video waits for", () => {
  assert.equal(makingNote(null), "");
  assert.equal(makingNote(make()), "1 of 2 shots ready");
  assert.equal(makingNote(make({ stopping: true })), "Stopping");
  assert.equal(makingNote(make({ status: "paused", shots: [shot(), shot({ state: "asking" })] })), "One shot needs your answer");
  assert.equal(makingNote(make({ status: "paused", shots: [shot({ state: "asking" })] })), "Your video needs your answer");
  assert.equal(makingNote(make({ shots: [shot({ state: "finishing", covers: [1, 2, 3, 4, 5] })] })), "Being made in full quality");
  assert.equal(makingNote(make({ status: "paused" })), "Waiting for you");
  assert.equal(makingNote(make({ status: "done" })), "All shots are ready");
  assert.equal(makingNote(make({ status: "done", cut: { url: "/v", download: "/d", seconds: 15 } })), "Your video is ready");
  assert.equal(makingNote(make({ shots: [shot({ url: "/1" }), shot({ kind: "still" })] })), "Putting it together");
});

test("the whole video can be watched once every shot has its clip or its image", () => {
  assert.equal(allReady(make({ shots: [shot({ url: "/1" }), shot({ kind: "still" })] })), true);
  assert.equal(allReady(make({ shots: [shot({ url: null })] })), false);
  assert.equal(allReady(make({ shots: [shot({ url: "/1", state: "asking" })] })), false);
  assert.equal(allReady(make({ shots: [] })), false);
});

test("sound that is missing says why, and sound that is there says nothing", () => {
  const ready = { voice: { state: "ready" as const, note: "", name: "Bella" }, music: { state: "none" as const, note: "" } };
  assert.deepEqual(soundTrouble(make({ status: "done", sound: ready })), []);
  assert.deepEqual(soundTrouble(make({ status: "running", sound: null })), []);
  assert.deepEqual(soundTrouble(make({ status: "done", current: true, sound: null })), [{ line: "This video has no sound yet.", again: true }]);
  assert.deepEqual(soundTrouble(make({ status: "done", sound: { voice: { state: "long", note: "Too long." }, music: { state: "failed", note: "" } } })), [{ line: "Too long.", again: false }, { line: "The music could not be made.", again: true }]);
  assert.match(soundTrouble(make({ status: "done", sound: { ...ready, voice: { state: "upload", note: "x" } } }))[0]!.line, /Edit step/);
});

test("a video in a few takes is made the way videos are made now, and separate clips are not", () => {
  const shots = (n: number) => Array.from({ length: n }, () => ({}) as MakingShot);
  assert.deepEqual([inTakes({ shots: shots(3), takes: true }), inTakes({ shots: shots(5), takes: false }), inTakes({ shots: shots(1) }), inTakes({ shots: shots(5) })], [true, false, true, false]);
});
test("the last look says only what was found, in our words", () => {
  const check = (name: string, ok: boolean, note = "") => ({ name, ok, at_s: ok ? null : 1, note });
  assert.deepEqual(findings({ ok: false, score: 68, checks: [check("hook", false, "Start on the bounce."), check("pace", true)] }), [{ name: "Opening", note: "Start on the bounce.", at: 1 }]);
});
