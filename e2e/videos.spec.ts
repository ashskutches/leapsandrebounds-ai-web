import { expect, test, type Page } from "@playwright/test";
import { accessibilityProblems, sidewaysScroll, signIn } from "./helpers";

/** A picture of nothing much, big enough to be read. */
const PICTURE = "public/brand/logo.png";
const NOTE = "A bright kitchen with soft window light, calm and tidy.";

const next = (page: Page) => page.getByRole("button", { name: "Next: Choices" });
const way = (page: Page, name: string) => page.getByRole("region", { name });
/** The API's answers, so these tests need no server behind the web app and spend nothing. */
async function fakeApi(page: Page, features: { batches: boolean; research: boolean }) {
  await page.route("**/api/bot/admin/studio/options", r => r.fulfill({ json: { features, layouts: [] } }));
  await page.route("**/api/bot/admin/studio/summary", r => r.fulfill({ json: { recent: [{ id: "a", image_url: "/brand/scenarios/deck.webp" }] } }));
  await page.route("**/api/bot/admin/studio/inspiration", r => r.fulfill({ json: { note: NOTE } }));
}

test("the stepper, the cards and the panel move together, and the address keeps the place", async ({ page }) => {
  await signIn(page);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Video Studio" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Video Studio" })).toBeVisible();
  await expect(page.locator(".vs-card")).toHaveCount(8);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Choose a scenario");

  // Nothing else opens until there is a scenario, not even from a link.
  await expect(next(page)).toBeDisabled();
  await expect(page.locator(".vs-card").nth(3)).toBeDisabled();
  await page.goto("/videos?step=prompt");
  await expect(page).toHaveURL(/step=scenario/);
  await page.getByRole("button", { name: /Outdoors/ }).click();
  await expect(page.getByRole("button", { name: /Outdoors/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".vs-note")).toHaveText("Chosen: Outdoors");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Choose a scenario");

  await page.getByRole("button", { name: "Next: Choices" }).click();
  await expect(page).toHaveURL(/step=choices/);
  await expect(page.getByRole("heading", { level: 2 })).toBeFocused();

  await page.locator(".vs-card").nth(3).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("See six preview images");
  await expect(page.locator(".vs-stepper [aria-current=step]")).toContainText("Previews");
  await page.reload();
  await expect(page.locator(".vs-cards .is-current")).toContainText("Previews");
  await page.goBack();
  await expect(page.locator(".vs-cards .is-current")).toContainText("Choices");
});

test("your own words choose themselves, and changing your mind loses nothing", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await page.goto("/videos");
  await page.getByRole("button", { name: /Living room/ }).click();
  const box = page.getByLabel("Describe your own scenario", { exact: true });
  await box.fill("a mum takes ten minutes for herself");
  await expect(way(page, "Describe your own")).toContainText("Chosen");
  await expect(page.getByRole("button", { name: /Living room/ })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /Work break/ }).click();
  await expect(box).toHaveValue("a mum takes ten minutes for herself");
  await way(page, "Describe your own").getByRole("button", { name: "Use this instead" }).click();
  await page.reload();
  await expect(page.locator(".vs-note")).toHaveText("Chosen: Your own idea");
  await box.fill("");
  await expect(next(page)).toBeDisabled();
  await expect(way(page, "Competitor analysis")).toContainText("Not turned on for this server yet.");
});

test("a picture is read into words that can be changed", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await page.goto("/videos");
  const mine = way(page, "Start from a picture"), dialog = page.getByRole("dialog", { name: "Start from a picture" });
  await mine.getByRole("button", { name: "Choose a picture" }).click();
  await dialog.locator("input[type=file]").setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(dialog.getByRole("alert")).toContainText("could not be opened as a picture");
  expect(await accessibilityProblems(page, ".modal-box")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/scenario-picture.png` });
  await dialog.locator("input[type=file]").setInputFiles(PICTURE);
  await expect(dialog).toHaveCount(0);
  await expect(mine.getByRole("textbox")).toHaveValue(NOTE);
  await expect(page.locator(".vs-note")).toHaveText("Chosen: Your picture");
  await mine.getByRole("button", { name: "Change picture" }).click();
  await dialog.getByRole("button", { name: "Use picture 1" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(next(page)).toBeEnabled();
});

test("competitor research gives one idea", async ({ page }) => {
  test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  test.setTimeout(120_000);
  await page.route("https://www.instagram.com/**", r => r.fulfill({ contentType: "text/html", body: "A post" }));
  await signIn(page, "researcher");
  await page.goto("/videos");
  const mine = way(page, "Competitor analysis"), report = page.getByRole("dialog", { name: "Competitor research" }), status = page.getByRole("dialog", { name: "Competitor analysis" });
  await mine.getByRole("button", { name: "See what works" }).click();
  await expect(report.or(status)).toBeVisible();
  if (await status.isVisible()) {
    await status.getByRole("button", { name: "Start research" }).click();
    await status.getByRole("button", { name: "View research" }).click({ timeout: 90_000 });
  }
  await expect(report.getByRole("button", { name: "Use this idea" })).toBeDisabled();
  await report.getByRole("button", { name: "Write directions" }).click();
  await expect(report.locator(".rx-card")).toHaveCount(3, { timeout: 20_000 });
  await expect(report.locator(".rx-changes")).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/scenario-research.png` });
  await report.getByRole("button", { name: "Use this idea" }).click();
  await expect(report).toHaveCount(0);
  await expect(mine).toContainText("Chosen");
  await expect(next(page)).toBeEnabled();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/scenario-chosen.png`, fullPage: true });
});

for (const [width, height] of [[1440, 900], [1200, 800], [768, 1024], [390, 844]] as const) {
  test(`fits and is accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signIn(page);
    await fakeApi(page, { batches: false, research: true });
    await page.route("**/api/bot/admin/studio/research/latest", r => r.fulfill({ json: { active: null, run: null, failed: null, usual: { seconds: 300 }, ready: true, missing: [], brands: [] } }));
    await page.goto("/videos");
    await page.getByRole("button", { name: /Living room/ }).click();
    for (const step of ["scenario", "previews"]) {
      await page.goto(`/videos?step=${step}`);
      const open = page.locator(".vs-cards .is-current");
      await expect(open).toBeInViewport();
      await page.waitForTimeout(600); // the cards finish growing
      const widths = await page.locator(".vs-cards > li").evaluateAll(els => els.map(e => e.getBoundingClientRect().width));
      expect(Math.max(...widths)).toBeGreaterThan(2 * Math.min(...widths));
      expect(await sidewaysScroll(page)).toEqual([]);
      // On a laptop or wider all eight cards show at once, and no name is cut.
      if (width >= 1200) {
        expect(await page.locator(".vs-cards").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
        expect(await page.locator(".vs-card-text strong").evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent))).toEqual([]);
      }
      expect(await page.locator(".vs-stepper").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      expect(await accessibilityProblems(page, ".vs")).toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${step}-${width}.png` });
      if (process.env.SHOTS && step === "scenario") {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(200);
        await page.screenshot({ path: `${process.env.SHOTS}/${step}-${width}-end.png` });
      }
    }
  });
}
