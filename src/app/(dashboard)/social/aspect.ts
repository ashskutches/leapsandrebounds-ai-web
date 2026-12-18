/**
 * Image shapes for Social Studio. Pure and dependency free, so it runs under
 * `node --test` (aspect.test.ts) the same way lint.ts does.
 *
 * 4:5 is Instagram's feed portrait. No image engine draws it, so leapsandrebounds-ai-api
 * makes a square picture composed for the crop and cuts it to 4:5; any finished
 * image can also be cropped to 4:5, 1:1 or 9:16 after the fact.
 */

export type Aspect = "4:5" | "1:1" | "9:16" | "16:9";
/** Shapes "Make images" can ask for, in the order the picker shows them. */
export const ASPECTS: Aspect[] = ["4:5", "1:1", "9:16", "16:9"];

export type CropAspect = "4:5" | "1:1" | "9:16";
export const CROP_ASPECTS: CropAspect[] = ["4:5", "1:1", "9:16"];

export type CropFocus = "top" | "center" | "bottom";
export const CROP_FOCUSES: { id: CropFocus; label: string }[] = [
    { id: "top", label: "Top" },
    { id: "center", label: "Center" },
    { id: "bottom", label: "Bottom" },
];

export const isAspect = (a: unknown): a is Aspect => typeof a === "string" && (ASPECTS as string[]).includes(a);

/** Long label, for an idea's details. */
export function aspectLabel(a: string | null | undefined): string {
    if (a === "4:5") return "Portrait (4:5), for the Instagram feed";
    if (a === "1:1") return "Square (1:1)";
    if (a === "9:16") return "Tall (9:16), for stories and TikTok";
    if (a === "16:9") return "Wide (16:9)";
    return a ?? "";
}

/** Short label, for a picker chip. */
export function aspectChipLabel(a: Aspect): string {
    if (a === "4:5") return "4:5 Instagram feed";
    if (a === "1:1") return "Square";
    if (a === "9:16") return "Tall";
    return "Wide";
}

/** Formats that are not a feed image: stories, reels, TikTok, video thumbnails. */
export function isNonFeedFormat(format: string | null | undefined): boolean {
    return /\b(story|stories|reels?|tiktok|thumbnail)\b/i.test(format ?? "");
}

/**
 * The shape "Make images" starts on for an idea: 4:5 when it is headed for the
 * Instagram feed, otherwise the shape research chose, otherwise square.
 */
export function defaultMakeAspect(idea: { platforms?: string[] | null; format?: string | null; aspect?: string | null }): Aspect {
    const instagram = (idea.platforms ?? []).some((p) => p.toLowerCase() === "instagram");
    if (instagram && !isNonFeedFormat(idea.format)) return "4:5";
    return isAspect(idea.aspect) ? idea.aspect : "1:1";
}

/** CSS aspect-ratio for a shape name, e.g. "4 / 5". Unknown shapes render square. */
export function cssRatio(aspect: string | null | undefined): string {
    const m = /^(\d+):(\d+)$/.exec(aspect ?? "");
    return m ? `${m[1]} / ${m[2]}` : "1 / 1";
}

/**
 * The named shape a pixel size is, within 2.5%, or null when it is none of them.
 * 1003x1254 is 4:5; 1024x1280 is 4:5; 1024x1024 is 1:1. The tolerance is that
 * wide because the engines' own "9:16" is 1024x1792, which is 1.6% off true 9:16.
 */
export function aspectFromSize(width: number, height: number): Aspect | null {
    if (!(width > 0 && height > 0)) return null;
    const r = width / height;
    for (const a of ASPECTS) {
        const [w, h] = a.split(":").map(Number) as [number, number];
        if (Math.abs(r / (w / h) - 1) <= 0.025) return a;
    }
    return null;
}

/** "4:5", or a rounded "1.33:1" when the size is not a named shape. */
export function describeSize(width: number, height: number): string {
    const named = aspectFromSize(width, height);
    if (named) return named;
    const r = width / height;
    return r >= 1 ? `${r.toFixed(2)}:1` : `1:${(1 / r).toFixed(2)}`;
}

/**
 * True when an Instagram post's image is a shape the feed handles poorly.
 * Instagram feed works best at 4:5 or 1:1. Unknown sizes say nothing.
 */
export function instagramShapeHint(platforms: string[], size: { width: number; height: number } | null): boolean {
    if (!size || !platforms.some((p) => p.toLowerCase() === "instagram")) return false;
    const a = aspectFromSize(size.width, size.height);
    return a !== "4:5" && a !== "1:1";
}
