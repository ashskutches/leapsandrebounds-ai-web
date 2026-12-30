import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS } from "./choices.ts";
import { EMPTY, colorOf, parseDraft, reach, type VideoDraft } from "./draft.ts";
import { textNow, typeDetail } from "./detail.ts";
import { addVersion, promptInput } from "./prompt.ts";
import { adoptJob, notMade, outOfDate, previewsMissing, startJob, takeJob, toggleMark, type Job } from "./previews.ts";

const input = (d: VideoDraft) => promptInput(d, colorOf(d), [{ id: "1" }])!;
const base = (() => {
  const d: VideoDraft = { ...EMPTY, start: "scene", scene: "deck", choices: DEFAULTS };
  return addVersion(d, { id: "v", by: "claude", input: input(d), prompt: "P", scriptFor: "P", checks: [], reviewed: true, answers: null, beats: [3, 3, 2, 3, 2, 2].map((seconds, i) => ({ name: "A", shows: `Shows ${i + 1}`, caption: "Hi", says: "", camera: "still" as const, seconds })) });
})();
const job = (id: string, ns: number[], over: Partial<Job> = {}): Job => ({ id, status: "done", together: { ok: true, note: "" }, shots: ns.map(n => ({ n, state: "ready", url: `/${id}-${n}`, score: 86, ok: true, note: "" })), ...over });
const made = takeJob(startJob(base, "a", input(base), [1, 2, 3, 4, 5]), job("a", [1, 2, 3, 4, 5]));

test("the decision opens once all five are there and nothing is being made", () => {
  assert.equal(reach(base, 8), 3);
  const going = startJob(base, "a", input(base), [1, 2, 3, 4, 5]);
  const some = takeJob(going, job("a", [1, 2], { status: "running" }));
  assert.deepEqual(notMade(some), [3, 4, 5]);
  assert.equal(previewsMissing(some, input(some)), "Making your previews");
  assert.equal(reach(some, 8), 3);
  assert.equal(previewsMissing(made, input(made)), null);
  assert.equal(reach(made, 8), 7);
});

const say = (from: string, to: string) => typeDetail(made, textNow(made).replace(from, to));
test("a new script makes every picture new, and what only sounds or stands on it does not", () => {
  assert.deepEqual(outOfDate(say("Shows 2", "Something else"), input(made)), [1, 2, 3, 4, 5]);
  assert.deepEqual(outOfDate(say("Shows 2\nOn screen: Hi", "Shows 2\nOn screen: New words"), input(made)), []);
  assert.equal(outOfDate(say("Shows 2\nOn screen: Hi", "Shows 2\nOn screen: Hi\nSpoken: New"), input(made)).length, 5);
  // They leave the screen when the new ones are asked for.
  const next = say("Shows 2", "Something else"); assert.deepEqual(startJob(toggleMark(next, 3), "z", input(next), [1, 2, 3, 4, 5]).previews.shots, [null, null, null, null, null]);
  assert.equal(startJob(made, "z", input(made), [2]).previews.shots.filter(Boolean).length, 5);
  assert.equal(outOfDate(say("Shows 1\n", "Shows 1\nSame throughout: A blue tee.\n"), input(made)).length, 5);
  const quiet = { ...made, choices: { ...made.choices, voice: "none", music: "calm", captions: "bold" } };
  assert.deepEqual(outOfDate(quiet, input(quiet)), []);
  const blue = { ...made, choices: { ...made.choices, color: "blue" } };
  assert.deepEqual(outOfDate(blue, input(blue)), [1, 2, 3, 4, 5]);
  assert.equal(previewsMissing(blue, input(blue)), "5 pictures no longer match");
});

test("making one again replaces it and its mark, and leaves the others alone", () => {
  let d = toggleMark(toggleMark(made, 2), 4);
  d = takeJob(startJob(d, "b", input(d), [2]), { ...job("b", [2]), shots: [...job("b", [2]).shots, { n: 4, state: "ready", url: "/a-4", score: null, ok: false, note: "Odd." }] });
  assert.equal(d.previews.shots[1]!.url, "/b-2");
  // What changed is named. Nothing is "new" in a first set, and the next round starts again.
  assert.deepEqual([made.previews.fresh, d.previews.fresh], [[], [2]]);
  assert.deepEqual(startJob(d, "c", input(d), [3]).previews.fresh, []);
  assert.deepEqual(d.previews.marks, [4]);
  // A kept picture keeps its product check, and gets the reviewer's new opinion.
  assert.deepEqual([d.previews.shots[3]!.score, d.previews.shots[3]!.ok, d.previews.shots[3]!.note], [86, false, "Odd."]);
  assert.equal(d.previews.job, null);
});

test("an answer about other work is ignored, and a failed picture leaves the old one", () => {
  assert.equal(takeJob(made, job("zzz", [1])), made);
  const d = takeJob(startJob(made, "c", input(made), [3]), job("c", [], { shots: [{ n: 3, state: "failed", url: null, score: null, ok: false, note: "Refused." }] }));
  assert.equal(d.previews.shots[2]!.url, "/a-3");
  assert.deepEqual(d.previews.fresh, []);
});

test("previews survive a refresh, with the work still going", () => {
  const d = startJob(toggleMark(made, 6), "b", input(made), [2]);
  assert.deepEqual(parseDraft(JSON.stringify(d)), d);
  assert.deepEqual(parseDraft(JSON.stringify({ ...d, previews: { shots: [{ url: 1 }], marks: [9, "x"], job: 4 } })).previews.marks, []);
});

test("the same previews already being made are followed under their own id", () => {
  const d = adoptJob(startJob(made, "mine", input(made), [2]), "mine", "theirs");
  assert.equal(d.previews.job!.id, "theirs");
  assert.equal(takeJob(d, job("theirs", [2])).previews.shots[1]!.url, "/theirs-2");
  assert.equal(adoptJob(d, "other", "x"), d);
});
