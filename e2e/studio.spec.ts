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
  const res = await page.request.post("/api/auth/login", { data: { id: "e2e", password } });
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
  // The tiles, the toggle and the idea box share one right edge.
  const right = async (sel: string) => { const b = (await page.locator(sel).first().boundingBox())!; return b.x + b.width; };
  const edge = await right(".ws-sec textarea");
  expect(Math.abs((await right(".ws-formats")) - edge)).toBeLessThanOrEqual(1);
  expect(Math.abs((await right(".ws-seg")) - edge)).toBeLessThanOrEqual(1);
  expect(await page.locator(".ws-seg button").evaluateAll(bs => bs.every(b => b.scrollWidth <= b.clientWidth))).toBeTruthy();
  expect(await sidewaysScroll(page)).toEqual([]);
  for (const name of ["Product & scene", "Words on the image", "Goal and audience", "Prompt"]) {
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

  // Full screen view, with the shape shown.
  await expect(page.locator(".ws-ratio")).toHaveText("1:1");
  await page.getByRole("button", { name: "View full screen" }).click();
  await expect(page.locator(".lightbox")).toContainText("1:1");
  await page.keyboard.press("Escape");
  await expect(page.locator(".lightbox")).toHaveCount(0);
  // On a desktop screen the whole studio fits without scrolling the page.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(40);

  await page.getByRole("tab", { name: "Change picture" }).click();
  await page.locator("#ws-change").fill("make it a sunny morning");
  await page.locator(".ws-change-row .btn").click();
  await expect(page.locator(".ws-shot img").first()).toHaveAttribute("src", IMG2, { timeout: 15_000 });
  expect(calls["edit"]).toBe(1);

  await page.getByRole("button", { name: /Edit text/ }).click();
  await expect(page.locator(".cv-stage")).toBeVisible();
  await page.getByRole("button", { name: /Done editing/ }).click();

  await page.getByRole("tab", { name: "Post copy" }).click();
  await expect(page.locator(".ic-copy .input").first()).toHaveValue("A ten minute bounce");
  // Each field has its own copy icon.
  await expect(page.locator(".ic-copy .ic-copy-one")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Copy the title" })).toBeVisible();

  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("dialog")).toContainText("Nothing is published from here");
  expect(await sidewaysScroll(page)).toEqual([]);
});

test("studio: Image only means no words anywhere, and the post comes back", async ({ page }) => {
  const calls = await mockPaid(page);
  const layouts: string[] = [];
  page.on("request", r => { if (r.url().endsWith("/admin/studio/compose")) layouts.push(r.postDataJSON().brief.layout); });
  await page.goto("/studio");
  const go = page.locator(".ws-go .btn-primary");
  await expect(go).toBeEnabled({ timeout: 30_000 });
  const words = page.locator(".ws-acc > summary", { hasText: "Words on the image" });
  const imageOnly = page.locator(".ws-seg button", { hasText: "Image only" });
  const withCopy = page.locator(".ws-seg button", { hasText: "With post copy" });

  // A post first, with the score and the Post copy tab open.
  await go.click();
  await expect(page.locator(".ws-shot")).toContainText("Bounce before breakfast", { timeout: 30_000 });
  await expect(page.locator(".sc-ring strong")).toHaveText("78");
  await page.getByRole("tab", { name: "Post copy" }).click();

  // Image only: no words section, no words on the picture, no tools for them, no score for the post.
  await imageOnly.click();
  await expect(words).toHaveCount(0);
  await expect(page.locator(".ws-shot")).not.toContainText("Bounce before breakfast");
  await expect(page.locator(".ws-shot")).not.toContainText("Shop rebounders");
  await expect(page.getByRole("button", { name: /Edit text/ })).toHaveCount(0);
  await expect(page.locator(".sc-ring")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Confidence" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".ws-name")).not.toHaveAttribute("placeholder", /minute bounce/i);
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.locator(".ic-modal-img")).not.toContainText("Bounce before breakfast");
  await page.getByRole("button", { name: "Close" }).click();

  // The next picture leaves no room for words, writes none, and keeps the choice across shapes.
  await page.locator(".ws-formats button", { hasText: "Story or Reel" }).click();
  await expect(imageOnly).toHaveAttribute("aria-pressed", "true");
  await go.click();
  await expect.poll(() => calls["generate"]).toBe(2);
  await expect(page.locator(".ws-shot")).toBeVisible({ timeout: 30_000 });
  expect(layouts.at(-1)).toBe("image_only");
  expect(calls["copy"]).toBe(1);
  await expect(page.locator(".ws-shot")).not.toContainText("Bounce");

  // Back to a post: the section, the words and the button return.
  await withCopy.click();
  await expect(words).toBeVisible();
  await expect(page.locator(".ws-shot")).toContainText("Bounce before breakfast");
  await expect(page.locator(".ws-shot")).toContainText("Shop rebounders");

  // Banners and email headers carry a headline, so they are posts. A product photo is not.
  for (const [name, on] of [["Website banner", withCopy], ["Product photo", imageOnly], ["Email header", withCopy]] as const) {
    await page.locator(".ws-formats button", { hasText: name }).click();
    await expect(on).toHaveAttribute("aria-pressed", "true");
  }
});

test("studio: rebounder, colour and person choices", async ({ page }) => {
  await mockPaid(page);
  await page.goto("/studio");
  const go = page.locator(".ws-go .btn-primary");
  await expect(go).toBeEnabled({ timeout: 30_000 });
  await page.locator(".ws-acc > summary", { hasText: "Product & scene" }).click();
  const colour = (name: string) => page.locator(".ws-colors button", { hasText: name });
  await expect(page.locator(".ws-colors button")).toHaveCount(7);
  await colour("blue").click();
  const cards = page.locator(".ic-cards .ic-card");
  await expect(cards).toHaveCount(2);
  await cards.nth(1).click();
  await expect(colour("blue")).toHaveAttribute("aria-pressed", "true");
  await colour("blue").click();
  await expect(page.locator('.ws-colors [aria-pressed="true"]')).toHaveCount(0);
  await cards.nth(1).click();
  await expect(go).toBeDisabled();
  await expect(go).toHaveText("Pick a rebounder");
  await cards.nth(0).click();
  await expect(go).toBeEnabled();

  const people = page.locator(".ic-avatars .ic-avatar");
  const cat = page.locator(".chip", { hasText: "A cat" });
  await cat.click();
  await expect(page.locator('.ic-avatars [aria-pressed="true"]')).toHaveCount(0);
  await people.last().click();
  await expect(cat).toHaveAttribute("aria-pressed", "false");
  await expect(people.last()).toHaveAttribute("aria-pressed", "true");
  const other = page.getByLabel("Describe what is in the picture instead of a person");
  await other.pressSequentially("a tabby cat");
  await expect(other).toHaveValue("a tabby cat");
  await expect(people.last()).toHaveAttribute("aria-pressed", "false");
});

test("studio: a reworded prompt is the one that is sent, until the choices change", async ({ page }) => {
  await mockPaid(page);
  const REWORDED = "A reworded scene, for the test.";
  await page.route("**/api/bot/admin/studio/compose", r => (r.request().postDataJSON().polish ? r.fulfill({ json: { scene: REWORDED, source: "reworded" } }) : r.continue()));
  const sent: string[] = [];
  page.on("request", r => { if (r.url().endsWith("/admin/generate/image")) sent.push(r.postDataJSON().prompt); });
  await page.goto("/studio");
  const go = page.locator(".ws-go .btn-primary");
  await expect(go).toBeEnabled({ timeout: 30_000 });
  const section = page.locator(".ws-acc > summary", { hasText: "Prompt" });
  const prompt = page.getByLabel("Prompt", { exact: true });
  await section.click();
  await expect(prompt).not.toHaveValue("");
  await page.getByRole("button", { name: "Reword" }).click();
  await expect(prompt).toHaveValue(REWORDED);
  await expect(section).toContainText("Reworded for you");
  // Closing and opening the section keeps it.
  await section.click(); await section.click();
  await page.waitForTimeout(500);
  await expect(prompt).toHaveValue(REWORDED);
  await go.click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toBe(REWORDED);
  // A new idea needs a new prompt.
  await expect(go).toBeEnabled({ timeout: 30_000 });
  await page.getByPlaceholder("e.g. a quick bounce before the school run").fill("a rainy afternoon");
  await expect(section).toContainText("Written for you");
  await go.click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).not.toBe(REWORDED);
});

test("studio: opening and closing sections moves nothing sideways", async ({ playwright, baseURL }) => {
  // Its own browser: Playwright hides scrollbars, and the scrollbar is what used to push the page.
  const browser = await playwright.chromium.launch({ channel: "chrome", ignoreDefaultArgs: ["--hide-scrollbars"] });
  try {
    const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 } });
    expect((await page.request.post("/api/auth/login", { data: { id: "e2e", password: localPassword() } })).ok()).toBeTruthy();
    await mockPaid(page);
    await page.goto("/studio");
    await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
    const measure = () => page.evaluate(() => [".ws-side", ".ws-canvas", ".ws-sec textarea", ".ws-formats"].map(q => {
      const b = document.querySelector(q)!.getBoundingClientRect(); return [q, b.left, b.width];
    }));
    const before = await measure();
    for (const name of ["Product & scene", "Words on the image", "Goal and audience", "Prompt"]) {
      const section = page.locator(".ws-acc > summary", { hasText: name });
      await section.click(); await page.waitForTimeout(250);
      expect(await measure(), `${name} open`).toEqual(before);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), `${name} open: page height`).toBeLessThanOrEqual(0);
      await section.click(); await page.waitForTimeout(250);
      expect(await measure(), `${name} closed`).toEqual(before);
    }
  } finally { await browser.close(); }
});

test("studio: the drafts list closes on a click outside, on Escape and on its button", async ({ page }) => {
  await mockPaid(page);
  await page.goto("/studio");
  await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
  await page.getByRole("button", { name: "Save draft" }).click();
  const button = page.getByRole("button", { name: /^Drafts/ });
  const list = page.locator(".ic-drafts");
  await button.click();
  await expect(list).toBeVisible();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(list).toHaveCount(0);
  await button.click();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await button.click(); await button.click();
  await expect(list).toHaveCount(0);
  // A click inside does its job: deleting keeps the list open.
  await button.click();
  await list.getByRole("button", { name: /^Delete draft/ }).click();
  await expect(list).toContainText("No drafts yet");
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
  await page.getByRole("button", { name: /Edit text/ }).click();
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

test("campaigns: connect panel shows real platforms, and the four steps create a campaign", async ({ page }) => {
  const platforms = ["tiktok", "instagram", "facebook", "pinterest", "youtube", "linkedin", "twitter", "threads"].map(id => ({ id, label: id === "twitter" ? "X" : id[0]!.toUpperCase() + id.slice(1), enabled: ["tiktok", "instagram", "facebook"].includes(id), linked: id === "instagram" }));
  let created: Record<string, unknown> | null = null;
  const campaign = { id: "c1", name: "New Year reset", description: "", about: "Ten minutes a day at home in January.", kind: "image", placement: "instagram_feed", platforms: ["instagram"], status: "review", created_at: new Date().toISOString(),
    posts: [{ id: "p1", angle: "A parent bouncing before the school run", status: "ready", image_url: IMG, copy: { title: "Before the school run", description: "Ten minutes while the kettle boils.", hashtags: ["#rebounder"] }, confidence: 84, product_check: 91 }] };
  await page.route("https://fixture.test/**", r => r.fulfill({ contentType: "image/png", body: PIXEL }));
  await page.route("**/api/bot/admin/campaigns/platforms", r => r.fulfill({ json: { platforms, publisher: { configured: true, reachable: true }, publishing: "off" } }));
  await page.route("**/api/bot/admin/campaigns", r => {
    if (r.request().method() === "POST") { created = r.request().postDataJSON(); return r.fulfill({ status: 201, json: { campaign } }); }
    return r.fulfill({ json: { campaigns: created ? [campaign] : [] } });
  });
  await page.route("**/api/bot/admin/campaigns/c1/posts/p1", r => r.fulfill({ json: { campaign: { ...campaign, status: "done", posts: [{ ...campaign.posts[0], status: "approved" }] } } }));

  await page.goto("/campaigns");
  await expect(page.getByRole("heading", { name: "Campaigns" })).toBeVisible();
  await expect(page.locator(".side-link", { hasText: "Campaigns" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("No campaigns yet")).toBeVisible();

  await page.getByRole("button", { name: /Connect platforms/ }).click();
  await expect(page.locator(".cp-connect li")).toHaveCount(8);
  await expect(page.locator(".cp-connect li", { hasText: "Instagram" })).toContainText("Connected");
  await expect(page.locator(".cp-connect li", { hasText: "YouTube" })).toContainText("Not connected");
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "New campaign" }).click();
  await expect(page.getByRole("button", { name: /Continue/ })).toBeDisabled();
  await page.getByLabel("Campaign name").fill("New Year reset");
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByLabel("The subject").fill("Ten minutes a day at home in January.");
  await page.getByRole("button", { name: /Continue/ }).click();
  await expect(page.locator(".cp-kinds button", { hasText: "Videos" })).toBeDisabled();
  await page.getByRole("button", { name: /Continue/ }).click();
  await expect(page.getByRole("button", { name: "Create and start" })).toBeDisabled();
  await page.locator(".cp-platforms button", { hasText: "Instagram" }).click();
  await expect(page.locator(".cp-platforms button", { hasText: "YouTube" })).toBeDisabled();
  await page.getByRole("button", { name: "Create and start" }).click();

  expect(created).toMatchObject({ name: "New Year reset", kind: "image", platforms: ["instagram"] });
  await expect(page.locator(".cp-post")).toContainText("Before the school run");
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.locator(".cp-flag")).toContainText("Approved");
  await expect(page.locator(".cp-detail-foot")).toContainText("Nothing is posted automatically");
  expect(await sidewaysScroll(page)).toEqual([]);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/campaigns.png`, fullPage: true });
});

test("campaigns: the Connect platforms list scrolls on a short screen", async ({ page }) => {
  const platforms = ["tiktok", "instagram", "facebook", "pinterest", "youtube", "linkedin", "twitter", "threads"].map(id => ({ id, label: id, enabled: true, linked: false }));
  await page.route("**/api/bot/admin/campaigns/platforms", r => r.fulfill({ json: { platforms, publisher: { configured: true, reachable: true }, publishing: "off" } }));
  await page.route("**/api/bot/admin/campaigns", r => r.fulfill({ json: { campaigns: [] } }));
  await page.setViewportSize({ width: 600, height: 620 });
  await page.goto("/campaigns");
  await page.getByRole("button", { name: /Connect platforms/ }).click();
  await expect(page.locator(".cp-connect li")).toHaveCount(8);
  const body = page.locator(".modal-body");
  expect(await body.evaluate(el => el.scrollHeight > el.clientHeight)).toBeTruthy();
  const last = page.locator(".cp-connect li").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.9 });
  expect(await body.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
});

test("tooltips are never cut off by a panel or the window edge", async ({ page }) => {
  await mockPaid(page);
  await page.goto("/studio");
  await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
  const targets = page.locator("[data-tip]:visible");
  const n = await targets.count();
  expect(n).toBeGreaterThan(2);
  for (let i = 0; i < n; i++) {
    await targets.nth(i).hover();
    const tip = page.locator(".tooltip[data-ready]");
    await expect(tip).toBeVisible();
    const b = (await tip.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(1440);
    expect(b.y + b.height).toBeLessThanOrEqual(900);
    // Nothing is drawn over it: the point at its centre is the tooltip itself.
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest(".tooltip") !== null || getComputedStyle(document.querySelector(".tooltip")!).pointerEvents === "none", [b.x + b.width / 2, b.y + b.height / 2])).toBeTruthy();
  }
});

test("sign-in asks for an ID and a password, and refuses a wrong one", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage(); // signed out
  await page.goto("/login");
  await expect(page.getByLabel("ID")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeDisabled();
  await page.getByLabel("ID").fill("someone");
  await page.locator('input[name="password"]').fill("definitely-not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".notice-bad")).toContainText("That ID or password is not right.");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/login.png` });
  await page.locator('input[name="password"]').fill(localPassword());
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.locator(".side-user-btn").click();
  await expect(page.locator(".side-user-btn")).toContainText("someone");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/signed-in.png` });
});

test("campaigns: coming back to the page asks the API for nothing", async ({ page }) => {
  let listCalls = 0, platformCalls = 0;
  await page.route("**/api/bot/admin/campaigns/platforms", r => { platformCalls += 1; return r.fulfill({ json: { platforms: [], publisher: { configured: true, reachable: true }, publishing: "off" } }); });
  await page.route("**/api/bot/admin/campaigns", r => { listCalls += 1; return r.fulfill({ json: { campaigns: [] } }); });
  await page.goto("/campaigns");
  await expect(page.getByText("No campaigns yet")).toBeVisible();
  expect(listCalls).toBe(1);
  await page.locator(".side-link", { hasText: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.locator(".side-link", { hasText: "Campaigns" }).click();
  await expect(page.getByText("No campaigns yet")).toBeVisible();
  await page.getByRole("button", { name: /Connect platforms/ }).click();
  await page.waitForTimeout(500);
  expect(listCalls).toBe(1);
  expect(platformCalls).toBe(1);
});

test("the tour walks through every feature, points at something each time, and ends on Campaigns", async ({ page }) => {
  await mockPaid(page);
  await page.goto("/studio?tour=1");
  const card = page.locator(".tour-card");
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(card).toContainText("Welcome to Image Studio");
  const total = Number((await card.locator("small").textContent())!.match(/of (\d+)/)![1]);
  expect(total).toBeGreaterThanOrEqual(12);
  for (let i = 1; i <= total; i++) {
    await expect(card.locator("small")).toHaveText(`Step ${i} of ${total}`);
    await expect(page.locator(".tour-spot")).toBeVisible(); // every step has a target on the page
    const b = (await card.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(1440); expect(b.y + b.height).toBeLessThanOrEqual(900);
    if ((await card.locator("h3").textContent())!.includes("Generate")) {
      // Once it has settled, the highlight is around the thing being described.
      await page.waitForTimeout(450);
      const spot = (await page.locator(".tour-spot").boundingBox())!, go = (await page.locator(".ws-go").boundingBox())!;
      expect(Math.abs(spot.x - (go.x - 8))).toBeLessThan(3); expect(Math.abs(spot.y - (go.y - 8))).toBeLessThan(3);
      if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tour-generate.png` });
    }
    if (i === total) await expect(card).toContainText("Campaigns: in progress");
    if (process.env.E2E_SHOTS && [1, 5, 10, total].includes(i)) await page.screenshot({ path: `${process.env.E2E_SHOTS}/tour-${i}.png` });
    await card.getByRole("button", { name: i === total ? "Done" : "Next" }).click();
  }
  await expect(card).toHaveCount(0);
  // Without the flag, and not signed in as the reviewer, it does not open by itself.
  await page.goto("/studio");
  await expect(page.locator(".ws-go .btn-primary")).toBeEnabled({ timeout: 30_000 });
  await page.waitForTimeout(900);
  await expect(page.locator(".tour-card")).toHaveCount(0);
  // The button opens it for anyone.
  await page.getByRole("button", { name: "Tour guide" }).click();
  await expect(page.locator(".tour-card")).toContainText("Welcome to Image Studio");
  await page.keyboard.press("Escape");
  await expect(page.locator(".tour-card")).toHaveCount(0);
});
