import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDirection, embedUrl, isEdited, kindLabel, postKinds, removeResearch, suggestions, toggleBorrow, togglePick, undoResearch, type Direction, type Pick, whyEmpty, withoutCodes } from "./research.ts";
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

test("a carousel is an image or a video post by what its slides are, both when mixed, and neither when that is not known", () => {
  const carousel = (slides?: { photos: number; videos: number } | null) => ({ media_type: "carousel", slides });
  assert.deepEqual(postKinds({ media_type: "video" }), ["video"]);
  assert.deepEqual(postKinds({ media_type: "photo" }), ["image"]);
  assert.deepEqual(postKinds(carousel({ photos: 7, videos: 0 })), ["image"]);
  assert.deepEqual(postKinds(carousel({ photos: 0, videos: 8 })), ["video"]);
  assert.deepEqual(postKinds(carousel({ photos: 1, videos: 3 })), ["image", "video"]);
  assert.deepEqual(postKinds(carousel(null)), []);
  assert.deepEqual(postKinds(carousel()), []);
  assert.equal(kindLabel(carousel({ photos: 1, videos: 3 })), "Carousel of 1 photo and 3 videos");
  assert.equal(kindLabel(carousel(null)), "Carousel, slides not known");
});

test("an empty brand says why, and offers the step that shows something", () => {
  const video = { media_type: "video" }, photo = { media_type: "photo" }, unread = { media_type: "carousel", slides: null }, clips = { media_type: "carousel", slides: { photos: 0, videos: 8 } };
  const why = (posts: { media_type: string }[], o: object = {}, total = 12) => whyEmpty({ id: "bellicon", name: "bellicon", total, posts }, { kind: "image", by: "", sort: "newest", ...o });
  assert.deepEqual(why([video, clips]), { title: "No image posts from bellicon", text: "All 2 posts found are videos, or carousels of videos.", action: { label: "Show videos", to: "video" } });
  assert.equal(why([video]).text, "The one post found is a video.");
  assert.deepEqual(why([video, unread, unread]), { title: "No image posts from bellicon", text: "1 video post and 2 carousels found. What the carousels hold could not be read.", action: { label: "Show all posts", to: "all" } });
  assert.equal(why([unread]).text, "1 carousel found. What the carousel holds could not be read.");
  assert.deepEqual(why([photo, photo], { kind: "video" }).action, { label: "Show images", to: "image" });
  assert.equal(why([], { by: "creator" }).action?.to, "everyone");
  assert.equal(why([], { sort: "pinned" }).action?.to, "newest");
  assert.equal(why([], {}, 0).action, null);
});
