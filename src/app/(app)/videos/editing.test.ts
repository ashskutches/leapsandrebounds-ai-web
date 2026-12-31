import assert from "node:assert/strict";
import test from "node:test";
import { fileName } from "./editing.ts";

test("a download has a plain name", () => {
  assert.equal(fileName("Dog & cat: the \u201cbig\u201d day!"), "leaps-and-rebounds-dog-cat-the-big-day.mp4");
  assert.equal(fileName("\u72ac"), "leaps-and-rebounds.mp4");
  assert.equal(fileName("Dog day", "jpg"), "leaps-and-rebounds-dog-day-thumbnail.jpg");
});
