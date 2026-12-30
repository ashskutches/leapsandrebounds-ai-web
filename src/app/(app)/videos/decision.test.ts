import { test } from "node:test";
import assert from "node:assert/strict";
import { firstQuote, inWords, parseAnswers, reachDecided, rejections, type Answers, type Approval , type Quote } from "./decision.ts";
import { textNow, typeDetail } from "./detail.ts";
import { EMPTY, colorOf, type VideoDraft } from "./draft.ts";
import { addVersion, promptInput, type Beat, type Version } from "./prompt.ts";

const base: VideoDraft = { ...EMPTY, start: "scene", scene: "deck" };
const beats = [3, 3, 2, 3, 2, 2].map((seconds): Beat => ({ name: "Hook", shows: "A room.", caption: "", says: "", camera: "still", seconds }));
const version = (answers: Answers | null = null): Version => ({ id: "v", by: "claude", input: promptInput(base, colorOf(base), [])!, prompt: "P", scriptFor: "P", beats, checks: [], reviewed: true, answers });
const no = (wrong: string): Answers => ({ wrong: [wrong], instead: [], note: "", images: [] });

test("rejections in a row are counted through edits by hand, and end with a fresh start", () => {
  let d = addVersion(addVersion(base, version()), version(no("light")));
  assert.deepEqual(rejections(d), [no("light")]);
  // An edit is not another rejection.
  d = typeDetail(d, textNow(d).replace("A room.", "A kitchen."));
  assert.equal(d.versions.length, 3);
  assert.equal(rejections(d).length, 1);
  d = addVersion(d, version(no("place")));
  assert.deepEqual(rejections(d).map(a => a.wrong[0]), ["light", "place"]);
  assert.deepEqual(rejections(addVersion(d, version())), []);
});

test("the answers become one line, whatever was skipped", () => {
  assert.equal(inWords({ wrong: ["light", "angle"], instead: ["warmer"], note: " softer ", images: [2] }), "Not right: the light or mood, the camera angle. Wanted instead: warmer. softer");
  assert.equal(inWords({ wrong: ["person"], instead: ["other"], note: "", images: [] }), "Not right: the person.");
  assert.equal(inWords({ wrong: [], instead: [], note: "", images: [] }), "");
  assert.deepEqual(parseAnswers({ wrong: ["light", 3], images: [2, 9] }), { wrong: ["light"], instead: [], note: "", images: [2] });
  assert.equal(parseAnswers(undefined), null);
});

test("the video step opens only with an approval that still holds", () => {
  const shot = { url: "/1", score: null, ok: true, note: "", made: "k" }, made = { ...base, previews: { ...base.previews, shots: [shot, shot, shot, shot, shot] } };
  const yes = { holds: true } as Approval;
  assert.equal(reachDecided(made, 7, 4, null), 4);
  assert.equal(reachDecided(made, 7, 4, yes), 5);
  assert.equal(reachDecided(made, 7, 4, { ...yes, holds: false }), 4);
  // Begun, and then changed: it needs a new yes. One that is finished can still be opened.
  assert.equal(reachDecided(made, 7, 4, { ...yes, holds: false, started: true }), 4);
  assert.equal(reachDecided(made, 7, 4, { ...yes, started: true, made: true }), 6);
  assert.equal(reachDecided(made, 2, 4, yes), 2);
  assert.equal(reachDecided({ ...made, previews: { ...made.previews, job: { id: "j", keys: {}, over: [] } } }, 7, 4, yes), 4);
});

test("a price that can be approved is shown first", () => {
  const q = (model: string, refused: string | null = null) => ({ model, refused }) as Quote;
  assert.equal(firstQuote([q("best"), q("lower")], "best")!.model, "best");
  assert.equal(firstQuote([q("best", "Over the limit."), q("lower")], "best")!.model, "lower");
  assert.equal(firstQuote([q("best", "Over."), q("lower", "Over.")], "best")!.model, "best");
  assert.equal(firstQuote([], "best"), undefined);
});
