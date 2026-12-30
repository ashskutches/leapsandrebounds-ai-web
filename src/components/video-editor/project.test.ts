import { test } from "node:test";
import assert from "node:assert/strict";
import * as P from "./project.ts";
import { begin, change, redo, undo } from "./history.ts";

const film = (id: string, seconds = 4): P.Media => ({ id, kind: "video", name: id, url: `/${id}`, seconds });
const song: P.Media = { id: "song", kind: "audio", name: "song", url: "/song", seconds: 180 };
const three = () => P.newProject("9:16", [film("a"), film("b"), film("c")]);
const sources = (p: P.Project) => P.clipsOf(p).map(c => c.source).join("");
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
/** What must hold after any change. */
function sound(p: P.Project) {
  let at = 0;
  for (const c of P.clipsOf(p)) { near(c.start, at); at = P.endOf(c); assert.ok(c.in >= 0 && c.out > c.in); }
  for (const t of p.tracks) (t.items as P.Item[]).forEach((x, i, all) => { assert.ok(x.start >= 0); assert.ok(P.lengthOf(x) >= P.SHORTEST - 1e-6); if (i) assert.ok(x.start >= P.endOf(all[i - 1]!) - 1e-6, "overlap"); });
}

test("clips follow each other with no gap, whatever is done to them", () => {
  let p = three();
  sound(p); near(P.totalOf(p), 12);
  const [a, b, c] = P.clipsOf(p).map(x => x.id) as [string, string, string];
  p = P.trim(p, b, "start", 1, 4); sound(p); near(P.totalOf(p), 11);
  p = P.update(p, a, { speed: 2 }); sound(p); near(P.totalOf(p), 9);
  p = P.remove(p, a); sound(p); near(P.totalOf(p), 7); assert.equal(sources(p), "bc");
  p = P.shift(p, c, -1); assert.equal(sources(p), "cb"); sound(p);
  assert.equal(P.shift(p, c, -1), p);
});

test("a change leaves the document before it alone", () => {
  const p = three(), was = JSON.stringify(p), id = P.clipsOf(p)[0]!.id;
  P.trim(p, id, "end", -1, 4); P.split(p, id, 2); P.move(p, id, 9); P.addWords(p, {}, 1); P.addSound(p, song, "music", 0); P.remove(p, id);
  assert.equal(JSON.stringify(p), was);
});

test("a cut keeps every frame, at any speed", () => {
  let p = three();
  const id = P.clipsOf(p)[0]!.id;
  p = P.split(P.update(p, id, { speed: 2, fadeIn: 0.5, fadeOut: 0.5 }), id, 0.5, "right");
  const [l, r] = P.clipsOf(p) as [P.Clip, P.Clip];
  near(l.out, 1); near(r.in, 1); near(r.out, 4); assert.equal(r.id, "right"); near(P.totalOf(p), 10); sound(p);
  assert.deepEqual([l.fadeIn, l.fadeOut, r.fadeIn, r.fadeOut], [0.5, 0, 0, 0.5]);
  assert.equal(P.split(p, l.id, 0.1), p);
});

test("an edge stops at the end of the file, at the neighbor and at the shortest length", () => {
  let p = three();
  const id = P.clipsOf(p)[0]!.id;
  assert.equal(P.totalOf(P.trim(p, id, "end", 5, 4)), 12);
  near(P.lengthOf(P.find(P.trim(p, id, "end", -9, 4), id)!.item), P.SHORTEST);
  near((P.find(P.trim(P.trim(p, id, "start", 2, 4), id, "start", -9, 4), id)!.item as P.Clip).in, 0);
  p = P.addWords(P.addWords(p, {}, 0, "one"), {}, 5, "two");
  assert.equal(P.wordsOf(p).length, 2);
  near(P.endOf(P.find(P.trim(p, "one", "end", 9), "one")!.item), 5);
  near(P.find(P.trim(p, "two", "start", -9), "two")!.item.start, 3);
});

test("a clip dragged past the middle of the next one changes places with it", () => {
  const p = three(), id = P.clipsOf(p)[0]!.id;
  assert.equal(sources(P.move(p, id, 1)), "abc");
  assert.equal(sources(P.move(p, id, 2.5)), "bac");
  assert.equal(sources(P.move(p, id, 90)), "bca");
  assert.equal(sources(P.move(p, P.clipsOf(p)[2]!.id, -3)), "cab");
});

test("words never overlap on a track: a second line gets its own, which goes when it is empty", () => {
  let p = P.addWords(P.addWords(three(), {}, 1, "one"), {}, 2, "two");
  assert.equal(p.tracks.filter(t => t.kind === "text").length, 2); sound(p);
  p = P.remove(p, "two");
  assert.equal(p.tracks.filter(t => t.kind === "text").length, 1);
  p = P.addWords(p, {}, 6, "three");
  near(P.find(P.move(p, "three", 2), "three")!.item.start, 4);
  near(P.find(P.addWords(p, {}, 99, "end"), "end")!.item.start, 9);
});

test("music is cut to the video, is quieter under a voice, and fades", () => {
  let p = P.addSound(three(), song, "music", 0, "m");
  near(P.endOf(P.find(p, "m")!.item), 12);
  const m = () => P.find(p, "m")!.item as P.Sound;
  near(P.volumeAt(p, m(), 5), 0.5);
  p = P.addSound(p, { ...song, id: "voice", seconds: 2 }, "voice", 4, "v");
  near(P.volumeAt(p, m(), 5), 0.15); near(P.volumeAt(p, m(), 7), 0.5);
  p = P.update(p, "m", { fadeOut: 2 }); near(P.volumeAt(p, m(), 11), 0.25);
  p = P.duplicate(p, "m", "copy"); near(P.find(p, "copy")!.item.start, 12); sound(p);
});

test("what a cut would cut, and which second of the file plays", () => {
  const p = three(), [a, b] = P.clipsOf(p) as [P.Clip, P.Clip];
  assert.equal(P.toSplit(p, null, 5), b.id);
  assert.equal(P.toSplit(p, a.id, 5), null);
  assert.equal(P.toSplit(p, null, 4), null);
  near(P.inFile({ ...b, in: 1, speed: 2 }, 5), 3);
  near(P.snap([4.05], [4, 8], 0.1), -0.05); assert.equal(P.snap([5], [4], 0.1), 0);
  assert.equal(P.clock(59.96), "1:00.0"); assert.equal(P.clock(7.25), "0:07.3");
});

test("a drag or a run of typing is one step back", () => {
  let h = begin("a");
  h = change(h, "b", "drag1", 0); h = change(h, "c", "drag1", 60_000); h = change(h, "d", "text", 60_001); h = change(h, "e", "text", 60_500); h = change(h, "f", "text", 70_000);
  assert.deepEqual(h.past, ["a", "c", "e"]);
  h = undo(undo(h)); assert.equal(h.now, "c");
  h = redo(h); assert.equal(h.now, "e");
  h = change(h, "x", null, 1); assert.equal(redo(h), h); assert.equal(change(h, "x", null, 2), h);
  assert.equal(undo(begin("a")).now, "a");
});

test("another file takes a clip's place and its time, and no more than it has", () => {
  const p = three(), id = P.clipsOf(p)[1]!.id;
  assert.equal(sources(P.replace(p, id, film("z", 9))), "azc"); near(P.totalOf(P.replace(p, id, film("z", 9))), 12);
  const short = P.replace(p, id, film("z", 1)); near(P.totalOf(short), 9); sound(short);
  assert.equal(P.replace(p, id, film("z", 0.1)).tracks[0]!.items[1], p.tracks[0]!.items[1]);
});

test("the crop is pulled from any side, stays in the frame, and is gone with another shape", () => {
  const near4 = (c: P.Crop, want: number[]) => [c.x, c.y, c.w, c.h].forEach((n, i) => near(n, want[i]!));
  near4(P.pullCrop(P.WHOLE, "e", -0.3, 0.5), [0, 0, 0.7, 1]);
  near4(P.pullCrop(P.WHOLE, "w", 0.3, 0.5), [0.3, 0, 0.7, 1]);
  near4(P.pullCrop(P.WHOLE, "nw", 0.1, 0.2), [0.1, 0.2, 0.9, 0.8]);
  near4(P.pullCrop({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, "se", 9, 9), [0.2, 0.2, 0.8, 0.8]);
  near4(P.pullCrop({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, "n", 0, 9), [0.2, 0.5, 0.5, P.LEAST_CROP]);
  near4(P.pullCrop({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, "", 9, -9), [0.5, 0, 0.5, 0.5]);
  const p = three(), cut = P.setCrop(p, { x: 0, y: 0, w: 1, h: 0.5 });
  assert.equal(P.setCrop(p, P.WHOLE), p);
  assert.equal(P.setFormat(p, "9:16"), p);
  assert.deepEqual(P.frameOf(cut), { w: 9, h: 8 });
  assert.deepEqual(P.frameOf(cut, true), { w: 9, h: 16 });
  assert.equal(P.setFormat(cut, "9:16").crop, undefined);
  assert.equal(P.setCrop(cut, P.WHOLE).crop, undefined);
});

test("a crop and a slow move are nothing until they are asked for, and end where they should", () => {
  const c = P.clipsOf(three())[0]!;
  assert.equal(P.pictureStyle(c, 1), null);
  assert.deepEqual(P.pictureStyle({ ...c, zoom: 2, x: 1 }, 1), { objectPosition: "100% 50%", transform: "translate(-50%, 0%) scale(2)" });
  assert.equal(P.pictureStyle({ ...c, move: "push_in" }, 4)!.transform, "scale(1.1400000000000001)");
  assert.equal(P.pictureStyle({ ...c, fit: "contain", zoom: 2, move: "push_in" }, 1)!.transform, "none");
});

test("words light up one by one, and all of them well before the end", () => {
  const x = P.wordsOf(P.addWords(three(), { text: "one two  three four" }, 0))[0]!;
  assert.deepEqual([0, 1, 2.4, 3].map(t => P.wordsSaid(x, t)), [1, 2, 4, 4]);
});

test("words follow the voice when their times are known, also after a cut, a trim or a move", () => {
  const p = P.addWords(three(), { text: "one two three", look: "word", times: [0, 1, 2] }, 0, "w"), said = (q: P.Project, id: string, ...at: number[]) => { const x = P.find(q, id)!.item as P.Words; return at.map(t => P.wordsSaid(x, t)); };
  assert.deepEqual(said(p, "w", 0, 0.9, 1, 1.9, 2, 2.9), [1, 1, 2, 2, 3, 3]);
  // The same moments of the video, with the words beginning later or cut in two.
  assert.deepEqual(said(P.trim(p, "w", "start", 0.5), "w", 0.5, 0.9, 1, 2), [1, 1, 2, 3]);
  assert.deepEqual(said(P.split(p, "w", 1.5, "right"), "right", 1.5, 1.9, 2), [2, 2, 3]);
  assert.deepEqual(said(P.move(p, "w", 4), "w", 4, 5, 6), [1, 2, 3]);
  // Evenly again when there are more words than times, or no time is left for the last one.
  const even = (q: P.Project) => said(q, "w", 0, 0.7, 1.3), plain = (q: P.Project) => even(P.update(q, "w", { times: undefined }));
  for (const q of [P.update(p, "w", { text: "one two three four" }), P.trim(p, "w", "end", -1.5)]) assert.deepEqual(even(q), plain(q));
});

test("words are broken into even lines, and a word that is too long is broken as well", () => {
  const lines = (text: string, look: P.Look = "plain", size = 0.1) => P.linesOf({ text, look, size }, { w: 9, h: 16 }, s => s.length * 0.6).map(l => l.join(" "));
  assert.deepEqual(lines("Tea down, feet on the mat"), ["Tea down, feet", "on the mat"]);
  assert.deepEqual(lines("One\n\ntwo"), ["One", "", "two"]);
  assert.deepEqual(lines("a".repeat(20)), ["a".repeat(14), "a".repeat(6)]);
  assert.deepEqual(lines("As typed", "bold"), ["As typed"]);
  assert.ok(lines("Tea down, feet on the mat", "box").length >= 3);
});
