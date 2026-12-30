/**
 * Step 3's text: the six parts of the script as one thing to read and change, in a hook,
 * a middle and an outro. The parts stay what the pictures are made from. Text that still
 * has this form is put back into them as it is typed, word for word. Anything else needs
 * Claude to work it in. No network and no React.
 */
import { LOOK_MAX, captionMax, countWords, edit, spokenFits, spokenOnly, times, versionOf, type Beat, type Version } from "./prompt.ts";
import type { VideoDraft } from "./draft.ts";

export const DETAIL_MAX = 6000;
const LIMIT = { shows: 400, caption: 160, says: 300 };
const END_CARD = "The end card: the rebounder on a plain background, with the logo and the web address.";
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
/** Said in every part of a take, and of no use to a reader. It goes back in by itself. */
const WHOLE = /^the whole scene\s*:\s*/i;
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Parts = Pick<Version, "beats" | "look">;
const spoken = (v: Pick<Version, "input">) => v.input.choices.voice !== "none";

/** One moment: what is seen, then the words that go with it. */
function moment(b: Beat, last: boolean, look?: string): string {
  return [last ? END_CARD : upper(flat(b.shows).replace(WHOLE, "")) || "(Say what we see here.)", look?.trim() ? `Same throughout: ${flat(look)}` : "", flat(b.caption) ? `On screen: ${flat(b.caption)}` : "", flat(b.says) ? `Spoken: ${flat(b.says)}` : ""].filter(Boolean).join("\n");
}
/** The parts as text. */
export function detailOf(v: Parts): string {
  const at = times(v.beats), end = v.beats.length - 1, head = (name: string, from: number, to: number) => `${name}, ${at[from]!.from} to ${at[to]!.to} seconds`;
  return [`${head("HOOK", 0, 0)}\n${moment(v.beats[0]!, false, v.look)}`, `${head("MIDDLE", 1, end - 1)}\n${v.beats.slice(1, end).map(b => moment(b, false)).join("\n\n")}`, `${head("OUTRO", end, end)}\n${moment(v.beats[end]!, true)}`].join("\n\n\n");
}

/** The line that begins a part. */
export const HEADING = /^\s*(hook|middle|outro)\s*(?:[,:(].*)?$/i;
const LABEL = /^\s*(on screen|spoken|same throughout)\s*:\s*(.*)$/i;
interface Read { shows: string; caption: string; says: string; look: string }
function readMoment(text: string): Read | null {
  const out: Read = { shows: "", caption: "", says: "", look: "" }, seen = new Set<string>();
  let into: keyof Read = "shows";
  for (const line of text.split("\n")) {
    const label = LABEL.exec(line), name = label?.[1]!.toLowerCase();
    if (name) { if (seen.has(name)) return null; seen.add(name); into = name === "spoken" ? "says" : name === "on screen" ? "caption" : "look"; }
    out[into] = flat(`${out[into]} ${label ? label[2] : line}`);
  }
  return out;
}
/** The text as parts again, or null when it no longer says which words belong where. */
export function readDetail(text: string, v: Pick<Version, "beats" | "look" | "input">): Parts | null {
  const sections: { name: string; lines: string[] }[] = [];
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const heading = HEADING.exec(line);
    if (heading) sections.push({ name: heading[1]!.toLowerCase(), lines: [] });
    else if (sections.length) sections.at(-1)!.lines.push(line);
    else if (line.trim()) return null;
  }
  if (sections.map(s => s.name).join() !== "hook,middle,outro") return null;
  const [hook, middle, outro] = sections.map(s => s.lines.join("\n").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)) as [string[], string[], string[]];
  const end = v.beats.length - 1, texts = [...hook, ...middle, ...outro];
  if (hook.length !== 1 || outro.length !== 1 || middle.length !== end - 1) return null;
  let look = v.look;
  const beats: Beat[] = [];
  for (const [i, b] of v.beats.entries()) {
    const last = i === end;
    if (texts[i] === moment(b, last, i ? undefined : v.look)) { beats.push(b); continue; }
    const r = readMoment(texts[i]!);
    if (!r || !r.shows || (r.look && i) || (r.says && !spoken(v)) || r.shows.length > LIMIT.shows - 20 || r.caption.length > LIMIT.caption || r.says.length > LIMIT.says || r.look.length > LOOK_MAX) return null;
    if (!i) look = r.look;
    // The end card is a fixed design. Only what is said over it is anybody's to change here.
    const same = r.shows === upper(flat(b.shows).replace(WHOLE, ""));
    beats.push(last ? { ...b, says: r.says } : { ...b, shows: same ? b.shows : WHOLE.test(b.shows) ? `The whole scene: ${r.shows}` : r.shows, caption: r.caption, says: r.says });
  }
  return { beats, ...(look === undefined ? {} : { look }) };
}

// ── As it is typed ───────────────────────────────────────────────────────────

/** What stands in the box: the text as typed while it is being changed, otherwise the parts. */
export const textNow = (d: VideoDraft): string => { const v = versionOf(d); return d.typed ?? (v ? detailOf(v) : ""); };
/** The typed text cannot be read as parts, so it has to be worked in first. */
export const waiting = (d: VideoDraft): boolean => { const v = versionOf(d); return !!v && d.typed !== null && !readDetail(d.typed, v); };

export function typeDetail(d: VideoDraft, raw: string): VideoDraft {
  const typed = raw.slice(0, DETAIL_MAX), v = versionOf(d);
  if (!v) return d;
  const parts = readDetail(typed, v);
  if (!parts) return { ...d, typed };
  if (JSON.stringify([parts.beats, parts.look ?? ""]) === JSON.stringify([v.beats, v.look ?? ""])) return { ...d, typed };
  return { ...withParts(d, v, parts), typed };
}
/** Nobody has looked at the new words, and the summary was written before them. */
const withParts = (d: VideoDraft, v: Version, parts: Parts): VideoDraft =>
  edit(d, { ...parts, scriptFor: "", reviewed: false, checks: v.checks.map(c => ({ id: c.id, ok: null, note: "Changed since it was checked." })) });

// ── The spoken words alone ───────────────────────────────────────────────────

/** One line for each part that says something. */
export const scriptOf = (beats: readonly Pick<Beat, "says">[]): string => beats.map(b => flat(b.says)).filter(Boolean).join("\n");
/**
 * The lines, each back at its part. `before` is what every part said when the typing began: lines that are still the
 * same at the start and the end stay where they were, and the ones between take the parts between, first those that
 * spoke and then silent ones. What finds no part of its own is said together with the line before it.
 */
export function placeLines(text: string, before: readonly string[]): string[] {
  const lines = text.split("\n").map(flat).filter(Boolean), spoke = before.flatMap((s, i) => (flat(s) ? [i] : [])), old = spoke.map(i => flat(before[i]!));
  let head = 0, tail = 0;
  while (head < lines.length && head < old.length && lines[head] === old[head]) head++;
  while (tail < lines.length - head && tail < old.length - head && lines.at(-1 - tail) === old.at(-1 - tail)) tail++;
  const out = before.map(() => ""), from = head ? spoke[head - 1]! + 1 : 0, to = tail ? spoke.at(-tail)! : before.length;
  for (let i = 0; i < head; i++) out[spoke[i]!] = old[i]!;
  for (let i = 1; i <= tail; i++) out[spoke.at(-i)!] = old.at(-i)!;
  const middle = lines.slice(head, lines.length - tail), free = before.map((_, i) => i).filter(i => i >= from && i < to);
  const places = [...free.filter(i => spoke.includes(i)), ...free.filter(i => !spoke.includes(i))].slice(0, middle.length).sort((a, b) => a - b);
  middle.forEach((line, i) => {
    const at = places[Math.min(i, places.length - 1)] ?? (head ? spoke[head - 1]! : to);
    out[at] = !places.length && !head ? flat(`${middle.slice(0, i + 1).join(" ")} ${old[0]}`) : flat(`${out[at]} ${line}`);
  });
  return out.map(s => s.slice(0, LIMIT.says));
}
export function typeScriptLines(d: VideoDraft, text: string, before: readonly string[]): VideoDraft {
  const v = versionOf(d);
  if (!v || waiting(d)) return d;
  const says = placeLines(text, before);
  if (v.beats.every((b, i) => flat(b.says) === says[i])) return d;
  return { ...withParts(d, v, { beats: v.beats.map((b, i) => (flat(b.says) === says[i] ? b : { ...b, says: says[i]! })), ...(v.look === undefined ? {} : { look: v.look }) }), typed: null };
}
/** The person has left the box: what is in the parts is shown in its own form again. */
export const settle = (d: VideoDraft): VideoDraft => (d.typed === null || waiting(d) ? d : { ...d, typed: null });
export const dropTyped = (d: VideoDraft): VideoDraft => ({ ...d, typed: null });
export const wish = (what: string) => `Also: ${what}.`;
export const addWish = (d: VideoDraft, what: string): VideoDraft => typeDetail(d, `${textNow(d).trimEnd()}\n\n${wish(what)}`);
/** The summary was written for other words than the ones there now. */
export const summaryOld = (v: Version): boolean => v.scriptFor.trim() !== v.prompt.trim();

/** The name of a part, as the text shows it. */
export const placeName = (n: number): string => (n === 1 ? "The hook" : n === 6 ? "The outro" : `Middle paragraph ${n - 1}`);
/** The checks speak of parts by number, which nobody sees any more. */
export const inPlaces = (note: string): string => note.replace(/\b(p)art ([1-6])\b/gi, (_, p: string, n: string) => (p === "P" ? placeName(+n) : placeName(+n).toLowerCase()));
/** Where there are more words than there is time for. */
export const tooLong = (v: Version): string[] => v.beats.flatMap((b, i) => {
  const says = countWords(spokenOnly(v.input.choices, b.says)), shown = countWords(b.caption), at = placeName(i + 1), out: string[] = [];
  if (spoken(v) && says > spokenFits(b.seconds)) out.push(`${at}: ${says} spoken words, and ${spokenFits(b.seconds)} fit.`);
  if (i < v.beats.length - 1 && shown > captionMax(b.seconds)) out.push(`${at}: ${shown} words on screen, and ${captionMax(b.seconds)} can be read.`);
  return out;
});
