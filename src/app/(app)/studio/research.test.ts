import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDirection, embedUrl, isEdited, removeResearch, suggestions, toggleBorrow, togglePick, undoResearch, type Direction, type Pick, withoutCodes } from "./research.ts";
import type { CreatorState } from "./lib.ts";

const s = (o: Partial<CreatorState> = {}) => ({ mode: "post", headline: "", subline: "", cta: "", layout: "text_top", touched: [], fromResearch: [], ...o }) as unknown as CreatorState;
const words = { headline: "Two minutes. Then back.", subline: "A reset between calls", cta: "Find your bounce", layout: "text_left", message: "a pause", caption_style: "short" };
const direction: Direction = { id: "d1", kind: "fresh", idea: "Reset", why: "", text: "A bright office. Calm.", parts: [{ covers: "setting", text: "A bright office." }, { covers: "mood", text: "Calm." }], words, format_note: null, based_on: [] };
const input = { runId: "r", direction, text: direction.text, words, picked: [] as Pick[], startLayout: "text_top" };

test("apply fills only what the person left alone, and remove takes it all back", () => {
  const start = { s: s({ headline: "My own words" }), research: null };
  const on = applyDirection(start, input);
  assert.equal(on.s.headline, "My own words");
  assert.equal(on.s.cta, "Find your bounce");
  assert.equal(on.s.layout, "text_left");
  assert.deepEqual(on.s.fromResearch, ["subline", "cta", "layout"]);
  assert.deepEqual(suggestions(on.s, on.research), [{ field: "headline", value: words.headline }]);
  const off = removeResearch(on, "text_top");
  assert.deepEqual(off, start);
});

test("a chosen text position is kept, and offered instead", () => {
  const on = applyDirection({ s: s({ layout: "text_bottom", touched: ["layout"] }), research: null }, input);
  assert.equal(on.s.layout, "text_bottom");
  assert.ok(suggestions(on.s, on.research).some(x => x.field === "layout"));
});

test("applying another direction replaces the first one's words", () => {
  const first = applyDirection({ s: s(), research: null }, input);
  const second = applyDirection(first, { ...input, words: { ...words, headline: "Outside, at last", subline: "", layout: "" } });
  assert.equal(second.s.headline, "Outside, at last");
  assert.equal(second.s.subline, "");
  assert.equal(second.s.layout, "text_top");
});

test("a picture-only batch takes no words", () => {
  const on = applyDirection({ s: s({ mode: "image" }), research: null }, input);
  assert.equal(on.s.headline, "");
  assert.equal(on.research!.words.headline, "");
  assert.deepEqual(suggestions(on.s, on.research), []);
});

test("edited text is noticed, spacing is not", () => {
  const { research } = applyDirection({ s: s(), research: null }, input);
  assert.equal(isEdited(research), false);
  assert.equal(isEdited({ ...research!, text: "A bright office.  Calm." }), false);
  assert.equal(isEdited({ ...research!, text: "A dark office. Calm." }), true);
});

test("five picks at most, and each borrows something", () => {
  let p: Pick[] = [];
  for (const id of ["a", "b", "c", "d", "e", "f"]) p = togglePick(p, id);
  assert.deepEqual(p.map(x => x.creative_id), ["a", "b", "c", "d", "e"]);
  p = togglePick(p, "a");
  assert.equal(p.length, 4);
  for (const what of ["setting", "mood", "message", "layout"]) p = toggleBorrow(p, "b", what);
  assert.deepEqual(p[0]!.borrow, ["layout"]);
});

test("only Instagram posts are embedded", () => {
  assert.equal(embedUrl("https://www.instagram.com/bellicon/reel/Ab-1_/?x=1"), "https://www.instagram.com/reel/Ab-1_/embed/");
  assert.equal(embedUrl("https://www.instagram.com.evil.example/p/x/"), null);
  assert.equal(embedUrl(null), null);
});

test("undo takes back only its own step, never what was typed since", () => {
  const start = { s: s({ idea: "old" } as Partial<CreatorState>), research: null };
  const on = applyDirection(start, input);
  assert.deepEqual(undoResearch(on, start, on), start);
  const typed = { ...on, s: { ...on.s, idea: "new", headline: "Typed after" } as CreatorState };
  const back = undoResearch(typed, start, on);
  assert.equal(back.s.idea, "new");
  assert.equal(back.s.headline, "Typed after");
  assert.equal(back.s.cta, "");
  const off = removeResearch(on, "text_top");
  const again = undoResearch({ ...off, s: { ...off.s, idea: "newer" } as CreatorState }, on, off);
  assert.equal(again.s.idea, "newer");
  assert.equal(again.s.headline, words.headline);
  assert.deepEqual(again.s.fromResearch, on.s.fromResearch);
  assert.equal(again.research, on.research);
});

test("codes in the directions become whose post or ad it is", () => {
  const items = [{ id: "66335850-aaaa", competitor: "bellicon", origin: "instagram" }, { id: "96bb5e4b-bbbb", competitor: "jumpsport", origin: "google_ads" }];
  assert.equal(withoutCodes("Pick 66335850 is playful, while 96bb5e4b is calm. Pick 96bb5e4b helps.", items), "The bellicon post is playful, while the JumpSport ad is calm. The JumpSport ad helps.");
  assert.equal(withoutCodes("Nothing here, 12345678 stays.", items), "Nothing here, 12345678 stays.");
});
