/**
 * Copy lint for Social Studio, client side.
 *
 * Mirrors leapsandrebounds-ai-api's `src/utils/social/lint.ts` (spec section 3.5) so the
 * caption editor can show the same verdict the server will give on Submit,
 * while the person is still typing. The server is the authority: it re-lints on
 * every save and refuses a submit with blocking issues, so drift here costs a
 * confusing message, not a bad post.
 *
 * Pure and dependency free on purpose. It runs under `node --test` (see
 * lint.test.ts), which strips types but resolves nothing else.
 *
 * Messages are shown to a non-technical social media manager, so they are
 * written as advice, not as rule ids.
 */

export interface LintResult {
    /** Must be fixed before the post can be submitted. */
    blocking: string[];
    /** Worth a second look; does not stop anything. */
    warnings: string[];
}

export interface LintOptions {
    /** Platforms the copy is going to, for the length check. */
    platforms?: string[];
    /** Hashtags kept apart from the caption, for the count check. */
    hashtags?: string[];
}

/** Caption limits per platform, in characters (spec 3.5). */
export const PLATFORM_LIMITS: Record<string, number> = {
    instagram: 2200,
    tiktok: 2200,
    facebook: 63206,
};

export const MAX_HASHTAGS = 8;

/**
 * Health and outcome claims L&R cannot make. Each entry is [pattern, the words
 * shown back to the person]. Word boundaries matter: "heal" must not catch
 * "health", and "cure" must not catch "secure".
 */
const CLAIMS: [RegExp, string][] = [
    [/\bdetox\w*/i, "detox"],
    [/\blymph\w*/i, "lymphatic"],
    [/\bcur(e|es|ed|ing)\b/i, "cure"],
    [/\bheal(s|ed|ing)?\b/i, "heal"],
    [/\binjury prevention\b/i, "injury prevention"],
    [/\bprevent(s|ed|ing)?\b/i, "prevents"],
    [/\bburns? fat\b/i, "burn fat"],
    [/\bfat[ -]burning\b/i, "fat burning"],
    [/\bweight loss\b/i, "weight loss"],
    [/\blos(e|ing) weight\b/i, "lose weight"],
    [/\bguarantee(d|s)?\b/i, "guaranteed"],
    [/\bclinically\b/i, "clinically"],
    [/\bdoctor[ -]recommended\b/i, "doctor recommended"],
    [/\brevers(e|es|ed|ing)\b/i, "reverses"],
    [/\bcellulite\b/i, "cellulite"],
    [/\btoxins?\b/i, "toxins"],
    [/\bimmun(e|ity) boost\w*/i, "immune boost"],
];

const DISCOUNT: [RegExp, string][] = [
    [/%\s*off\b/i, "% off"],
    [/\bdiscount\w*/i, "discount"],
    [/\b(promo |discount )?code\b/i, "code"],
    [/\bsale\b/i, "sale"],
];

/** A word joined to another word by a hyphen, e.g. "low-impact". */
const HYPHENATED = /\b[A-Za-z]+(?:-[A-Za-z]+)+\b/g;

/** Strip URLs before the hyphen checks, so a link is not read as copy. */
const URL_RE = /https?:\/\/\S+/g;

const LABEL: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook" };

export function lintCopy(text: string, opts: LintOptions = {}): LintResult {
    const blocking: string[] = [];
    const warnings: string[] = [];
    const src = text ?? "";
    const prose = src.replace(URL_RE, " ");

    // ── Blocking: dashes read as written by a bot ───────────────────────────
    if (src.includes("—")) blocking.push("Remove the long dash (—). Use a comma or a period instead.");
    if (src.includes("–")) blocking.push("Remove the short dash (–). Use a comma or the word \"to\" instead.");
    if (/\s-\s/.test(prose)) blocking.push("A hyphen with spaces around it reads as a dash. Use a comma or a period instead.");

    // ── Warnings ────────────────────────────────────────────────────────────
    const claims = CLAIMS.filter(([re]) => re.test(prose)).map(([, w]) => w);
    if (claims.length) {
        warnings.push(
            `Health or results wording: ${unique(claims).map((w) => `"${w}"`).join(", ")}. ` +
            "We only say what we can back up, so keep it about enjoyment and everyday movement.",
        );
    }

    const hyphenated = unique(prose.match(HYPHENATED) ?? []);
    if (hyphenated.length) {
        warnings.push(
            `Hyphenated words: ${hyphenated.slice(0, 5).map((w) => `"${w}"`).join(", ")}. ` +
            "Our copy avoids hyphens, so try two words or one.",
        );
    }

    const discounts = DISCOUNT.filter(([re]) => re.test(prose)).map(([, w]) => w);
    if (discounts.length) {
        warnings.push(
            `Offer wording: ${unique(discounts).map((w) => `"${w}"`).join(", ")}. ` +
            "Only mention a deal if there is an active offer on the promo plan.",
        );
    }

    for (const p of opts.platforms ?? []) {
        const limit = PLATFORM_LIMITS[p];
        if (limit && src.length > limit) {
            warnings.push(
                `Too long for ${LABEL[p] ?? p}: ${src.length.toLocaleString("en-US")} of ${limit.toLocaleString("en-US")} characters.`,
            );
        }
    }

    const tags = (opts.hashtags ?? []).filter((t) => t.trim());
    const inline = src.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? [];
    const tagCount = tags.length + inline.length;
    if (tagCount > MAX_HASHTAGS) {
        warnings.push(`${tagCount} hashtags. Keep it to ${MAX_HASHTAGS} or fewer.`);
    }

    return { blocking, warnings };
}

/** The text a platform will actually receive: caption, then the hashtags. */
export function composedText(caption: string, hashtags: string[]): string {
    const tags = hashtags.map((t) => t.trim()).filter(Boolean).map((t) => "#" + t.replace(/^#+/, ""));
    return tags.length ? `${caption}\n\n${tags.join(" ")}` : caption;
}

function unique<T>(xs: T[]): T[] {
    return Array.from(new Set(xs));
}
