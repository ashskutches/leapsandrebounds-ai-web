"use client";
/** A small picture of one moment of a file. */
import { useEffect, useRef } from "react";
import { pictureAt } from "./files";
import type { Media } from "./project";

export default function SmallFrame({ media, second, width = 72, height = 96 }: { media: Media; second: number; width?: number; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), { url, kind } = media;
  useEffect(() => {
    if (kind !== "video") return;
    let gone = false;
    void pictureAt(url, second).then(pic => {
      const ctx = ref.current?.getContext("2d");
      if (gone || !pic || !ctx) return;
      const by = Math.max(width / pic.width, height / pic.height);
      ctx.drawImage(pic, (width - pic.width * by) / 2, (height - pic.height * by) / 2, pic.width * by, pic.height * by);
    });
    return () => { gone = true; };
  }, [url, kind, second, width, height]);
  // eslint-disable-next-line @next/next/no-img-element -- the file as it is, from any address
  return kind === "image" ? <img src={url} alt="" /> : <canvas ref={ref} width={width} height={height} />;
}
