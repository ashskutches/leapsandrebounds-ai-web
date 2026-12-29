import assert from "node:assert/strict";
import test from "node:test";
import { fileName, noteSave, saved } from "./editing.ts";

test("a download has a plain name", () => {
  assert.equal(fileName("Dog & cat: the \u201cbig\u201d day!"), "leaps-and-rebounds-dog-cat-the-big-day.mp4");
  assert.equal(fileName("\u72ac"), "leaps-and-rebounds.mp4");
});
test("what comes after the editor waits for every save, also one that starts when another ends", async () => {
  assert.equal(await saved("a"), true);
  const done: number[] = [], wait = (n: number) => new Promise<void>(r => setTimeout(() => { done.push(n); r(); }, 5));
  const first = wait(1); noteSave("a", first); void first.then(() => noteSave("a", wait(2)));
  assert.equal(await saved("a"), true); assert.deepEqual(done, [1, 2]);
  noteSave("a", Promise.reject(new Error("no"))); assert.equal(await saved("a"), false);
  assert.equal(await saved("a"), true);
});
