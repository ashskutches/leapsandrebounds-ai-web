import { test } from "node:test";
import assert from "node:assert/strict";
import { CHARCOAL, WHITE, clearerLayout, contrast, readable, type Pixels } from "./contrast.ts";
import type { Layer, Layout } from "./lib.ts";

const paint = (at: (x: number, y: number) => number): Pixels => {
  const width = 60, height = 60, data: number[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const v = at(x, y); data.push(v, v, v, 255); }
  return { width, height, data };
};
const line = (o: Partial<Layer> = {}) => ({ id: "a", kind: "text", x: 0.1, y: 0.05, w: 0.8, text: "Bounce", size: 0.078, color: WHITE, shadow: true, ...o }) as Layer;
const checks = paint((x, y) => ((x + y) % 2 ? 255 : 0));

test("the known ratios", () => {
  assert.equal(Math.round(contrast(WHITE, "#000000")), 21);
  assert.ok(Math.abs(contrast(WHITE, CHARCOAL) - 13.6) < 0.1);
});
test("white stays on a dark photo, and turns charcoal on a pale one", () => {
  assert.deepEqual(readable([line()], paint(() => 40), false), { layers: [line()], busy: false });
  assert.equal(readable([line()], paint(() => 240), false).layers[0]!.color, CHARCOAL);
});
test("a colour the person chose is kept, with a shade behind it", () => {
  const [l] = readable([line()], paint(() => 240), true).layers;
  assert.equal(l!.color, WHITE);
  assert.ok(l!.shade! > 0 && l!.shade! <= 0.7);
});
test("small words need more than large ones", () => {
  const grey = paint(() => 130); // white on this is between 3 and 4.5 to 1
  assert.equal(readable([line()], grey, true).layers[0]!.shade, undefined);
  assert.ok(readable([line({ size: 0.03 })], grey, true).layers[0]!.shade);
});
test("a busy photo is said to be busy, a button is left alone", () => {
  const button = line({ id: "b", fill: "#e88d1f", color: CHARCOAL });
  const r = readable([line(), button], checks, false);
  assert.equal(r.busy, true);
  assert.equal(r.layers[1], button);
});
test("a clearer position is found when there is one", () => {
  const half = paint((x, y) => (y < 30 ? ((x + y) % 2 ? 255 : 0) : 30));
  const layouts = [{ id: "image_only", textBox: null }, { id: "text_top", textBox: { x: 0.1, y: 0.05, w: 0.8 } }, { id: "text_bottom", textBox: { x: 0.1, y: 0.7, w: 0.8 } }] as unknown as Layout[];
  const place = (l: Layout) => [line({ y: l.textBox!.y })];
  assert.equal(clearerLayout(layouts, "text_top", place, half, false)?.id, "text_bottom");
  assert.equal(clearerLayout(layouts, "text_top", place, checks, false), null);
});
