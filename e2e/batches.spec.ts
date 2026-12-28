/**
 * Batches in a real browser, against the API's own sandbox: the real routes,
 * worker and database, with stand-ins for everything that costs money.
 *
 *   in leapsandrebounds-ai-api:  npm run studio:sandbox
 *   here:  BOT_ORIGIN=http://localhost:8799 BOT_API_KEY=sandbox-admin npm run dev
 *          E2E_SANDBOX=http://localhost:8799 npm run test:e2e
 */
import { test, expect, type Page } from "@playwright/test";
import { accessibilityProblems, localPassword, sidewaysScroll, signIn } from "./helpers";

const SANDBOX = process.env.E2E_SANDBOX ?? "";
const shots = process.env.E2E_SHOTS;
const IDEA = "e.g. a quick bounce before the school run";
const unique = () => Math.random().toString(36).slice(2, 8);
const go = (page: Page) => page.locator(".ws-go .btn-primary");
const saved = (page: Page) => expect(page.locator(".bw-save")).toHaveText("Saved", { timeout: 10_000 });
const section = (page: Page, name: string) => page.locator(".ws-acc > summary", { hasText: name });
const sql = async <T,>(page: Page, q: string) => (await (await page.request.post(`${SANDBOX}/sandbox/sql`, { data: q, headers: { "content-type": "text/plain" } })).json()) as T[];

async function newBatch(page: Page, idea: string) {
  await page.goto("/studio/new");
  await expect(go(page)).toBeEnabled({ timeout: 30_000 });
  await page.getByPlaceholder(IDEA).fill(idea);
  await saved(page);
  return page.url().split("/").pop()!;
}

test.beforeEach(async ({ page }, info) => {
  test.skip(!SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  test.skip(!localPassword(), "No local DASHBOARD_PASSWORD to sign in with");
  await signIn(page, `t${info.testId.slice(-8)}`);
});

test("nothing is saved until something is typed, then typing is never interrupted", async ({ page }) => {
  await page.goto("/studio/new");
  await expect(go(page)).toBeEnabled({ timeout: 30_000 });
  await section(page, "Prompt").click();
  await expect(page.getByLabel("Prompt", { exact: true })).not.toHaveValue("");
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/\/studio\/new$/);
  await expect(page.locator(".bw-save")).toHaveText("Nothing saved yet");
  const box = page.getByPlaceholder(IDEA), text = `slow typing on the patio before breakfast ${unique()}`;
  await box.pressSequentially(text, { delay: 60 });
  await expect(box).toHaveValue(text);
  await expect(box).toBeFocused();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/);
  await saved(page);
  await page.reload();
  await expect(box).toHaveValue(text, { timeout: 30_000 });
});

test("a batch started in one browser opens in another", async ({ page, browser }) => {
  const idea = `from another browser ${unique()}`, id = await newBatch(page, idea);
  await section(page, "Product & scene").click();
  await page.locator(".ws-colors button", { hasText: "blue" }).click();
  await saved(page);
  const other = await (await browser.newContext()).newPage();
  await signIn(other, "somebody-else");
  await other.goto(`/studio?q=${encodeURIComponent(idea)}`);
  await other.locator(".bl-row h2 a").click();
  await expect(other).toHaveURL(new RegExp(id));
  await expect(other.getByPlaceholder(IDEA)).toHaveValue(idea, { timeout: 30_000 });
  await section(other, "Product & scene").click();
  await expect(other.locator(".ws-colors button", { hasText: "blue" })).toHaveAttribute("aria-pressed", "true");
  await other.context().close();
});

test("generate, leave, come back: the round is there, and a second round keeps the first", async ({ page }) => {
  const idea = `leave and return ${unique()}`;
  await newBatch(page, idea);
  await page.getByLabel("How many to make").selectOption("2");
  await go(page).click();
  await expect(page.locator(".rd-round")).toHaveCount(1);
  await expect(page.locator(".rd-tile")).toHaveCount(2);
  await expect(page.locator(".ws-canvas")).toContainText("You can leave this page");
  if (shots) await page.screenshot({ path: `${shots}/batch-making.png` });
  await page.locator(".side-link", { hasText: "Dashboard" }).click();
  await expect(page.locator(".side-count")).toHaveText("1");
  await expect(page.locator(".toast-done")).toContainText("is ready", { timeout: 45_000 });
  await expect(page.locator(".side-count")).toHaveCount(0);
  await page.locator(".toast-done a").click();
  await expect(page.locator(".ws-shot")).toContainText("Bounce before breakfast", { timeout: 30_000 });
  await expect(page.locator(".sc-ring strong")).toHaveText("92", { timeout: 20_000 });
  if (shots) await page.screenshot({ path: `${shots}/batch-ready.png`, fullPage: true });
  await page.getByLabel("How many to make").selectOption("1");
  await go(page).click();
  await expect(page.locator(".rd-round")).toHaveCount(2);
  await expect(page.locator(".rd-round").first()).toContainText("Round 2");
  await expect(page.locator(".rd-round").first().locator("img")).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator(".rd-round").last().locator("img")).toHaveCount(2);
});

test("words, thumbs, change and redo on a finished picture survive a reload", async ({ page }) => {
  await newBatch(page, `improve it ${unique()}`);
  await go(page).click();
  await expect(page.locator(".ws-shot")).toContainText("Bounce before breakfast", { timeout: 45_000 });
  await section(page, "Words on the image").click();
  await page.locator("#ws-headline").fill("Morning moves");
  await expect(page.locator(".ws-shot")).toContainText("Morning moves");
  await page.getByRole("button", { name: /Edit text/ }).click();
  await page.locator(".cv-layer", { hasText: "Morning moves" }).click();
  await page.keyboard.press("ArrowDown");
  await page.getByRole("button", { name: /Done editing/ }).click();
  await page.getByRole("button", { name: "Thumbs up" }).click();
  await page.getByRole("tab", { name: "Change picture" }).click();
  await page.locator("#ws-change").fill("make it a sunny morning");
  await page.locator(".ws-change-row .btn").click();
  await expect(page.locator(".rd-tile")).toHaveCount(2);
  await expect(page.locator(".rd-tile img")).toHaveCount(2, { timeout: 45_000 });
  // The changed picture is on show, with the same words over it.
  await expect(page.locator('.rd-tile[aria-label="Changed"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ws-shot")).toContainText("Morning moves");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.locator(".rd-tile img")).toHaveCount(3, { timeout: 45_000 });
  await saved(page);
  await page.reload();
  await expect(page.locator(".rd-tile img")).toHaveCount(3, { timeout: 30_000 });
  await expect(page.locator(".rd-verdict")).toHaveCount(1);
  await expect(page.locator(".ws-shot")).toContainText("Morning moves");
});

test("a failed image says so plainly, shows in the list, and can be retried", async ({ page }) => {
  const idea = `please refuse this ${unique()}`;
  const id = await newBatch(page, idea);
  await go(page).click();
  await expect(page.locator(".ws-canvas")).toContainText("could not be made", { timeout: 50_000 });
  await page.getByRole("link", { name: "Batches" }).click();
  await page.locator(".bl-tabs .chip", { hasText: "Needs attention" }).click();
  await page.getByLabel("Search batches").fill(idea);
  const row = page.locator(".bl-row", { hasText: idea[0]!.toUpperCase() + idea.slice(1) });
  await expect(row).toContainText("0 of 1 ready, 1 failed");
  await sql(page, `update studio_rounds set brief = replace(brief::text, 'refuse', 'accept')::jsonb where batch_id = '${id}'`);
  await row.getByRole("button", { name: "Retry failed" }).click();
  await page.goto(`/studio/${id}`);
  await expect(page.locator(".rd-tile img")).toHaveCount(1, { timeout: 45_000 });
});

test("two people on one batch: the second save asks, and nothing is lost", async ({ page }) => {
  const id = await newBatch(page, `first version ${unique()}`);
  await sql(page, `update studio_batches set version = version + 1, brief = jsonb_set(brief, '{idea}', '"their idea"') where id = '${id}'`);
  const box = page.getByPlaceholder(IDEA), mine = `my idea ${unique()}`;
  await box.fill(mine);
  await expect(page.locator(".bw-conflict")).toBeVisible({ timeout: 10_000 });
  await expect(go(page)).toBeDisabled();
  if (shots) await page.screenshot({ path: `${shots}/batch-conflict.png` });
  await page.getByRole("button", { name: "Save mine as a copy" }).click();
  await expect(page).not.toHaveURL(new RegExp(id));
  await expect(box).toHaveValue(mine, { timeout: 30_000 });
  await page.goto(`/studio/${id}`);
  await expect(box).toHaveValue("their idea", { timeout: 30_000 });
});

test("work typed while the server is away is kept and saved when it is back", async ({ page }) => {
  await newBatch(page, `offline ${unique()}`);
  await page.route("**/api/bot/admin/studio/batches/*", r => (r.request().method() === "PATCH" ? r.abort() : r.continue()));
  const box = page.getByPlaceholder(IDEA), text = `typed offline ${unique()}`;
  await box.fill(text);
  await expect(page.locator(".bw-save")).toContainText("Not saved", { timeout: 10_000 });
  await page.reload();
  await expect(box).toHaveValue(text, { timeout: 30_000 });
  await page.unroute("**/api/bot/admin/studio/batches/*");
  await saved(page);
});

test("a change taken back within a second stays taken back", async ({ page }) => {
  const idea = `keep this ${unique()}`; await newBatch(page, idea);
  const box = page.getByPlaceholder(IDEA);
  await box.fill("changed my mind"); await box.fill(idea);
  await saved(page);
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(box).toHaveValue(idea, { timeout: 30_000 });
});

test("a new batch left at once is still saved, and does not drag the page back", async ({ page }) => {
  await page.goto("/studio/new");
  await expect(go(page)).toBeEnabled({ timeout: 30_000 });
  const idea = `left at once ${unique()}`;
  await page.getByPlaceholder(IDEA).fill(idea);
  await page.getByRole("link", { name: "Dashboard" }).first().click();
  await expect(page).toHaveURL(/dashboard/);
  await expect.poll(async () => (await sql(page, `select 1 from studio_batches where description = '${idea}'`)).length, { timeout: 10_000 }).toBe(1);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/dashboard/);
});

test("a new batch typed while the server is away is found again from the list", async ({ page }) => {
  const idea = `never arrived ${unique()}`;
  await page.route("**/api/bot/admin/studio/batches", r => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await page.goto("/studio/new");
  await expect(go(page)).toBeEnabled({ timeout: 30_000 });
  await page.getByPlaceholder(IDEA).fill(idea);
  await expect(page.locator(".bw-save")).toContainText("Not saved", { timeout: 10_000 });
  await page.goto("about:blank");
  await page.unroute("**/api/bot/admin/studio/batches");
  await page.waitForTimeout(10_500);
  await page.goto("/studio");
  await expect(page.locator(".bl-row", { hasText: idea })).toBeVisible({ timeout: 20_000 });
});

test("a create whose answer was lost still ends with the newest words saved", async ({ page }) => {
  let lost = false;
  await page.route("**/api/bot/admin/studio/batches", async r => {
    if (r.request().method() !== "POST" || lost) return r.continue();
    lost = true; await r.fetch(); await r.abort();
  });
  await page.goto("/studio/new");
  await expect(go(page)).toBeEnabled({ timeout: 30_000 });
  const box = page.getByPlaceholder(IDEA), idea = `second words ${unique()}`;
  await box.fill("first words");
  await expect.poll(() => lost, { timeout: 10_000 }).toBe(true);
  await box.fill(idea);
  await saved(page);
  await expect.poll(async () => (await sql(page, `select 1 from studio_batches where description = '${idea}'`)).length, { timeout: 10_000 }).toBe(1);
});

test("a batch somebody deleted can be kept as a copy, and a rename in the list survives an edit here", async ({ page }) => {
  const id = await newBatch(page, `doomed ${unique()}`), box = page.getByPlaceholder(IDEA);
  await sql(page, `update studio_batches set name = 'Renamed elsewhere' where id = '${id}'`);
  await box.fill(`edited ${unique()}`); await saved(page);
  await expect.poll(async () => (await sql<{ name: string }>(page, `select name from studio_batches where id = '${id}'`))[0]?.name).toBe("Renamed elsewhere");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Renamed elsewhere");
  await sql(page, `delete from studio_batches where id = '${id}'`);
  const mine = `still mine ${unique()}`; await box.fill(mine);
  await expect(page.locator(".bw-conflict")).toContainText("deleted this batch", { timeout: 10_000 });
  await page.getByRole("button", { name: "Save mine as a copy" }).click();
  await expect(page).not.toHaveURL(new RegExp(id));
  await expect(box).toHaveValue(mine, { timeout: 30_000 });
});

test("a tab left open from before batches were switched on shows the list after a refresh", async ({ page }) => {
  await page.goto("/studio");
  await expect(page.getByRole("link", { name: "New batch" }).first()).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => {
    const key = Object.keys(sessionStorage).find(k => k.endsWith("/admin/studio/options"))!, entry = JSON.parse(sessionStorage.getItem(key)!);
    entry.at -= 2 * 60_000; entry.data.features = { batches: false, research: false };
    sessionStorage.setItem(key, JSON.stringify(entry));
  });
  await page.reload();
  await expect(page.getByRole("link", { name: "New batch" }).first()).toBeVisible({ timeout: 30_000 });
});

test("a refresh brings the current rebounders and people, whatever the tab had stored", async ({ page }) => {
  await page.goto("/studio/new");
  await expect(go(page)).toBeEnabled({ timeout: 30_000 });
  await page.evaluate(() => {
    for (const [name, data] of [["reference-sets", { sets: [{ id: "old", name: "Out of date", thumbnail: "https://nowhere.invalid/a.jpg", colors: [], image_count: 1, images: [] }] }], ["avatars", { avatars: [] }]] as const) {
      const key = Object.keys(sessionStorage).find(k => k.endsWith(`/admin/studio/${name}`))!;
      sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
    }
  });
  await page.route("**/api/bot/admin/studio/avatars", r => r.fulfill({ json: { avatars: [{ id: "a1", name: "Broken", description: "A person", image_url: "https://nowhere.invalid/b.png" }], suggestions: [] } }));
  await page.reload();
  await section(page, "Product & scene").click({ timeout: 30_000 });
  await expect(page.locator(".ic-card", { hasText: "Studio rebounder" })).toBeVisible();
  await expect(page.locator(".ic-card", { hasText: "Out of date" })).toHaveCount(0);
  // A photo that cannot be loaded shows an icon, not a broken picture.
  await expect(page.locator(".ic-avatar", { hasText: "Broken" }).locator("span svg")).toBeVisible();
});

test("a batch saved with no rebounder opens with one, its photos and its colours", async ({ page }) => {
  const id = await newBatch(page, `no rebounder ${unique()}`);
  await page.goto("/studio");
  await sql(page, `update studio_batches set brief = jsonb_set(brief, '{pick}', 'null') where id = '${id}'`);
  await page.goto(`/studio/${id}`);
  await section(page, "Product & scene").click({ timeout: 30_000 });
  await expect(page.locator('.ic-card[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator(".ws-refs-grid button")).toHaveCount(3);
  await expect(page.locator(".ws-colors button")).toHaveCount(7);
  await expect.poll(async () => (await sql<{ k: string }>(page, `select brief->'pick'->>'kind' k from studio_batches where id = '${id}'`))[0]?.k, { timeout: 10_000 }).toBe("set");
});

test("New batch starts empty, and Back returns to the one before", async ({ page }) => {
  const idea = `go back to me ${unique()}`, id = await newBatch(page, idea);
  // The workspace has no New batch button of its own: a new one starts from the list.
  await expect(page.getByRole("link", { name: "New batch" })).toHaveCount(0);
  await page.getByRole("link", { name: "Batches", exact: true }).click();
  await page.getByRole("link", { name: "New batch" }).first().click();
  await expect(page.getByPlaceholder(IDEA)).toHaveValue("", { timeout: 30_000 });
  await expect(page).toHaveURL(/\/studio\/new$/);
  await page.goBack(); await page.goBack();
  await expect(page).toHaveURL(new RegExp(id));
  await expect(page.getByPlaceholder(IDEA)).toHaveValue(idea, { timeout: 30_000 });
});

test("the list: rename, archive with undo, duplicate and delete", async ({ page }) => {
  const tag = unique();
  await newBatch(page, `tidy me ${tag}`);
  await page.goto(`/studio?q=${tag}`);
  const rows = page.locator(".bl-row");
  await expect(rows).toHaveCount(1, { timeout: 30_000 });
  const menu = async (item: string) => { await rows.first().getByRole("button", { name: /^More for/ }).click(); await page.getByRole("menuitem", { name: item }).click(); };
  await menu("Rename");
  await page.getByLabel("Batch name").fill(`Kitchen moments ${tag}`);
  await page.keyboard.press("Enter");
  await expect(rows.first().locator("h2")).toHaveText(`Kitchen moments ${tag}`);
  await menu("Archive");
  await expect(rows).toHaveCount(0);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(1);
  await menu("Duplicate");
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await page.goto(`/studio?q=${tag}`);
  await expect(rows).toHaveCount(2, { timeout: 30_000 });
  await menu("Delete");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("The pictures stay in the image library");
  await page.keyboard.press("Escape");
  await expect(rows).toHaveCount(2);
  await menu("Delete");
  await dialog.getByRole("button", { name: "Delete batch" }).click();
  await expect(rows).toHaveCount(1);
  await page.getByLabel("Search batches").fill(`${tag} nothing like this`);
  await expect(page.locator(".bl-empty")).toContainText("No batches match");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(rows.first()).toBeVisible();
});

test("drafts in this browser are imported once, and removed only after that", async ({ page }) => {
  const tag = unique();
  await page.evaluate(t => {
    localStorage.setItem("lr-creator-drafts-v1", JSON.stringify([1, 2].map(n => ({ id: `d${n}${t}`, name: `Old draft ${n} ${t}`, savedAt: new Date().toISOString(), thumb: null, state: { mode: "post", imageChosen: false, contentType: "social_post", idea: `imported ${n}`, images: [] } }))));
  }, tag);
  await page.route("**/admin/studio/batches/import", r => r.fulfill({ status: 500, json: { error: "Something went wrong.", code: "internal" } }));
  await page.goto("/studio?draft=d1");
  const button = page.getByRole("button", { name: "Import 2 drafts from this browser" });
  await button.click();
  await expect(page.locator(".bl-import")).toContainText("Nothing was removed");
  await page.unroute("**/admin/studio/batches/import");
  await button.click();
  await expect(page.locator(".bl-import")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("lr-creator-drafts-v1"))).toBe("[]");
  await page.getByLabel("Search batches").fill(tag);
  await expect(page.locator(".bl-row")).toHaveCount(2);
});

test("earlier images can be seen and started from", async ({ page }) => {
  await sql(page, `insert into generated_assets (agent_name, prompt, image_url, size) values ('web/studio', 'An old sunlit hallway.', '${"http://127.0.0.1:1"}/x.jpg', '1024x1024')`);
  await page.route("**/admin/studio/earlier-images", r => r.fulfill({ json: { images: [{ id: "1", url: "/brand/logo.png", prompt: "An old sunlit hallway.", created_at: new Date().toISOString(), size: "1024x1792" }], next_cursor: null } }));
  await page.goto("/studio?view=earlier");
  await page.getByRole("button", { name: "Start a batch from this" }).click();
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/, { timeout: 15_000 });
  await section(page, "Prompt").click();
  await expect(page.getByLabel("Prompt", { exact: true })).toHaveValue("An old sunlit hallway.", { timeout: 30_000 });
});

test("list and workspace fit every width, and work from the keyboard", async ({ page }) => {
  await newBatch(page, `wide and narrow ${unique()} with a rather long idea that has to wrap somewhere sensible`);
  await go(page).click();
  await expect(page.locator(".ws-shot")).toBeVisible({ timeout: 45_000 });
  for (const where of ["batch", "list"]) {
    if (where === "list") { await page.goto("/studio"); await expect(page.locator(".bl-row").first()).toBeVisible({ timeout: 30_000 }); }
    for (const width of [1440, 1040, 768, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(250);
      expect(await sidewaysScroll(page), `${where} at ${width}px`).toEqual([]);
      if (shots) await page.screenshot({ path: `${shots}/${where}-${width}.png`, fullPage: width === 360 });
    }
  }
  // The filters open in a sheet that keeps the focus and gives it back.
  const filters = page.getByRole("button", { name: "Filters" });
  await filters.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Filters" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 12; i++) { await page.keyboard.press("Tab"); expect(await dialog.evaluate(d => d.contains(document.activeElement))).toBeTruthy(); }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(filters).toBeFocused();
});

test("the whole card opens the batch, and its menu does not", async ({ page }) => {
  await newBatch(page, `card ${unique()}`);
  await page.goto("/studio");
  const row = page.locator(".bl-row").first();
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(row.getByText(/^(Open|Continue)$/)).toHaveCount(0);
  await row.getByRole("button", { name: /^More for/ }).click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(page).toHaveURL(/\/studio$/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);
  const box = (await row.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height - 6);
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/);
});

test("the list fills the page on a wide screen, with the same space left and right", async ({ page }) => {
  await newBatch(page, `wide ${unique()}`);
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/studio");
  await expect(page.locator(".bl-row").first()).toBeVisible({ timeout: 30_000 });
  const gap = await page.evaluate(() => {
    const box = (q: string) => document.querySelector(q)!.getBoundingClientRect(), panel = box(".main-panel"), row = box(".bl-row");
    return { left: Math.round(row.left - panel.left), right: Math.round(panel.right - row.right) };
  });
  expect(gap.right).toBe(gap.left);
});

test("words typed into the prompt are kept when the written one arrives late", async ({ page }) => {
  let answer = () => {}; const held = new Promise<void>(r => { answer = r; });
  await page.route("**/api/bot/admin/studio/compose", async r => { await held; await r.continue(); });
  await page.goto("/studio/new");
  await expect(go(page)).toBeEnabled({ timeout: 30_000 });
  const asked = page.waitForRequest("**/api/bot/admin/studio/compose");
  await section(page, "Prompt").click(); await asked;
  const prompt = page.getByLabel("Prompt", { exact: true });
  await prompt.fill("My own words about a sunny patio.");
  const late = page.waitForResponse("**/api/bot/admin/studio/compose");
  answer(); await late;
  await page.waitForTimeout(500);
  await expect(prompt).toHaveValue("My own words about a sunny patio.");
});

test("the tour points at something on every step", async ({ page }) => {
  await page.goto("/studio/new?tour=1");
  const card = page.locator(".tour-card");
  await expect(card).toBeVisible({ timeout: 30_000 });
  const total = Number((await card.locator("small").textContent())!.match(/of (\d+)/)![1]);
  for (let i = 1; i <= total; i++) {
    await expect(card.locator("small")).toHaveText(`Step ${i} of ${total}`);
    await expect(page.locator(".tour-spot")).toBeVisible();
    await card.getByRole("button", { name: i === total ? "Done" : "Next" }).click();
  }
  await expect(card).toHaveCount(0);
});

test("approved images come as one zip, the brief of a round can be read, and 4:5 is offered", async ({ page }) => {
  const idea = `keep these ${unique()}`;
  await newBatch(page, idea);
  await section(page, "Goal and audience").click();
  await page.getByRole("button", { name: "Tall feed post" }).click();
  await saved(page);
  await page.getByLabel("How many to make").selectOption("2");
  await go(page).click();
  await expect(page.locator(".rd-tile img")).toHaveCount(2, { timeout: 50_000 });
  for (const n of [0, 1]) {
    await page.locator(".rd-tile").nth(n).click();
    await page.getByRole("button", { name: "Thumbs up" }).click();
  }
  const coming = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download 2 approved" }).click();
  expect((await coming).suggestedFilename()).toMatch(/\.zip$/);
  if (shots) await (await coming).saveAs(`${shots}/approved.zip`);
  await page.getByRole("button", { name: "Brief for round 1" }).click();
  const brief = page.getByRole("dialog", { name: "Brief for round 1" });
  await expect(brief).toContainText(idea);
  await expect(brief).toContainText("Tall feed post");
  if (shots) await page.screenshot({ path: `${shots}/brief.png` });
  await page.keyboard.press("Escape");
  await expect(brief).toHaveCount(0);
});

test("the list and a finished batch pass the accessibility check", async ({ page }) => {
  await newBatch(page, `for everybody ${unique()}`);
  await go(page).click();
  await expect(page.locator(".sc-ring strong")).toBeVisible({ timeout: 50_000 });
  for (const name of ["Product & scene", "Words on the image", "Goal and audience", "Competitor research", "Prompt"]) await section(page, name).click();
  await page.waitForTimeout(1200);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.goto("/studio");
  await expect(page.locator(".bl-row").first()).toBeVisible({ timeout: 30_000 });
  expect(await accessibilityProblems(page)).toEqual([]);
});

test("hovering a batch's pictures in the list shows a larger preview", async ({ page }) => {
  await signIn(page, `t${unique()}`);
  const idea = `Preview me ${unique()}`;
  await newBatch(page, idea);
  await go(page).click();
  await expect(page.locator(".ws-shot")).toBeVisible({ timeout: 30_000 });
  await page.goto("/studio");
  const row = page.locator(".bl-row", { hasText: idea });
  await expect(row.locator(".bl-thumb img")).toBeVisible({ timeout: 15_000 });
  await expect(row.locator(".bl-peek")).toBeHidden();
  await row.locator(".bl-pics").hover();
  const peek = row.locator(".bl-peek");
  await expect(peek).toBeVisible();
  const box = (await peek.locator("img").first().boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(200);
  expect(await sidewaysScroll(page)).toEqual([]);
  if (shots) await page.screenshot({ path: `${shots}/batch-peek.png` });
});
