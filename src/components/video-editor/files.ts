/** Reading files in the browser: how long they are, their pictures and the shape of their sound. */
import { newId, type Media, type MediaKind } from "./project";

export const kindOf = (type: string): MediaKind | null => (type.startsWith("video/") ? "video" : type.startsWith("image/") ? "image" : type.startsWith("audio/") ? "audio" : null);

export function secondsOf(url: string, kind: "video" | "audio"): Promise<number> {
  return new Promise((resolve, reject) => {
    const el = document.createElement(kind), end = (f: () => void) => { clearTimeout(timer); f(); el.removeAttribute("src"); el.load(); };
    const timer = setTimeout(() => end(() => reject(new Error("This file took too long to open."))), 20_000);
    el.preload = "metadata"; el.muted = true;
    el.onloadedmetadata = () => { const s = el.duration; end(() => (Number.isFinite(s) && s > 0 ? resolve(s) : reject(new Error("The length of this file could not be read.")))); };
    el.onerror = () => end(() => reject(new Error("This browser cannot open this file.")));
    el.src = url;
  });
}
/** Keeps a chosen file in this tab only. For a page with nowhere to upload to: it is gone after a reload. */
export async function localMedia(file: File): Promise<Media> {
  const kind = kindOf(file.type);
  if (!kind) throw new Error(`${file.name} is not a video, an image or a sound.`);
  const url = URL.createObjectURL(file);
  try { return { id: newId(), kind, name: file.name, url, ...(kind === "image" ? {} : { seconds: await secondsOf(url, kind) }) }; } catch (e) { URL.revokeObjectURL(url); throw e; }
}

// ── The width of words ───────────────────────────────────────────────────────

let pen: CanvasRenderingContext2D | null = null;
/** How wide a text is with letters one high, in the font the words are shown in. */
export function measureWords(bold: boolean): (s: string) => number {
  pen ??= document.createElement("canvas").getContext("2d")!;
  const font = `${bold ? 800 : 700} 100px ${getComputedStyle(document.body).fontFamily}`;
  return s => { pen!.font = font; return pen!.measureText(bold ? s.toUpperCase() : s).width / 100; };
}

// ── Pictures of a clip ───────────────────────────────────────────────────────

const HEIGHT = 96, KEPT = 300;
const pictures = new Map<string, Promise<HTMLCanvasElement | null>>();
let reader: HTMLVideoElement | null = null, line: Promise<unknown> = Promise.resolve();
const once = (el: HTMLVideoElement, event: string, start: () => void) => new Promise<void>((resolve, reject) => {
  const end = (f: () => void) => { clearTimeout(timer); el.removeEventListener(event, ok); el.removeEventListener("error", bad); f(); };
  const ok = () => end(resolve), bad = () => end(() => reject(new Error("unreadable"))), timer = setTimeout(bad, 8000);
  el.addEventListener(event, ok); el.addEventListener("error", bad); start();
});
/** One frame, small. They are read one at a time, so a long timeline does not open twenty films at once. */
export function pictureAt(url: string, second: number): Promise<HTMLCanvasElement | null> {
  const key = `${second}|${url}`, had = pictures.get(key);
  if (had) return had;
  const made = line.then(async () => {
    try {
      const el = reader ??= Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto" });
      if (el.dataset.url !== url) { await once(el, "loadeddata", () => { el.src = url; }); el.dataset.url = url; }
      const to = Math.min(second, Math.max(0, el.duration - 0.05));
      if (Math.abs(el.currentTime - to) > 0.01) await once(el, "seeked", () => { el.currentTime = to; });
      const c = document.createElement("canvas");
      c.height = HEIGHT; c.width = Math.max(1, Math.round(HEIGHT * el.videoWidth / el.videoHeight));
      c.getContext("2d")!.drawImage(el, 0, 0, c.width, c.height);
      return c;
    } catch { if (reader) delete reader.dataset.url; pictures.delete(key); return null; }
  });
  line = made;
  pictures.set(key, made);
  if (pictures.size > KEPT) pictures.delete(pictures.keys().next().value!);
  return made;
}

// ── The shape of a sound ─────────────────────────────────────────────────────

export const PEAKS_A_SECOND = 40;
const shapes = new Map<string, Promise<Float32Array | null>>();
/** The loudest point of each fortieth of a second, or null when the file may be played but not read. */
export function shapeOf(url: string): Promise<Float32Array | null> {
  const had = shapes.get(url);
  if (had) return had;
  const made = (async () => {
    try {
      const r = await fetch(url);
      if (!r.ok) return null;
      const sound = await new OfflineAudioContext(1, 1, 22_050).decodeAudioData(await r.arrayBuffer()), data = sound.getChannelData(0), step = sound.sampleRate / PEAKS_A_SECOND;
      const out = new Float32Array(Math.ceil(data.length / step));
      for (let i = 0; i < data.length; i++) { const n = Math.floor(i / step), v = Math.abs(data[i]!); if (v > out[n]!) out[n] = v; }
      return out;
    } catch { return null; }
  })();
  shapes.set(url, made);
  return made;
}
