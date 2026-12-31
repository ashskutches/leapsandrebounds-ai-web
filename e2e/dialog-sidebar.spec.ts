import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/** Every dialog of the Scenario step, what opens it, and whether competitor research is already there. */
const DIALOGS = [
  { name: "Create your own background", opens: /^Create your own/, run: null },
  { name: "Competitor analysis", opens: "See what works", run: null },
  { name: "Competitor research", opens: "See what works", run: { id: "r1", fresh: true, status: "done" } },
  { name: "Start from a picture", opens: "Choose a picture", run: null },
];

/** Everything is answered here, so nothing is spent or saved. */
async function fakeApi(page: Page, run: (typeof DIALOGS)[number]["run"]) {
  await page.route("**/api/bot/**", r => r.fulfill({ status: 404, json: { error: "Not here" } }));
  await page.route("**/api/bot/admin/studio/options", r => r.fulfill({ json: { features: { batches: false, research: true }, layouts: [], questions: [], themes: [], goals: [] } }));
  await page.route("**/api/bot/admin/studio/avatars", r => r.fulfill({ json: { avatars: [], suggestions: [] } }));
  await page.route("**/api/bot/admin/studio/research/latest", r => r.fulfill({ json: { active: null, run, failed: null, usual: { seconds: 120, measured: false }, ready: true, missing: [], brands: [] } }));
}

/** Opening a dialog must not move what is behind it: the logo and the page stay where they were. */
for (const d of DIALOGS) test(`the page and the sidebar stay where they are behind "${d.name}"`, async ({ page }) => {
  await fakeApi(page, d.run);
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 600 });
  const researched = page.waitForResponse("**/research/latest");
  await page.goto("/videos");
  await researched;
  const opener = page.getByRole("button", { name: d.opens }), logo = page.locator(".side-logo img"), panel = page.locator(".main-panel");
  await expect(opener).toBeEnabled();
  for (const by of [0, 60, 300]) {
    await page.evaluate(top => window.scrollTo({ top, behavior: "instant" }), by);
    const at = async () => ({ page: await page.evaluate(() => window.scrollY), logo: (await logo.boundingBox())?.y, panel: (await panel.boundingBox())?.y });
    const before = await at();
    expect(before.page).toBe(by);
    // A click from the script does not scroll to the button first, as a test click might.
    await opener.evaluate(b => (b as HTMLElement).click());
    const dialog = page.getByRole("dialog", { name: d.name });
    await expect(dialog).toBeVisible();
    await page.mouse.move(20, 300); await page.mouse.wheel(0, 200); await page.waitForTimeout(500);
    expect.soft(await at()).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect.soft(await at()).toEqual(before);
  }
});

/** The same as a person does it: down to the end of the page, then a real click on what is there. */
for (const height of [600, 900]) for (const d of DIALOGS.slice(1)) test(`from the end of a ${height}px page, "${d.name}" opens without a jump`, async ({ page }) => {
  await fakeApi(page, d.run);
  await signIn(page);
  await page.setViewportSize({ width: 1440, height });
  const researched = page.waitForResponse("**/research/latest");
  await page.goto("/videos");
  await researched;
  const opener = page.getByRole("button", { name: d.opens });
  await expect(opener).toBeEnabled();
  await page.mouse.move(800, 300);
  await page.mouse.wheel(0, 5000);
  await page.waitForTimeout(700);
  const at = () => page.evaluate(() => ({ page: Math.round(window.scrollY), logo: Math.round(document.querySelector(".side-logo img")!.getBoundingClientRect().top), panel: Math.round(document.querySelector(".main-panel")!.getBoundingClientRect().top) }));
  const before = await at(), spot = (await opener.boundingBox())!;
  expect(before.page).toBeGreaterThan(0);
  expect(before.logo).toBe(24);
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  const dialog = page.getByRole("dialog", { name: d.name });
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(500);
  const opened = await at();
  expect.soft(opened).toEqual(before);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(500);
  expect.soft(await at()).toEqual(before);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect.soft(await at()).toEqual(before);
});
