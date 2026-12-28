import { expect, test } from "@playwright/test";
import { accessibilityProblems, sidewaysScroll, signIn } from "./helpers";

test("the stepper, the cards and the panel move together, and the address keeps the place", async ({ page }) => {
  await signIn(page);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Video Studio" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Video Studio" })).toBeVisible();
  await expect(page.locator(".vs-card")).toHaveCount(8);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Choose a scenario");

  await page.getByRole("button", { name: "Next: Choices" }).click();
  await expect(page).toHaveURL(/step=choices/);
  await expect(page.getByRole("heading", { level: 2 })).toBeFocused();

  await page.locator(".vs-card").nth(3).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("See six preview images");
  await expect(page.locator(".vs-stepper [aria-current=step]")).toContainText("Six previews");
  await page.reload();
  await expect(page.locator(".vs-cards .is-current")).toContainText("Six previews");
  await page.goBack();
  await expect(page.locator(".vs-cards .is-current")).toContainText("Choices");
});

for (const [width, height] of [[1440, 900], [1200, 800], [768, 1024], [390, 844]] as const) {
  test(`fits and is accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signIn(page);
    await page.goto("/videos?step=previews");
    await expect(page.locator(".vs-cards .is-current")).toBeInViewport();
    await page.waitForTimeout(600); // the cards finish growing
    const widths = await page.locator(".vs-cards > li").evaluateAll(els => els.map(e => e.getBoundingClientRect().width));
    expect(widths[3]!).toBeGreaterThan(2 * widths[0]!);
    expect(await sidewaysScroll(page)).toEqual([]);
    // On a laptop or wider all eight cards show at once, and no name is cut.
    if (width >= 1200) {
      expect(await page.locator(".vs-cards").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      expect(await page.locator(".vs-card-text strong").evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent))).toEqual([]);
    }
    expect(await page.locator(".vs-stepper").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
    expect(await accessibilityProblems(page, ".vs")).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/videos-${width}.png` });
  });
}
