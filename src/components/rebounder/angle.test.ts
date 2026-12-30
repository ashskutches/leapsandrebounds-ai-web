import assert from "node:assert/strict";
import test from "node:test";
import { ANGLES, FRONT, HIGHEST, LOWEST, angleName, isFront, viewOf } from "./angle.ts";

test("any angle becomes one that can be shown", () => {
  assert.deepEqual(viewOf(undefined), FRONT);
  assert.deepEqual(viewOf({ turn: 270.4, tilt: 200, lock: false }), { turn: -90, tilt: HIGHEST, lock: false });
  assert.deepEqual(viewOf({ turn: -540, tilt: -20 }), { turn: 180, tilt: LOWEST, lock: true });
  assert.deepEqual(viewOf({ turn: Number.NaN, tilt: 28 }), FRONT);
});
test("angles have names, and only the photograph's own is the front", () => {
  assert.equal(angleName(FRONT), "Front"); assert.ok(isFront({ turn: 0, tilt: 28 })); assert.ok(!isFront({ turn: 1, tilt: 28 }));
  assert.equal(angleName({ turn: -90, tilt: 20 }), "Left side"); assert.equal(angleName({ turn: 178, tilt: 70 }), "High, back"); assert.equal(angleName({ turn: 40, tilt: 6 }), "Low, front right");
  assert.equal(new Set(ANGLES.map(a => a.label)).size, ANGLES.length);
});
