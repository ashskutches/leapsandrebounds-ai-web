import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULTS, type Choices } from "./choices.ts";
import { addWish, detailOf, dropTyped, inPlaces, placeLines, readDetail, scriptOf, settle, summaryOld, textNow, tooLong, typeDetail, typeScriptLines, waiting } from "./detail.ts";
import { EMPTY, colorOf, parseDraft, type VideoDraft } from "./draft.ts";
import { addVersion, promptInput, promptMissing, undoVersion, versionOf, type Beat, type Version } from "./prompt.ts";

const base = (choices: Partial<Choices> = {}): VideoDraft => ({ ...EMPTY, start: "scene", scene: "deck", choices: { ...DEFAULTS, ...choices } });
const beats: Beat[] = [3, 3, 2, 3, 2, 2].map((seconds, i) => ({ name: `P${i + 1}`, shows: i === 5 ? "The rebounder on a plain background." : `${i % 2 ? "" : "The whole scene: "}she does thing ${i + 1}.`, caption: i === 3 ? "" : i === 5 ? "Find your bounce" : `Caption ${i + 1}`, says: i === 2 ? "" : `Line ${i + 1}`, camera: "still", seconds }));
const start = (choices: Partial<Choices> = {}): VideoDraft => {
  const d = base(choices);
  return addVersion(d, { id: "v", by: "claude", input: promptInput(d, colorOf(d), [])!, prompt: "In short.", scriptFor: "In short.", look: "A gray tee.", beats, checks: [{ id: "voice", ok: true, note: "" }], reviewed: true, answers: null } satisfies Version);
};
const now = (d: VideoDraft) => versionOf(d)!;

test("the six parts read as a hook, a middle and an outro", () => {
  assert.equal(detailOf(now(start())), `HOOK, 0 to 3 seconds
She does thing 1.
Same throughout: A gray tee.
On screen: Caption 1
Spoken: Line 1


MIDDLE, 3 to 13 seconds
She does thing 2.
On screen: Caption 2
Spoken: Line 2

She does thing 3.
On screen: Caption 3

She does thing 4.
Spoken: Line 4

She does thing 5.
On screen: Caption 5
Spoken: Line 5


OUTRO, 13 to 15 seconds
The end card: the rebounder on a plain background, with the logo and the web address.
On screen: Find your bounce
Spoken: Line 6`);
});

test("text that was not changed gives back exactly the same parts, and is no change", () => {
  const d = start(), v = now(d);
  assert.deepEqual(readDetail(detailOf(v), v), { beats, look: "A gray tee." });
  assert.equal(typeDetail(d, detailOf(v)).versions, d.versions);
  // Also for parts that a person once emptied, and for windows line ends.
  const odd = { ...v, look: undefined, beats: beats.map((b, i) => (i === 1 ? { ...b, shows: "", caption: "", says: "" } : b)) };
  assert.deepEqual(readDetail(detailOf(odd).replace(/\n/g, "\r\n"), odd)!.beats, odd.beats);
});

test("a changed line goes into its own part, word for word, and Undo brings Claude's back", () => {
  let d = start();
  d = typeDetail(d, textNow(d).replace("On screen: Caption 2", "On screen: New words ").replace("She does thing 3.", "She laughs.").replace("Line 6", "See you").replace("A gray tee.", "A red cap."));
  const v = now(d);
  assert.deepEqual([v.beats[1]!.caption, v.beats[2]!.shows, v.beats[5]!.says, v.look, v.by], ["New words", "The whole scene: She laughs.", "See you", "A red cap.", "person"]);
  for (const i of [0, 3, 4]) assert.deepEqual(v.beats[i], beats[i]);
  assert.deepEqual([v.checks[0]!.ok, summaryOld(v), promptMissing(d), waiting(d)], [null, true, null, false]);
  // What is being typed stays as it is until the box is left.
  assert.match(textNow(d), /New words \n/);
  assert.match(textNow(settle(d)), /New words\n/);
  assert.equal(settle(d).typed, null);
  assert.deepEqual(now(undoVersion(d)).beats, beats);
  // A line that was missing can be added, and one that is there can go.
  d = typeDetail(start(), textNow(start()).replace("She does thing 4.\n", "She does thing 4.\nOn screen: Hello\n").replace("\nSpoken: Line 5", ""));
  assert.deepEqual([now(d).beats[3]!.caption, now(d).beats[4]!.says], ["Hello", ""]);
});

test("the end card's design comes back, whatever is typed over it", () => {
  const d = typeDetail(start(), textNow(start()).replace("Find your bounce", "Buy now").replace("The end card:", "A dog on"));
  assert.deepEqual(now(d).beats[5], beats[5]);
  assert.match(textNow(settle(d)), /The end card: .*\nOn screen: Find your bounce/);
});

test("anything else waits to be worked in, and changes no part before that", () => {
  const d = start(), text = textNow(d);
  for (const [what, typed] of Object.entries({
    "a wish": textNow(addWish(d, "Keep it calm")), "free words": "My own words.", "nothing": "", "a paragraph more": text.replace("She does thing 3.", "One more.\n\nShe does thing 3."), "one less": text.replace(/She does thing 3\.[^]*?\n\n/, ""),
    "no heading": text.replace("MIDDLE, 3 to 13 seconds", ""), "headings mixed up": text.replace("HOOK", "OUTRO"), "a line twice": text.replace("Spoken: Line 2", "Spoken: Line 2\nSpoken: Again"), "too long": text.replace("She does thing 2.", "x".repeat(420)), "words before it": `Hello\n${text}`,
  })) {
    const t = typeDetail(d, typed);
    assert.ok(waiting(t), what); assert.deepEqual(now(t).beats, beats, what); assert.equal(textNow(settle(t)), typed, what); assert.ok(promptMissing(t), what);
    assert.equal(t.versions, d.versions, what); assert.equal(undoVersion(t).typed, null, what); assert.equal(undoVersion(t).versionAt, 0, what);
    assert.equal(promptMissing(dropTyped(t)), null, what); assert.equal(textNow(dropTyped(t)), text, what);
  }
  assert.match(textNow(addWish(d, "Keep it calm")), /\n\nAlso: Keep it calm\.$/);
});

test("a video without a voice takes no spoken line", () => {
  const d = start({ voice: "none" });
  assert.ok(waiting(typeDetail(d, textNow(d).replace("She does thing 3.", "She does thing 3.\nSpoken: Hi"))));
});

test("a change that waits survives a refresh, and one from before this text is kept", () => {
  const d = addWish(start(), "More energy");
  assert.deepEqual(parseDraft(JSON.stringify(d)), d);
  const { typed: _typed, ...old } = start(), before = { ...old, versions: [{ ...now(start()), prompt: "Edited by hand.", by: "person" }] };
  assert.equal(_typed, null);
  assert.equal(textNow(parseDraft(JSON.stringify(before))), "Edited by hand.");
  assert.equal(parseDraft(JSON.stringify(old)).typed, null);
});

test("what is too long, and what the checks found, is named the way the text shows it", () => {
  const d = typeDetail(start(), textNow(start()).replace("Line 1", "one two three four five six seven eight").replace("Caption 5", "a b c d e f g h i"));
  assert.deepEqual(tooLong(now(d)), ["The hook: 8 spoken words, and 7 fit.", "Middle paragraph 4: 9 words on screen, and 7 can be read."]);
  assert.equal(inPlaces("Part 2 makes a claim. Cut the line in part 1."), "Middle paragraph 1 makes a claim. Cut the line in the hook.");
});

test("the spoken words alone go back to their own parts", () => {
  const before = ["one", "two", "", "four", "five", "six"], put = (...lines: string[]) => placeLines(lines.join("\n"), before);
  assert.deepEqual(put("one", "two", "four", "five", "six"), before);
  assert.deepEqual(put("one", "two", "FOUR", "five", "six"), ["one", "two", "", "FOUR", "five", "six"]);
  assert.deepEqual(put("one", "two", "", "five", "six"), ["one", "two", "", "", "five", "six"]);
  assert.deepEqual(put("one", "two", "new", "four", "five", "six"), ["one", "two", "new", "four", "five", "six"]);
  assert.deepEqual(put("one", "new", "two", "four", "five", "six"), ["one new", "two", "", "four", "five", "six"]);
  assert.deepEqual(put("a", "b", "one", "two", "four", "five", "six"), ["a b one", "two", "", "four", "five", "six"]);
  assert.deepEqual(put("a", "b", "c", "d", "e", "f", "g"), ["a", "b", "c", "d", "e", "f g"]);
  assert.deepEqual(put(), ["", "", "", "", "", ""]);
  assert.deepEqual(placeLines("a\nb", ["", "", "", "", "", ""]), ["a", "b", "", "", "", ""]);
});

test("the script and the prompt are the same words", () => {
  const d = start(), says = now(d).beats.map(b => b.says), t = typeScriptLines(d, scriptOf(now(d).beats).replace("Line 2", "New  words "), says);
  assert.equal(now(t).beats[1]!.says, "New words");
  assert.match(textNow(t), /She does thing 2\.\nOn screen: Caption 2\nSpoken: New words\n/);
  assert.deepEqual([now(t).by, now(t).checks[0]!.ok, now(undoVersion(t)).beats], ["person", null, beats]);
  assert.equal(typeScriptLines(d, `${scriptOf(now(d).beats)}\n`, says), d);
  assert.match(scriptOf(now(typeDetail(d, textNow(d).replace("Line 1", "Hello"))).beats), /^Hello\nLine 2\n/);
  // Nothing is lost while a change in the prompt still waits.
  const w = addWish(d, "Keep it calm"); assert.equal(typeScriptLines(w, "Other", says), w);
});
