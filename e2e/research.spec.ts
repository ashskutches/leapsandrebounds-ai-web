/** Competitor research in a real browser, against the API sandbox (see batches.spec.ts). Instagram itself is played by a small page. */
import { test, expect, type Page } from "@playwright/test";
import { accessibilityProblems, localPassword, sidewaysScroll, signIn } from "./helpers";

const SANDBOX = process.env.E2E_SANDBOX ?? "";
const shots = process.env.E2E_SHOTS;
const section = (page: Page, name: string) => page.locator(".ws-acc > summary", { hasText: name });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Competitor research" });

// One research run is shared by everybody, so these go in order.
test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  test.skip(!SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  test.skip(!localPassword(), "No local DASHBOARD_PASSWORD to sign in with");
  await page.route("https://www.instagram.com/**", r => r.fulfill({ contentType: "text/html", body: `<body style="font:14px sans-serif">A post<script>parent.postMessage(JSON.stringify({type:"MEASURE",details:{height:300}}),"*")</script></body>` }));
  await signIn(page, "researcher");
  await page.goto("/studio/new");
  await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
});

async function openReport(page: Page) {
  await section(page, "Competitor research").click();
  await page.getByRole("button", { name: "View research" }).click();
  // Opening spends nothing: directions are written when asked for, unless the same question was answered before.
  await expect(dialog(page)).toBeVisible();
  const write = dialog(page).getByRole("button", { name: "Write directions" }), cards = dialog(page).locator(".rx-card");
  await expect(write.or(cards.first())).toBeVisible({ timeout: 20_000 });
  if (await write.isVisible()) await write.click();
  await expect(cards).toHaveCount(3, { timeout: 20_000 });
}

test("research runs with its steps shown, and is there for everybody", async ({ page }) => {
  await page.request.post(`${SANDBOX}/sandbox/sql`, { data: "truncate studio_research_runs, studio_research_spend cascade", headers: { "content-type": "text/plain" } });
  await page.reload();
  await section(page, "Competitor research").click();
  await page.getByRole("button", { name: "Start research" }).click();
  await expect(page.locator(".rs-steps .is-now")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(".rs")).toContainText("You can keep working or leave");
  if (shots) await page.locator(".ws-side").screenshot({ path: `${shots}/research-running.png` });
  await expect(page.locator(".rs")).toContainText("Researched just now by researcher", { timeout: 50_000 });
  await expect(page.locator(".rs-gaps")).toContainText("BCAN: Google ads could not be read this time.");
});

test("five posts are picked, the directions follow them, and one is applied and undone", async ({ page }) => {
  await openReport(page);
  const d = dialog(page), boxes = d.locator(".rp-card input");
  await expect(d.locator(".rp-embed iframe").first()).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < 5; i++) await boxes.nth(i).check();
  await expect(d.locator(".rp-head .tag")).toHaveText("5 of 5 picked");
  await expect(boxes.nth(5)).toBeDisabled();
  await expect(d.locator(".rp-full").first()).toHaveText("Remove one to pick another");
  await d.locator(".rx-picks li").first().getByRole("button", { name: /^Remove/ }).click();
  await expect(boxes.nth(5)).toBeEnabled();
  await d.locator(".rx-picks li").first().getByRole("button", { name: "Mood" }).click();
  await d.getByRole("button", { name: "Update directions" }).click();
  await expect(d.locator(".rx-card").first()).toContainText("Picked idea 0", { timeout: 15_000 });
  await d.locator(".rx-card").nth(1).click();
  await expect(d.locator(".rx-changes")).toContainText("Research will decide the place", { timeout: 10_000 });
  await expect(d.locator(".rx-changes")).toContainText("Text: headline at the top to");
  if (shots) await page.screenshot({ path: `${shots}/research-dialog.png` });
  await d.getByLabel("Button", { exact: true }).fill("See the colours");
  await d.getByRole("button", { name: "Apply to batch" }).click();
  await expect(d).toHaveCount(0);
  await expect(page.locator("#ws-research")).toBeFocused();
  await expect(page.locator("#ws-research")).toHaveValue(/bright home office/);
  await expect(page.locator(".bw-research")).toHaveText("Research applied");
  await section(page, "Words on the image").click();
  await expect(page.locator("#ws-cta")).toHaveValue("See the colours");
  await expect(page.locator(".ws-from").first()).toBeVisible();
  // Typed after Apply: Undo must leave it alone.
  await page.getByPlaceholder("e.g. a quick bounce before the school run").fill("typed after applying");
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#ws-research")).toHaveCount(0);
  await expect(page.locator("#ws-cta")).toHaveValue("");
  await expect(page.getByPlaceholder("e.g. a quick bounce before the school run")).toHaveValue("typed after applying");
});

test("a choice of the person's own is kept, the disagreement is shown, and the full prompt holds one place", async ({ page }) => {
  await section(page, "Words on the image").click();
  await page.locator("#ws-headline").fill("My own headline");
  await openReport(page);
  await dialog(page).getByRole("button", { name: "Apply to batch" }).click();
  await expect(page.locator("#ws-headline")).toHaveValue("My own headline");
  await expect(page.getByRole("button", { name: /^Research suggests: Two minutes/ })).toBeVisible();
  await page.getByLabel("Prompt", { exact: true }).fill("A person bounces in a sunny kitchen.");
  const conflict = page.locator(".rs-conflict").first();
  await expect(conflict).toContainText("sunny kitchen", { timeout: 15_000 });
  await expect(conflict).toContainText("bright home office");
  if (shots) await page.locator(".rs-field").screenshot({ path: `${shots}/research-field.png` });
  await page.getByRole("button", { name: "Show the full prompt" }).click();
  await expect(page.locator(".ic-lock pre")).toContainText("sunny kitchen");
  await expect(page.locator(".ic-lock pre")).not.toContainText("home office");
  await expect(page.locator(".bw-save")).toHaveText("Saved", { timeout: 10_000 });
  await page.locator(".ws-go .btn-primary").click();
  await expect(page.locator(".rd-tile img")).toHaveCount(1, { timeout: 50_000 });
  await page.reload();
  await section(page, "Prompt").click({ timeout: 30_000 });
  await expect(page.locator("#ws-research")).toHaveValue(/bright home office/);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator(".bw-research")).toHaveCount(0);
});

test("Keep mine and Use research settle a disagreement about a chosen place", async ({ page }) => {
  await section(page, "Product & scene").click();
  const setting = page.getByRole("button", { name: "Kitchen", exact: true });
  await setting.click();
  await openReport(page);
  await dialog(page).getByRole("button", { name: "Apply to batch" }).click();
  const conflict = page.locator(".rs-conflict", { hasText: "the place" });
  await expect(conflict.getByRole("button", { name: "Keep mine" })).toHaveAttribute("aria-pressed", "true", { timeout: 15_000 });
  await conflict.getByRole("button", { name: "Use research" }).click();
  await expect(conflict.getByRole("button", { name: "Use research" })).toHaveAttribute("aria-pressed", "true", { timeout: 10_000 });
});

test("a blocked embed shows the words instead", async ({ page }) => {
  test.setTimeout(60_000);
  await page.unroute("https://www.instagram.com/**");
  await page.route("https://www.instagram.com/**", r => r.abort());
  await openReport(page);
  const card = dialog(page).locator(".rp-card").first();
  await expect(card.locator(".rp-embed .rp-words")).toBeVisible({ timeout: 20_000 });
  await expect(card.getByRole("link", { name: "Open on Instagram" })).toHaveAttribute("href", /instagram\.com/);
});

test("posts are narrowed to images or videos, with carousels under what their slides are", async ({ page }) => {
  await openReport(page);
  const d = dialog(page), kind = d.getByRole("group", { name: "Type of post" }), cards = d.locator(".rp-card"), brand = (n: string) => d.getByRole("region", { name: n });
  await expect(cards.first()).toBeVisible();
  const all = await cards.count();
  await cards.first().getByRole("checkbox").check(); // a carousel of videos
  await expect(cards.first()).toContainText("Carousel of 8 videos");
  await kind.getByRole("button", { name: "Images" }).click();
  await expect(brand("JumpSport").locator(".rp-card")).toHaveCount(1);
  await expect(brand("JumpSport").locator(".rp-card")).toContainText("Carousel of 7 photos");
  // One bellicon carousel could not be read, so it is not called an image.
  await expect(brand("bellicon").locator(".rp-card")).toHaveCount(0);
  await expect(brand("bellicon").locator(".rp-none")).toContainText("11 video posts and 1 carousel found.");
  await expect(brand("BCAN").locator(".rp-none")).toContainText("All 2 posts found are videos.");
  await expect(kind.getByRole("button", { name: "Images" })).toHaveText("Images1");
  await page.waitForTimeout(300); // the buttons fade from one colour to the other
  expect(await accessibilityProblems(page, ".rd-box")).toEqual([]);
  await expect(d.locator(".rp-head .tag")).toHaveText("1 of 5 picked"); // a pick stays while it is out of view
  if (shots) await page.screenshot({ path: `${shots}/research-images.png` });
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await sidewaysScroll(page)).toEqual([]);
  if (shots) await page.screenshot({ path: `${shots}/research-images-360.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  await brand("BCAN").getByRole("button", { name: "Show videos" }).click();
  await expect(kind.getByRole("button", { name: "Videos" })).toHaveAttribute("aria-pressed", "true");
  await expect(kind).toBeFocused();
  await expect(cards).toHaveCount(all - 2);
  await expect(brand("bellicon")).toContainText("1 carousel is left out");
  await kind.getByRole("button", { name: "All posts" }).click();
  await expect(cards).toHaveCount(all);
});

test("ads and posts are picked into one list of five, and an ad shapes the directions", async ({ page }) => {
  await openReport(page);
  const d = dialog(page), count = d.locator(".rp-head .tag"), ads = d.locator(".rg-tile input"), posts = d.locator(".rp-card input");
  await posts.first().check();
  await d.getByRole("tab", { name: "Ads" }).click();
  await expect(count).toHaveText("1 of 5 picked");
  for (let i = 0; i < 4; i++) await ads.nth(i).check();
  await expect(count).toHaveText("5 of 5 picked");
  await expect(ads.nth(4)).toBeDisabled();
  await expect(d.locator(".rx-picks li")).toHaveCount(5);
  await expect(d.locator(".rx-picks img")).toHaveCount(4);
  await d.getByRole("tab", { name: "Recent posts" }).click();
  await expect(posts.nth(1)).toBeDisabled();
  await posts.first().uncheck();
  await expect(count).toHaveText("4 of 5 picked");
  const asked = page.waitForRequest(r => r.url().endsWith("/directions") && r.method() === "POST");
  await d.getByRole("button", { name: /^(Update|Write) directions/ }).click();
  expect((await asked).postDataJSON().picked).toHaveLength(4);
  await expect(d.locator(".rx-card").first()).toContainText("Picked idea 0", { timeout: 15_000 });
});

test("an ad without a picture is not shown", async ({ page }) => {
  await openReport(page);
  const d = dialog(page), tiles = d.locator(".rg-shot");
  await d.getByRole("tab", { name: "Ads" }).click();
  await expect(tiles.first()).toBeVisible();
  expect(await tiles.count()).toBe(await d.locator(".rg-shot img").count());
  const all = await tiles.count();
  await tiles.first().locator("img").evaluate(i => { (i as HTMLImageElement).src = "data:image/png;base64,AAAA"; });
  await expect(tiles).toHaveCount(all - 1);
  await d.getByRole("tab", { name: "What works" }).click();
  expect(await tiles.count()).toBe(await d.locator(".rg-shot img").count());
});

test("every tab opens, fits every width, and works from the keyboard", async ({ page }) => {
  await openReport(page);
  const d = dialog(page);
  await d.getByRole("tab", { name: "Recent posts" }).focus();
  const wide = () => d.evaluate(el => [...el.querySelectorAll<HTMLElement>(".rx-panel, .rx-use, .modal-body")].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => `${e.className} ${e.scrollWidth} > ${e.clientWidth}`));
  for (const [name, text] of [["What works", "A calm moment at home"], ["Ads", "Google ad"], ["Social media", "followers on Instagram"], ["Compare", "Leaps & Rebounds"], ["Sources", "Instagram profile, read"]] as const) {
    await page.keyboard.press("ArrowRight");
    await expect(d.getByRole("tab", { name })).toBeFocused();
    await expect(d.getByRole("tabpanel")).toContainText(text);
    if (shots) await page.screenshot({ path: `${shots}/research-${name.split(" ")[0]!.toLowerCase()}.png` });
    expect(await wide(), name).toEqual([]);
    expect(await accessibilityProblems(page, ".rd-box"), name).toEqual([]);
  }
  await d.getByRole("tab", { name: "Ads" }).click();
  await d.locator(".rg-shot").first().click();
  await expect(page.getByRole("link", { name: "Open the original" })).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}/research-item.png` });
  await page.keyboard.press("Escape");
  await expect(d).toBeVisible();
  await d.getByRole("tab", { name: "Recent posts" }).click();
  for (const width of [1040, 768, 360]) {
    await page.setViewportSize({ width, height: 780 });
    for (const side of ["Use it", "The research"]) {
      await d.getByRole("button", { name: side }).click();
      await page.waitForTimeout(200);
      expect(await wide(), `${side} at ${width}`).toEqual([]);
      expect(await sidewaysScroll(page), `${side} at ${width}`).toEqual([]);
      if (shots) await page.screenshot({ path: `${shots}/research-${side === "Use it" ? "use" : "see"}-${width}.png` });
    }
    await expect(d.getByRole("button", { name: "Apply to batch" })).toBeInViewport();
  }
  await page.keyboard.press("Escape");
  await expect(d).toHaveCount(0);
});
