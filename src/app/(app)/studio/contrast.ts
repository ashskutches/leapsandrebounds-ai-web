/**
 * Words that can be read on the photo behind them. Measures the picture under
 * each line, then picks white or charcoal, or lays a soft shade behind the words
 * when neither is enough. Plain arithmetic on a small copy of the picture.
 */
import type { Layer, Layout } from "./lib";

export interface Pixels { data: Uint8ClampedArray | number[]; width: number; height: number }
type RGB = [number, number, number];

export const WHITE = "#ffffff", CHARCOAL = "#2e2e2f";
/** The WCAG levels: 4.5 to 1, or 3 to 1 for large type. */
const LARGE = 0.045, NEED = 4.5, NEED_LARGE = 3;
const MAX_SHADE = 0.7, BUSY = 0.18;

const rgb = (hex: string): RGB => { const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const channel = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = ([r, g, b]: RGB) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const contrast = (a: string, b: string) => ratio(luminance(rgb(a)), luminance(rgb(b)));
/** The shade that helps a text colour: dark behind light words, light behind dark ones. */
export const shadeFor = (color: string) => (luminance(rgb(color)) > 0.35 ? CHARCOAL : WHITE);
export const shadeCss = (color: string, amount: number) => `rgba(${rgb(shadeFor(color)).join(", ")}, ${amount})`;

function under(px: Pixels, x: number, y: number, w: number, h: number): RGB[] {
  const x0 = Math.max(0, Math.floor(x * px.width)), x1 = Math.min(px.width, Math.ceil((x + w) * px.width));
  const y0 = Math.max(0, Math.floor(y * px.height)), y1 = Math.min(px.height, Math.ceil((y + h) * px.height));
  const out: RGB[] = [];
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j * px.width + i) * 4; out.push([px.data[k]!, px.data[k + 1]!, px.data[k + 2]!]); }
  return out;
}
/** The contrast nine tenths of the area reaches, so a few bright specks do not decide it. */
function reached(area: RGB[], color: string, shade = 0): number {
  if (!area.length) return 21;
  const text = luminance(rgb(color)), s = rgb(shadeFor(color));
  const all = area.map(p => ratio(text, luminance(shade ? p.map((v, i) => v * (1 - shade) + s[i]! * shade) as RGB : p))).sort((a, b) => a - b);
  return all[Math.floor(all.length * 0.1)]!;
}
function spread(area: RGB[]): number {
  if (!area.length) return 0;
  const l = area.map(p => (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) / 255), m = l.reduce((a, b) => a + b, 0) / l.length;
  return Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / l.length);
}
/** About how tall a piece of text is, as a fraction of the picture. */
const tall = (l: Layer, aspect: number) => (l.size ?? 0.05) * 1.2 * Math.max(1, Math.ceil(((l.text ?? "").length * (l.size ?? 0.05) * 0.55) / (l.w * aspect)));

export interface Readable { layers: Layer[]; /** The photo behind the words is busy enough that another position would be better. */ busy: boolean }

/** `keepColor` when the person chose the colour themselves: then only a shade is added. */
export function readable(layers: Layer[], px: Pixels, keepColor: boolean): Readable {
  const aspect = px.width / px.height;
  const words = layers.filter(l => l.kind === "text" && !l.fill && l.text).map(l => ({ l, area: under(px, l.x, l.y, l.w, tall(l, aspect)), need: (l.size ?? 0.05) >= LARGE ? NEED_LARGE : NEED }));
  if (!words.length) return { layers, busy: false };
  const own = words[0]!.l.color ?? WHITE;
  const short = (color: string, shade = 0) => Math.min(...words.map(x => reached(x.area, color, shade) / x.need));
  const colors = keepColor ? [own] : [...new Set([own, WHITE, CHARCOAL])];
  let color = colors.find(c => short(c) >= 1), shade = 0;
  if (!color) {
    color = colors.reduce((a, b) => (short(b) > short(a) ? b : a));
    // The least that is enough. When even the most is not, the most is still the best to be had.
    while (shade < MAX_SHADE && short(color, shade) < 1) shade = Math.round((shade + 0.1) * 10) / 10;
  }
  const busy = shade > 0 && words.some(x => spread(x.area) > BUSY);
  return { busy, layers: layers.map(l => (words.some(x => x.l === l) ? { ...l, color, ...(shade ? { shade } : {}), ...(shade || shadeFor(color) === WHITE ? { shadow: false } : {}) } : l)) };
}

/** The position whose words could be read with no shade, for when the chosen one is busy. */
export function clearerLayout(layouts: Layout[], current: string, place: (layout: Layout) => Layer[], px: Pixels, keepColor: boolean): Layout | null {
  return layouts.find(l => { if (l.id === current || !l.textBox) return false; const r = readable(place(l), px, keepColor); return r.layers.length > 0 && !r.layers.some(x => x.shade); }) ?? null;
}
