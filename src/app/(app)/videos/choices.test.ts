import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { DEFAULTS, missing, parseChoices, rebounderPicture, savedPerson, whoKey, whoName, type Choices, chooseKind, spokenWords, typeScript } from "./choices.ts";
import { EMPTY, SCENES, colorOf, parseDraft, reach, summary, type VideoDraft } from "./draft.ts";

const people = [{ id: "3", name: "Newest" }, { id: "1", name: "Maya" }];
const draft = (choices: Partial<Choices> = {}, more: Partial<VideoDraft> = {}): VideoDraft => ({ ...EMPTY, start: "scene", scene: "deck", ...more, choices: { ...DEFAULTS, ...choices } });

test("the colour follows the scenario until somebody presses one", () => {
  assert.equal(colorOf(draft()), "red");
  assert.equal(colorOf(draft({}, { scene: "fresh" })), "blue");
  assert.equal(colorOf(draft({ color: "pink" }, { scene: "fresh" })), "pink");
  assert.equal(colorOf(draft({}, { start: "own", own: "a mum" })), "green");
});

test("everything is chosen already, and only an unnamed animal holds the next step back", () => {
  assert.equal(missing(DEFAULTS), null);
  assert.equal(reach(draft({ script: "Hi." }), 8), 2);
  assert.equal(reach(draft({ script: "Hi.", who: { kind: "animal", text: " " } }), 8), 1);
  assert.equal(reach(draft({ script: "Hi.", who: { kind: "animal", text: "a rabbit" } }), 8), 2);
});

test("the first saved person is the default, also when the chosen one was deleted", () => {
  assert.equal(savedPerson(DEFAULTS.who, people)?.name, "Maya");
  assert.equal(savedPerson({ kind: "saved", id: "3", name: "Newest" }, people)?.name, "Newest");
  assert.equal(savedPerson({ kind: "saved", id: "gone", name: "Old" }, people)?.name, "Maya");
  assert.equal(savedPerson({ kind: "dog" }, people), null);
  assert.equal(whoName(DEFAULTS.who, []), "Anyone");
});

test("the same person has the same key, whether chosen or the default", () => {
  assert.equal(whoKey(DEFAULTS.who, people), whoKey({ kind: "saved", id: "1", name: "Maya" }, people));
  assert.notEqual(whoKey(DEFAULTS.who, people), whoKey({ kind: "saved", id: "3", name: "Newest" }, people));
  assert.equal(whoKey(DEFAULTS.who, []), whoKey({ kind: "anyone" }, []));
});

test("the choices read as one line", () => {
  assert.equal(summary(draft(), people), "Red, Maya, 15 seconds, Reels and TikTok, warm female");
});

test("saved choices come back, and what is no longer offered goes to its default", () => {
  const c: Choices = { ...DEFAULTS, color: "blue", length: 30, who: { kind: "animal", text: "a rabbit" }, offer: "20% off" };
  assert.deepEqual(parseChoices(JSON.parse(JSON.stringify(c))), c);
  assert.deepEqual(parseChoices({ color: "teal", length: 7, shape: "4:5", voice: 3, who: { kind: "robot" } }), DEFAULTS);
  // A draft saved before step 2 existed.
  assert.deepEqual(parseDraft('{"start":"scene","scene":"deck"}').choices, DEFAULTS);
});

test("every colour a scenario starts with has its product photo", () => {
  for (const c of [...SCENES.map(s => s.color), "grey"]) assert.ok(existsSync(`public${rebounderPicture(c)}`), c);
});

test("a script gets the length it needs, and each kind what it needs", () => {
  const talk = Array.from({ length: 8 }, (_, i) => `${i % 2 ? "Sam" : "Mia"}: one two three four five six`).join("\n");
  assert.equal(spokenWords(`A kitchen.\n${talk}`), 48);
  assert.equal(typeScript(DEFAULTS, talk).length, 20); assert.equal(typeScript({ ...DEFAULTS, length: 30 }, "Hi.").length, 30);
  assert.deepEqual([chooseKind(DEFAULTS, "talk").people, chooseKind({ ...DEFAULTS, length: 6 }, "story").length, chooseKind(DEFAULTS, "seasonal").season], [2, 15, "Christmas"]);
  const logo = chooseKind(DEFAULTS, "logo"); assert.deepEqual([logo.voice, logo.who.kind, logo.length], ["none", "none", 10]);
  assert.deepEqual(chooseKind(logo, "product"), DEFAULTS); assert.deepEqual(parseChoices(chooseKind(DEFAULTS, "talk")), chooseKind(DEFAULTS, "talk"));
});
