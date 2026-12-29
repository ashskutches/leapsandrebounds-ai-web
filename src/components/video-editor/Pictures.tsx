"use client";
/** What is drawn inside an item on the timeline: frames of a clip, or the shape of a sound. */
import { useEffect, useRef } from "react";
import { PEAKS_A_SECOND, pictureAt, shapeOf } from "./files";
import type { Clip, Media, Sound } from "./project";

/** A canvas wider than this is drawn at a lower detail and stretched. */
const WIDEST = 4000;

export function Filmstrip({ clip, media, width, height }: { clip: Clip; media: Media; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null), w = Math.min(WIDEST, Math.max(1, Math.round(width)));
  const { in: from, out } = clip, { url, kind } = media;
  useEffect(() => {
    if (kind === "image") return;
    let gone = false;
    const ctx = ref.current?.getContext("2d");
    void (async () => {
      for (let x = 0; ctx && x < w;) {
        // To the half second, so trimming and zooming use the same pictures again.
        const pic = await pictureAt(url, Math.max(0, Math.round((from + (out - from) * (x / w)) * 2) / 2));
        if (gone || !pic) return;
        const wide = Math.max(8, height * pic.width / pic.height);
        ctx.drawImage(pic, x, 0, wide, height);
        x += wide;
      }
    })();
    return () => { gone = true; };
  }, [url, kind, from, out, w, height]);
  return kind === "image" ? <span className="ve-pics" style={{ backgroundImage: `url("${url.replaceAll("\"", "%22")}")` }} /> : <canvas ref={ref} className="ve-pics" width={w} height={height} />;
}

export function Waveform({ sound, media, width, height }: { sound: Sound; media: Media; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null), w = Math.min(WIDEST, Math.max(1, Math.round(width)));
  const { in: from, out, volume } = sound, { url } = media;
  useEffect(() => {
    let gone = false;
    void shapeOf(url).then(shape => {
      const c = ref.current, ctx = c?.getContext("2d");
      if (gone || !shape || !c || !ctx) return;
      ctx.clearRect(0, 0, w, height);
      ctx.fillStyle = getComputedStyle(c).color;
      for (let x = 0; x < w; x += 3) {
        const a = Math.floor((from + (out - from) * (x / w)) * PEAKS_A_SECOND), b = Math.max(a + 1, Math.floor((from + (out - from) * ((x + 3) / w)) * PEAKS_A_SECOND));
        let top = 0;
        for (let i = a; i < b; i++) top = Math.max(top, shape[i] ?? 0);
        const tall = Math.max(1, top * volume * (height - 6));
        ctx.fillRect(x, (height - tall) / 2, 2, tall);
      }
    });
    return () => { gone = true; };
  }, [url, from, out, volume, w, height]);
  return <canvas ref={ref} className="ve-wave" width={w} height={height} />;
}
