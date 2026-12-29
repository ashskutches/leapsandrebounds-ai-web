import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS, type Choices } from "./choices.ts";
import { EMPTY, colorOf, parseDraft, reach, type VideoDraft } from "./draft.ts";
import { addVersion, changedSince, editBeat, editPrompt, keepScript, needsWriting, promptInput, promptMissing, times, undoVersion, versionOf, type Beat, type Version } from "./prompt.ts";

const people = [{ id: "2" }, { id: "1" }];
const beat = (seconds: number): Beat => ({ name: "Hook", shows: "A room.", caption: "Hi", says: "", camera: "still", seconds });
const start = (choices: Partial<Choices> = {}): VideoDraft => ({ ...EMPTY, start: "scene", scene: "deck", choices: { ...DEFAULTS, ...choices } });
const input = (d: VideoDraft) => promptInput(d, colorOf(d), people)!;
const written = (d: VideoDraft, prompt = "First."): Version => ({ id: "v", by: "claude", input: input(d), prompt, scriptFor: prompt, beats: [3, 3, 2, 3, 2, 2].map(beat), checks: [{ id: "voice", ok: true, note: "" }], reviewed: true, answers: null });

test("choices are sent as ids, with the default person named", () => {
  const i = input(start());
  assert.deepEqual(i.scenario, { kind: "scene", id: "deck" });
  assert.equal(i.choices.color, "red");
  assert.deepEqual(i.choices.who, { kind: "saved", id: "1" });
  assert.deepEqual(promptInput(start(), "red", [])!.choices.who, { kind: "anyone" });
  assert.equal(promptInput(EMPTY, "green", people), null);
});

test("the first edit keeps Claude's version whole, and Undo brings it back", () => {
  let d = addVersion(start(), written(start()));
  d = editPrompt(editPrompt(d, "First. A"), "First. Also a dog.");
  assert.equal(d.versions.length, 2);
  assert.equal(promptMissing(d), "Update the script to match your prompt");
  assert.equal(reach(d, 8), 2);
  assert.equal(promptMissing(keepScript(d)), null);
  d = undoVersion(d);
  assert.equal(versionOf(d)!.prompt, "First.");
  assert.equal(reach(d, 8), 3);
  // Something new after an Undo replaces what was undone.
  d = addVersion(d, written(start(), "Second."));
  assert.deepEqual(d.versions.map(v => v.prompt), ["First.", "Second."]);
});

test("a changed line is no longer a checked line", () => {
  const d = editBeat(addVersion(start(), written(start())), 1, { says: "Start small" });
  assert.equal(versionOf(d)!.beats[1]!.says, "Start small");
  assert.deepEqual(versionOf(d)!.checks.map(c => c.ok), [null]);
  assert.equal(promptMissing(d), null);
});

test("a change in step 1 or 2 is named, and only Claude's own words are written again by themselves", () => {
  const d = addVersion(start(), written(start()));
  const now = { ...d, choices: { ...d.choices, color: "blue", voice: "none" } };
  assert.deepEqual(changedSince(versionOf(d)!.input, input(now)), ["colour", "voice"]);
  assert.equal(needsWriting(d, input(d)), false);
  assert.equal(needsWriting(now, input(now)), true);
  assert.equal(needsWriting(editPrompt(now, "Mine."), input(now)), false);
  assert.equal(needsWriting(start(), input(start())), true);
  // A script with the wrong seconds cannot go on.
  const longer = { ...d, choices: { ...d.choices, length: 30 } };
  assert.equal(reach(longer, 8), 2);
  assert.match(promptMissing(longer)!, /length changed/);
});

test("versions survive a refresh, and damaged ones are dropped", () => {
  const d = editPrompt(addVersion(start(), written(start())), "Mine.");
  assert.deepEqual(parseDraft(JSON.stringify(d)), d);
  const bad = parseDraft(JSON.stringify({ ...d, versions: [{ prompt: "x" }, null, d.versions[0]], versionAt: 9 }));
  assert.deepEqual([bad.versions.length, bad.versionAt], [1, 0]);
  assert.deepEqual(times(d.versions[0]!.beats).at(-1), { from: 13, to: 15 });
});
