import { expect, test, type Page } from "@playwright/test";
import { accessibilityProblems, signIn } from "./helpers";

/** Everything is answered here, so nothing is spent. `finish` ends what is being made. */
async function open(page: Page) {
  let done = false;
  await page.route("**/api/bot/**", r => r.fulfill({ status: 404, json: { error: "Not here" } }));
  await page.route("**/api/bot/admin/studio/options", r => r.fulfill({ json: { features: { batches: false }, layouts: [], questions: [], themes: [], goals: [] } }));
  await page.route("**/api/bot/admin/studio/avatars", r => r.fulfill({ json: { avatars: [], suggestions: [] } }));
  await page.route(/\/videos\/scenario(\/[^/]+)?$/, r => {
    const id = r.request().method() === "POST" ? r.request().postDataJSON().id : r.request().url().split("/").at(-1);
    return r.fulfill({ json: { id, status: done ? "done" : "running", shots: [{ n: 1, url: done ? "/brand/scenarios/deck.webp" : null, score: null, ok: null, note: "" }] } });
  });
  await signIn(page);
  await page.goto("/videos");
  return { finish: () => { done = true; } };
}
async function makeScenario(page: Page) {
  await page.getByRole("button", { name: /^Create your own/ }).click();
  const dialog = page.getByRole("dialog", { name: "Create your own background" });
  await dialog.getByLabel("Describe the place").fill("a bright office");
  await dialog.getByRole("button", { name: "Generate" }).click();
  await expect(page.getByText("Making it", { exact: true })).toBeVisible();
}
const refresh = (page: Page) => page.getByRole("dialog", { name: "Refresh this page?" });
const leave = (page: Page) => page.getByRole("dialog", { name: "Leave this page?" });
/** Whether the browser would ask before the page goes. */
const browserAsks = (page: Page) => page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));

test("a scenario image being made asks before a refresh or leaving, and stops asking when it is done", async ({ page }) => {
  const { finish } = await open(page);
  expect(await browserAsks(page)).toBe(false);
  await makeScenario(page);
  expect(await browserAsks(page)).toBe(true);

  await page.keyboard.press("F5");
  await expect(refresh(page)).toContainText("Your images are still being generated. Refreshing now may interrupt or affect them.");
  await page.waitForTimeout(300);
  expect(await accessibilityProblems(page, ".modal-box")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/refresh.png` });
  await refresh(page).getByRole("button", { name: "Stay on page" }).click();
  await expect(refresh(page)).toHaveCount(0);
  await expect(page.getByText("Making it", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Image Studio" }).click();
  await expect(leave(page)).toBeVisible();
  await expect(page).toHaveURL(/\/videos/);
  await leave(page).getByRole("button", { name: "Stay on page" }).click();

  finish();
  await expect(page.getByText("Making it", { exact: true })).toHaveCount(0, { timeout: 15_000 });
  expect(await browserAsks(page)).toBe(false);
  await page.getByRole("link", { name: "Image Studio" }).click();
  await expect(page).toHaveURL(/\/studio/);
});

test("confirming refreshes once, or goes where the link went", async ({ page }) => {
  await open(page);
  await makeScenario(page);
  let native = 0;
  page.on("dialog", d => { native++; void d.accept(); });
  const loaded = page.waitForEvent("load");
  await page.keyboard.press("Control+r");
  await refresh(page).getByRole("button", { name: "Refresh anyway" }).click();
  await loaded;
  expect(native).toBe(0);
  await expect(page.getByText("Making it", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Image Studio" }).click();
  await leave(page).getByRole("button", { name: "Leave anyway" }).click();
  await expect(page).toHaveURL(/\/studio/);
});

test("an avatar being made asks, also after its dialog is closed", async ({ page }) => {
  await open(page);
  let answer = () => {};
  await page.route("**/api/bot/admin/studio/avatars/generate", async r => {
    await new Promise<void>(done => { answer = done; });
    await r.fulfill({ status: 201, json: { avatar: { id: "9", name: "Nora", description: "x", image_url: "/brand/scenarios/cosy.webp" } } });
  });
  await page.locator("#scn-script").fill("She steps on and breathes out.");
  await page.getByRole("button", { name: /^Outdoors/ }).click();
  await page.getByRole("button", { name: "Next: Choices" }).click();
  await page.getByRole("button", { name: "New person" }).click();
  const dialog = page.getByRole("dialog", { name: "New person" });
  await dialog.getByLabel("What do they look like?").fill("a woman with grey hair");
  await dialog.getByRole("button", { name: "Create person" }).click();
  await expect(dialog.getByText("Making the person")).toBeVisible();
  await page.keyboard.press("F5");
  await expect(refresh(page)).toContainText("Your avatar is still being generated.");
  await page.keyboard.press("Escape");
  await expect(refresh(page)).toHaveCount(0);
  await dialog.locator("footer").getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await browserAsks(page)).toBe(true);
  answer();
  await expect.poll(() => browserAsks(page)).toBe(false);
});

test("a prompt being written asks, and stops asking when it is there", async ({ page }) => {
  await open(page);
  let answer = () => {};
  await page.route("**/api/bot/admin/studio/videos/prompt", async r => {
    await new Promise<void>(done => { answer = done; });
    await r.fulfill({ status: 500, json: { error: "The writer is busy." } });
  });
  await page.locator("#scn-script").fill("She steps on and breathes out.");
  await page.getByRole("button", { name: /^Outdoors/ }).click();
  await page.goto("/videos?step=prompt");
  expect(await browserAsks(page)).toBe(false);
  await page.getByRole("button", { name: "Write my prompt" }).click();
  await expect.poll(() => browserAsks(page)).toBe(true);
  await page.keyboard.press("F5");
  await expect(refresh(page)).toContainText("Your prompt is still being generated. Refreshing now may interrupt or affect it.");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/prompt-refresh.png` });
  await refresh(page).getByRole("button", { name: "Stay on page" }).click();
  answer();
  await expect(page.getByText("The writer is busy.")).toBeVisible();
  expect(await browserAsks(page)).toBe(false);
});
