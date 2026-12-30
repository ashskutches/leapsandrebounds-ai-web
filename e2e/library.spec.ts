/**
 * The library in a real browser, against the API's own sandbox (see batches.spec.ts for how to start it).
 * Batches are made by the real worker with stand-in pictures. Videos are put straight into the database.
 */
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { COOKIE_NAME, createToken } from "../src/app/lib/session";
import { accessibilityProblems, localPassword, sidewaysScroll, signIn } from "./helpers";

const SANDBOX = process.env.E2E_SANDBOX ?? "", shots = process.env.E2E_SHOTS, API = "/api/bot/admin/studio";
const sql = async (page: Page, q: string) => { const r = await page.request.post(`${SANDBOX}/sandbox/sql`, { data: q, headers: { "content-type": "text/plain" } }); expect(r.ok()).toBeTruthy(); return r.json(); };
const BRIEF = { contentType: "social_post", placement: "instagram_feed", goal: "lifestyle", audience: "busy_parents", layout: "text_top", color: "grey", idea: "a quick bounce", pick: { kind: "set", id: "set-1" }, answers: { setting: "living_room", person: "bouncing", light: "morning" } };

async function batch(page: Page, name: string, count = 3) {
  const id = randomUUID();
  expect((await page.request.post(`${API}/batches`, { data: { id, name, brief: BRIEF } })).ok()).toBeTruthy();
  await page.request.post(`${API}/batches/${id}/rounds`, { data: { idempotency_key: randomUUID(), count } });
  await expect.poll(async () => (await (await page.request.get(`${API}/batches/${id}`)).json()).batch.status, { timeout: 40_000 }).toBe("completed");
  return id;
}
async function video(page: Page, name: string) {
  const id = randomUUID();
  await sql(page, `insert into studio_videos (id, name, title, step, created_by) values ('${id}', '${name}', 'Morning on the deck', 4, 'Maya');
    insert into studio_video_previews (video_id, position, url, on_show, score, ok, made_from) values ('${id}', 1, '/brand/scenarios/deck.webp', true, 91, true, 'k'), ('${id}', 2, '/brand/scenarios/living.webp', true, 88, true, 'k'), ('${id}', 1, '/brand/scenarios/bedroom.webp', false, 60, false, 'k')`);
  return id;
}
const card = (page: Page, name: string) => page.locator(".lib-card", { hasText: name });
const tiles = (page: Page) => page.locator(".lib-tile");
const pick = async (page: Page, of: string, item: string) => { await page.getByRole("button", { name: `More for ${of}` }).click(); await page.getByRole("menuitem", { name: item, exact: true }).click(); };
const toast = (page: Page) => page.locator(".lib-toast");

test.beforeEach(async ({ page }, info) => {
  test.skip(!SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  test.skip(!localPassword(), "No local DASHBOARD_PASSWORD to sign in with");
  await sql(page, "truncate studio_batches, studio_videos, studio_image_spend, studio_media_marks cascade; delete from generated_assets");
  await signIn(page, `t${info.testId.slice(-8)}`);
});

test("a button in each studio opens the library on that studio, and one more press shows both", async ({ page }) => {
  await batch(page, "Porch"); await video(page, "Deck film");
  await page.goto("/studio");
  await expect(page.getByLabel("Show", { exact: true }).locator("option")).toHaveText(["Current batches", "Archived"]);
  await page.locator(".page-head").getByRole("link", { name: "Library" }).click();
  await expect(page).toHaveURL(/\/library\?from=image/);
  await expect(card(page, "Porch")).toContainText("3 pictures"); await expect(card(page, "Deck film")).toHaveCount(0);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.locator(".lib-card")).toHaveCount(2);
  await page.goto("/videos");
  await page.locator(".page-head").getByRole("link", { name: "Library" }).click();
  await expect(card(page, "Deck film")).toBeVisible(); await expect(page.locator(".lib-card")).toHaveCount(1);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByLabel("Search the library").fill("porch");
  await expect(page.locator(".lib-card")).toHaveCount(1);
  await page.reload();
  await expect(page.getByLabel("Search the library")).toHaveValue("porch"); await expect(card(page, "Porch")).toBeVisible();
});

test("a collection opens, and its pictures are seen one after another", async ({ page }) => {
  const id = await batch(page, "Porch");
  await page.goto("/library");
  await card(page, "Porch").getByRole("link", { name: "Porch" }).click();
  await expect(page).toHaveURL(`/library/image/${id}`);
  await expect(page.getByRole("region", { name: "Generate 1" }).locator(".lib-tile")).toHaveCount(3);
  const first = page.getByRole("button", { name: "Open Generate 1, picture 1" });
  await first.click();
  const view = page.getByRole("dialog");
  await expect(view).toContainText("1 of 3"); await expect(view).toContainText("Product check"); await expect(view.getByRole("button", { name: "Previous" })).toHaveCount(0);
  await page.keyboard.press("ArrowRight"); await expect(view).toContainText("2 of 3");
  await view.getByRole("button", { name: "Next" }).click(); await expect(view).toContainText("3 of 3");
  expect(await accessibilityProblems(page, ".lightbox")).toEqual([]);
  // A name typed above it does not turn the page.
  await view.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Hero"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("Enter");
  await expect(page.locator(".lib-side h2")).toHaveText("Hero"); await expect(page.locator(".modal")).toHaveCount(0); await expect(view).toContainText("3 of 3");
  await page.keyboard.press("Escape");
  await expect(view).toHaveCount(0); await expect(first).toBeFocused();
  await expect(tiles(page).last()).toContainText("Hero");
});

test("stars, names and Undo, for a picture and for a collection", async ({ page }) => {
  await batch(page, "Porch");
  await page.goto("/library");
  await card(page, "Porch").hover(); await page.getByRole("button", { name: "Favourite: Porch" }).click();
  await pick(page, "Porch", "Rename"); await page.getByLabel("Name", { exact: true }).fill("Front porch"); await page.getByRole("button", { name: "Save name" }).click();
  await card(page, "Front porch").getByRole("link", { name: "Front porch" }).click();
  await tiles(page).first().hover(); await page.getByRole("button", { name: "Favourite: Generate 1, picture 1" }).click();
  await pick(page, "Generate 1, picture 2", "Delete");
  await expect(toast(page)).toContainText("Deleted"); await expect(tiles(page)).toHaveCount(2);
  await toast(page).getByRole("button", { name: "Undo" }).click(); await expect(tiles(page)).toHaveCount(3);
  await page.goto("/library?tab=favourites");
  await expect(tiles(page)).toHaveCount(1); await expect(tiles(page)).toContainText("Front porch"); await expect(card(page, "Front porch")).toBeVisible();
  await page.goto("/studio"); await expect(page.locator(".bl-row")).toContainText("Front porch");
});

test("several at once: deleted, seen in Recently deleted, put back, and deleted forever", async ({ page }) => {
  const id = await batch(page, "Porch");
  await page.goto(`/library/image/${id}`);
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByRole("button", { name: "Select Generate 1, picture 1" }).click(); await page.getByRole("button", { name: "Select Generate 1, picture 2" }).click();
  const bar = page.getByRole("toolbar"); await expect(bar).toContainText("2 selected");
  const file = page.waitForEvent("download"); await bar.getByRole("button", { name: "Download" }).click(); expect((await file).suggestedFilename()).toBe("porch.zip");
  await bar.getByRole("button", { name: "Delete" }).click();
  await expect(tiles(page)).toHaveCount(1); await expect(bar).toHaveCount(0);
  await page.goto("/library?tab=deleted"); await expect(tiles(page)).toHaveCount(2);
  await pick(page, "Generate 1, picture 1", "Restore"); await expect(tiles(page)).toHaveCount(1);
  await pick(page, "Generate 1, picture 2", "Delete forever"); await page.getByRole("dialog").getByRole("button", { name: "Delete forever" }).click();
  await expect(page.getByText("Nothing was deleted")).toBeVisible();
  await page.goto(`/library/image/${id}`); await expect(tiles(page)).toHaveCount(2);
});

test("deleting a collection takes it out of its studio, and it can be put back", async ({ page }) => {
  await batch(page, "Porch", 1); await video(page, "Deck film");
  await page.goto("/library");
  await pick(page, "Porch", "Delete");
  await expect(page.getByRole("dialog")).toContainText('"Porch" has 1 picture'); await page.getByRole("button", { name: "Delete collection" }).click();
  await expect(card(page, "Porch")).toHaveCount(0);
  await page.goto("/studio"); await expect(page.getByText("No batches found")).toBeVisible();
  await page.goto("/library?tab=deleted"); await pick(page, "Porch", "Restore"); await expect(card(page, "Porch")).toHaveCount(0);
  // From the studio's own list, with Undo there.
  await page.goto("/videos"); await pick(page, "Deck film", "Delete"); await page.getByRole("button", { name: "Delete video" }).click();
  await expect(page.locator(".toast")).toContainText("Video deleted"); await expect(page.locator(".bl-row")).toHaveCount(0);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click(); await expect(page.locator(".bl-row")).toHaveCount(1);
  await page.goto("/studio"); await expect(page.locator(".bl-row")).toHaveCount(1);
});

test("a video shows its previews apart from earlier ones, and keeps what it uses", async ({ page }) => {
  const id = await video(page, "Deck film");
  await page.goto(`/library/video/${id}`);
  await expect(page.getByRole("region", { name: "Previews", exact: true }).locator(".lib-tile")).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Earlier previews" }).locator(".lib-tile")).toHaveCount(1);
  await pick(page, "Preview 1", "Delete"); await expect(toast(page)).toContainText("The video still uses this");
  await page.getByRole("button", { name: "Open Preview 1", exact: true }).click(); await expect(page.getByRole("dialog")).toContainText("cannot be deleted on its own"); await page.keyboard.press("Escape");
  await pick(page, "Earlier preview 1", "Delete"); await expect(tiles(page)).toHaveCount(2);
});

test("earlier images have a collection of their own, and an old address still finds it", async ({ page }) => {
  await batch(page, "Porch", 1);
  await sql(page, "insert into generated_assets (agent_name, prompt, image_url, size) select 'web/studio', 'An old sunlit hallway.', image_url || '?old', '1024x1792' from generated_assets limit 1");
  await page.goto("/library"); await expect(card(page, "Earlier images")).toContainText("1 picture");
  await page.goto("/studio?view=earlier"); await expect(page).toHaveURL(/\/library\/image\/earlier$/);
  await pick(page, "Earlier image", "Start a batch from this");
  await expect(page).toHaveURL(/\/studio\/[0-9a-f-]{36}$/, { timeout: 30_000 });
});

test("a guest may look and star, and may not delete", async ({ page }) => {
  const id = await batch(page, "Porch", 1);
  const secret = process.env.SESSION_SECRET ?? "";
  test.skip(!secret, "Needs SESSION_SECRET to sign a guest in");
  await page.context().addCookies([{ name: COOKIE_NAME, value: await createToken("guest", secret), url: page.url() }]);
  await page.goto(`/library/image/${id}`); await expect(tiles(page)).toHaveCount(1);
  await pick(page, "Generate 1, picture 1", "Delete"); await expect(toast(page)).toContainText("needs dashboard access"); await expect(tiles(page)).toHaveCount(1);
  for (const at of [`library/image/${id}/purge`, "library/items/purge", "library/items/restore"]) expect((await page.request.post(`${API}/${at}`, { data: {} })).status()).toBe(403);
  expect((await page.request.delete(`${API}/library/image/${id}`)).status()).toBe(403);
});

test("fits every width, and passes the accessibility check", async ({ page }) => {
  const id = await batch(page, "A rather long name for a collection of pictures on a porch"); await batch(page, "Two", 2); const v = await video(page, "Deck film");
  for (const [name, at] of [["home", "/library"], ["batch", `/library/image/${id}`], ["video", `/library/video/${v}`]] as const) {
    await page.goto(at); await expect(page.locator(".lib-card, .lib-tile").first()).toBeVisible({ timeout: 30_000 });
    for (const width of [1440, 1040, 768, 360]) {
      await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(200);
      expect(await sidewaysScroll(page), `${name} at ${width}`).toEqual([]);
      if (shots) await page.screenshot({ path: `${shots}/${name}-${width}.png` });
    }
    expect(await accessibilityProblems(page, ".lib"), name).toEqual([]);
    await page.setViewportSize({ width: 1440, height: 800 });
  }
  await page.goto(`/library/image/${id}`);
  await tiles(page).first().getByRole("button", { name: /^Open/ }).click();
  for (const width of [1440, 360]) { await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(300); expect(await sidewaysScroll(page)).toEqual([]);
    // The picture is whole on the screen, and no button is cut off.
    expect(await page.locator(".lib-stage > img, .lib-do .btn").evaluateAll((all, w) => all.filter(e => { const b = e.getBoundingClientRect(); return b.right > w || b.left < 0 || (e.tagName === "IMG" && (b.bottom > innerHeight || b.top < 0)); }).length, width)).toBe(0);
    if (shots) await page.screenshot({ path: `${shots}/view-${width}.png` }); }
  await page.keyboard.press("Escape"); await page.getByRole("button", { name: "Select", exact: true }).click(); await page.getByRole("button", { name: "Select all" }).click();
  expect(await accessibilityProblems(page, ".lib")).toEqual([]);
  if (shots) await page.screenshot({ path: `${shots}/select-360.png` });
});
