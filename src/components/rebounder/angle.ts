/** Which way the rebounder is seen, and what is done with it. No drawing here, so it can be tested and used anywhere. */
export type RebounderSize = "40" | "48";
/** Whole degrees. `turn` goes round it: 0 has the name on the far side, the right way up. `tilt` is how high it is seen from. */
export interface View { turn: number; tilt: number; /** The same angle in every picture and all through the video. Off, the angle may change. */ lock: boolean }
export const FRONT: View = { turn: 0, tilt: 28, lock: true };
export const LOWEST = 5, HIGHEST = 88;

export const ANGLES = [
  { id: "front", label: "Front", turn: 0, tilt: 28 }, { id: "corner", label: "Three quarter", turn: 35, tilt: 24 }, { id: "side", label: "Side", turn: 90, tilt: 20 },
  { id: "low", label: "Low", turn: 0, tilt: 8 }, { id: "top", label: "From above", turn: 0, tilt: 80 },
] as const;

/** Anything into a view: the turn between -179 and 180, and never from under the floor. */
export function viewOf(v: Partial<View> | null | undefined): View {
  const n = (x: unknown, other: number) => (typeof x === "number" && Number.isFinite(x) ? x : other), turn = ((Math.round(n(v?.turn, 0)) % 360) + 360) % 360;
  return { turn: turn > 180 ? turn - 360 : turn, tilt: Math.min(HIGHEST, Math.max(LOWEST, Math.round(n(v?.tilt, FRONT.tilt)))), lock: v?.lock !== false };
}
export const sameAngle = (a: Pick<View, "turn" | "tilt">, b: Pick<View, "turn" | "tilt">) => a.turn === b.turn && a.tilt === b.tilt;
/** Seen as in the product photograph, which is then used itself. */
export const isFront = (v: Pick<View, "turn" | "tilt">) => sameAngle(v, FRONT);
export function angleName(v: Pick<View, "turn" | "tilt">): string {
  const known = ANGLES.find(a => sameAngle(a, v));
  if (known) return known.label;
  const t = Math.abs(v.turn), side = v.turn < 0 ? "left" : "right", round = t < 10 ? "front" : t < 65 ? `front ${side}` : t < 115 ? `${side} side` : t < 170 ? `back ${side}` : "back";
  return `${v.tilt < 14 ? "Low, " : v.tilt > 60 ? "High, " : ""}${round}`.replace(/^./, c => c.toUpperCase());
}
