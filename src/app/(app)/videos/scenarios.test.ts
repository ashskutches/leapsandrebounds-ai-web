import assert from "node:assert/strict";
import test from "node:test";
import { SCENES, backToOwn, addOwnPicture, EMPTY } from "./draft.ts";
import { isChosen, scenarioTiles, shortName } from "./scenarios.ts";

const own = { url: "https://x/1.png", idea: "A dog on the grass", color: "blue", who: "anyone", whoName: "Anyone", score: 90, passed: true, issue: null };
test("the team's names, favourites and removals are laid over the ready-made scenarios", () => {
  assert.deepEqual(scenarioTiles([]).shown.map(t => t.id), SCENES.map(s => s.id));
  const { shown, removed } = scenarioTiles([{ id: "deck", title: "Garden", favorite: true, hidden: false }, { id: "office", title: null, favorite: false, hidden: true }, { id: "n", title: "Dog", favorite: false, hidden: false, own }]);
  assert.deepEqual(shown.map(t => t.title).slice(0, 3), ["Garden", "Dog", "Living room"]);
  assert.deepEqual(removed.map(t => t.title), ["Work break"]);
  assert.equal(shown.length, SCENES.length);
  const tile = shown[1]!, d = backToOwn(addOwnPicture(EMPTY, own), own);
  assert.ok(isChosen(d, tile));
  assert.ok(!isChosen({ ...d, own: "Something else" }, tile));
});
test("this video's pictures are in the list at once, and once", () => {
  const team = { id: "n", title: "Dog", favorite: false, hidden: false, own }, next = { ...own, url: "https://x/2.png", idea: "A cat" };
  assert.deepEqual(scenarioTiles([team], [next, own]).shown.slice(0, 3).map(t => [t.id, t.title]), [[next.url, "A cat"], ["n", "Dog"], ["living", "Living room"]]);
  // One that was deleted does not come back from the video.
  assert.equal(scenarioTiles([{ ...team, hidden: true }], [own]).shown[0]!.id, "living");
});
test("a first name is short and ends at a word", () => {
  assert.equal(shortName("Create a scenario where, in the background, we have mountains"), "Create a scenario where, in the");
  assert.ok(shortName("x".repeat(90)).length <= 32);
});
