import { test } from "node:test";
import assert from "node:assert/strict";
import { STEPS, stepIndex, stepsFor } from "./steps.ts";

test("the steps are in the agreed order", () => {
  assert.deepEqual(STEPS.map(s => s.id), ["scenario", "choices", "prompt", "previews", "video", "edit"]);
});

test("a thumbnail comes last, and only where it can be made", () => {
  assert.equal(stepsFor(true).at(-1)!.id, "thumbnail");
  assert.equal(stepsFor(false), STEPS);
  assert.equal(stepIndex("thumbnail"), STEPS.length);
});

test("a link opens its step, and an unknown one opens the first", () => {
  assert.equal(stepIndex("prompt"), 2);
  for (const id of [null, undefined, "", "nope"]) assert.equal(stepIndex(id), 0);
});
