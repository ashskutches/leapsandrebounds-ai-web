import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

/** The local sign-in password, read from the developer's own env file. Never printed. */
function localPassword(): string {
  if (process.env.DASHBOARD_PASSWORD) return process.env.DASHBOARD_PASSWORD;
  try {
    const env = fs.readFileSync(path.join(__dirname, "..", ".env.local"), "utf8");
    return (/^DASHBOARD_PASSWORD="?([^"\n]*)"?/m.exec(env) ?? [])[1] ?? "";
  } catch { return ""; }
}

// A 1x1 PNG, so no test depends on a stored image.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const IMG = "https://fixture.test/made.png";
const IMG2 = "https://fixture.test/changed.png";

const score = (n: number, suggestions: object[]) => ({
  score: { score: n, band: n >= 85 ? "strong" : "good", reach: "above", summary: "A clear, warm image with a headline that fits it.", model: "fixture",
    factors: [{ id: "hook", score: n, note: "Clear." }], suggestions },
  factors: [{ id: "hook", label: "Stops the scroll", help: "Whether the first glance earns a second." }],
});
const SUGGESTIONS = [
  { id: "s1", field: "headline", problem: "Generic.", change: "Name the moment: before the school run.", gain: 4 },
  { id: "s2", field: "description", problem: "Loose ending.", change: "End on one concrete picture.", gain: 3 },
];
const COPY = { headline: "Bounce before breakfast", subline: "Ten minutes at home", cta: "Shop rebounders", title: "A ten minute bounce", description: "Ten minutes on the rebounder before the day starts.", keywords: ["rebounder"], hashtags: ["#rebounder"] };

/** Answer every paid or model-backed call with a fixture, and count them. */
async function mockPaid(page: Page) {
  const calls: Record<string, number> = {};
  const hit = (k: string) => { calls[k] = (calls[k] ?? 0) + 1; };
  let scored = 0;
  await page.route("https://fixture.test/**", r => r.fulfill({ contentType: "image/png", body: PIXEL }));
  await page.route("**/api/bot/admin/generate/image", r => { hit("generate"); return r.fulfill({ json: { url: IMG, variants: [{ url: IMG, accuracy: { score: 91, verdict: "pass", issues: [] } }] } }); });
  await page.route("**/api/bot/admin/studio/post-copy", r => { hit("copy"); return r.fulfill({ json: { copy: COPY, source: "ai" } }); });
  await page.route("**/api/bot/admin/studio/score", r => { hit("score"); scored += 1; return r.fulfill({ json: scored === 1 ? score(78, SUGGESTIONS) : score(88, []) }); });
  await page.route("**/api/bot/admin/studio/improve-all", r => { hit("improve-all"); return r.fulfill({ json: { copy: { ...COPY, headline: "Bounce before the school run" }, changed: ["headline", "description"], scene_addition: "" } }); });
  await page.route("**/api/bot/admin/studio/edit-image", r => { hit("edit"); return r.fulfill({ json: { url: IMG2 } }); });
  await page.route("**/api/bot/admin/studio/text-ideas", r => { hit("ideas"); return r.fulfill({ json: { ideas: { headline: ["Ten minutes, your way", "Bounce before breakfast"], subline: ["Low impact cardio at home"], cta: ["Shop rebounders"] } } }); });
  return calls;
}

/** Elements wider than their scroll container: the cause of a sideways scrollbar. */
async function sidewaysScroll(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) out.push(`page ${doc.scrollWidth} > ${doc.clientWidth}`);
    for (const el of document.querySelectorAll<HTMLElement>("main, .ws-scroll, .ws-side, .ws-stage, .side, .modal-box")) {
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.className.split(" ")[0] || el.tagName} ${el.scrollWidth} > ${el.clientWidth}`);
    }
    return out;
  });
}

test.beforeEach(async ({ page }) => {
  const password = localPassword();
  test.skip(!password, "No local DASHBOARD_PASSWORD to sign in with");
  await page.goto("/login");
  const res = await page.request.post("/api/auth/login", { data: { password } });
  expect(res.ok()).toBeTruthy();
  await page.evaluate(() => localStorage.removeItem("lr-creator-current-v1"));
});

test("dashboard loads, has no sign-out button in the sidebar and no sideways scroll", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".side-nav").getByRole("button", { name: /sign out/i })).toHaveCount(0);
  await page.locator(".side-user-btn").click();
  await expect(page.locator(".side-menu")).toContainText("Sign out");
  expect(await sidewaysScroll(page)).toEqual([]);
});

test("studio: one screen, every section opens, nothing scrolls sideways", async ({ page }) => {
  await mockPaid(page);
  await page.goto("/studio");
  await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
  await expect(page.locator(".ws-formats button")).toHaveCount(7);
  expect(await sidewaysScroll(page)).toEqual([]);
  for (const name of ["Look", "Words on the image", "Goal and audience", "Prompt"]) {
    await page.locator(".ws-acc > summary", { hasText: name }).click();
    await page.waitForTimeout(250);
    expect(await sidewaysScroll(page), `after opening ${name}`).toEqual([]);
  }
  // Suggested words appear and one click fills the field.
  await expect(page.locator(".chip.is-idea").first()).toBeVisible();
  await page.locator(".chip.is-idea", { hasText: "Ten minutes, your way" }).click();
  await expect(page.locator("#ws-headline")).toHaveValue("Ten minutes, your way");
  for (const width of [1180, 900, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(200);
    expect(await sidewaysScroll(page), `at ${width}px`).toEqual([]);
  }
});

test("studio: generate, score, apply all, change the picture", async ({ page }) => {
  const calls = await mockPaid(page);
  await page.goto("/studio");
  await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
  await page.locator(".ws-go .btn-primary").click();
  await expect(page.locator(".ws-shot")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".sc-ring strong")).toHaveText("78");
  // The words are placed on the image for you.
  await expect(page.locator(".ws-shot")).toContainText("Bounce before breakfast");

  await page.getByRole("button", { name: "Apply all" }).click();
  await expect(page.locator(".sc-ring strong")).toHaveText("88");
  await expect(page.locator(".ws-shot")).toContainText("Bounce before the school run");
  expect(calls["improve-all"]).toBe(1);
  expect(calls["generate"]).toBe(1); // a words-only apply does not pay for a new image

  await page.locator("#ws-change").fill("make it a sunny morning");
  await page.locator(".ws-change-row .btn").click();
  await expect(page.locator(".ws-shot img").first()).toHaveAttribute("src", IMG2, { timeout: 15_000 });
  expect(calls["edit"]).toBe(1);

  await page.getByRole("button", { name: /Edit text and layout/ }).click();
  await expect(page.locator(".cv-stage")).toBeVisible();
  await page.getByRole("button", { name: /Done editing/ }).click();

  await page.getByRole("tab", { name: "Post copy" }).click();
  await expect(page.locator(".ic-copy .input").first()).toHaveValue("A ten minute bounce");

  await page.getByRole("button", { name: /Review and finish/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Nothing is published from here");
  expect(await sidewaysScroll(page)).toEqual([]);
});

test("studio: a story shows whole, at its true tall shape", async ({ page }) => {
  await mockPaid(page);
  await page.goto("/studio");
  await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
  await page.locator(".ws-formats button", { hasText: "Story or Reel" }).click();
  await page.locator(".ws-go .btn-primary").click();
  await expect(page.locator(".ws-shot")).toBeVisible({ timeout: 30_000 });
  const box = (await page.locator(".ws-shot .cv-stage").boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(1024 / 1792, 1);
  expect(box.height).toBeLessThanOrEqual(900 * 0.7);
  await page.getByRole("button", { name: /Edit text and layout/ }).click();
  const edit = (await page.locator(".cv-stage").first().boundingBox())!;
  expect(edit.width / edit.height).toBeCloseTo(1024 / 1792, 1);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/story-edit.png` });
});

test("screens for review", async ({ page }) => {
  test.skip(!process.env.E2E_SHOTS, "Only when E2E_SHOTS names a folder");
  await mockPaid(page);
  await page.goto("/studio");
  await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
  await page.locator(".ws-acc > summary", { hasText: "Words on the image" }).click();
  await expect(page.locator(".chip.is-idea").first()).toBeVisible();
  await page.screenshot({ path: `${process.env.E2E_SHOTS}/studio-words.png` });
  await page.locator(".ws-go .btn-primary").click();
  await expect(page.locator(".sc-ring")).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${process.env.E2E_SHOTS}/studio-result.png`, fullPage: true });
});
