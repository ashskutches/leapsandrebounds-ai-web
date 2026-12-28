import { test } from "node:test";
import assert from "node:assert/strict";
import { STEPS, stepIndex } from "./steps.ts";

test("the steps are in the agreed order", () => {
  assert.deepEqual(STEPS.map(s => s.id), ["scenario", "choices", "prompt", "previews", "decision", "video", "edit", "export"]);
});

test("a link opens its step, and an unknown one opens the first", () => {
  assert.equal(stepIndex("prompt"), 2);
  for (const id of [null, undefined, "", "nope"]) assert.equal(stepIndex(id), 0);
});
