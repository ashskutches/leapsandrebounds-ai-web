/** The 3D rebounder in both studios: turned by hand, kept or left free, and sent on exactly as it was turned. */
import { expect, test, type Page } from "@playwright/test";
import { accessibilityProblems, sidewaysScroll, signIn } from "./helpers";

const stage = (page: Page) => page.getByRole("slider", { name: /^Angle of the rebounder/ });
async function drag(page: Page, x: number, y: number) {
  await stage(page).scrollIntoViewIfNeeded();
  const b = (await stage(page).boundingBox())!, X = b.x + b.width / 2, Y = b.y + b.height / 2;
  await page.mouse.move(X, Y); await page.mouse.down(); await page.mouse.move(X + x / 2, Y + y / 2, { steps: 4 }); await page.mouse.move(X + x, Y + y, { steps: 4 }); await page.mouse.up();
}
/** Whether something is really drawn, and how it looks. */
const drawn = async (page: Page) => (await stage(page).screenshot()).toString("base64");

test("in Video Studio it turns by hand, follows the colour and size, and is remembered", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/bot/admin/studio/options", r => r.fulfill({ json: { features: { batches: false, research: false }, layouts: [], questions: [], themes: [], goals: [] } }));
  await page.route("**/api/bot/admin/studio/avatars", r => r.fulfill({ json: { avatars: [], suggestions: [] } }));
  await page.goto("/videos");
  await page.locator("#scn-script").fill("She steps on and bounces softly.");
  await page.getByRole("button", { name: /^Outdoors/ }).click();
  await page.getByRole("button", { name: "Next: Choices" }).click();
  const box = page.locator(".r3");
  await expect(box.locator(".r3-tip")).toHaveText("Drag to turn", { timeout: 20_000 });
  await page.waitForTimeout(300);
  const before = await drawn(page);
  await drag(page, -80, 40);
  await expect(stage(page)).toHaveAttribute("aria-valuetext", "Front right, turned 40 degrees, seen from 42 degrees up");
  await expect.poll(() => drawn(page)).not.toBe(before);
  const turned = await drawn(page);
  await page.getByRole("button", { name: "purple", exact: true }).click();
  await expect.poll(() => drawn(page)).not.toBe(turned);
  const purple = await drawn(page);
  await box.getByRole("button", { name: "48 inch" }).click();
  await page.waitForTimeout(900);
  expect(await drawn(page)).not.toBe(purple);
  await expect(box).toContainText("Angle locked");
  await box.getByRole("switch", { name: "Lock this angle" }).click();
  await expect(box).toContainText("Free form");
  await stage(page).press("ArrowLeft");
  await expect(stage(page)).toHaveAttribute("aria-valuenow", "43");
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/r3-video.png` });
  await page.reload();
  await expect(stage(page)).toHaveAttribute("aria-valuenow", "43");
  await expect(box.getByRole("button", { name: "48 inch" })).toHaveAttribute("aria-pressed", "true");
  await expect(box).toContainText("Free form");
  await box.getByRole("button", { name: "Side", exact: true }).click();
  await expect(stage(page)).toHaveAttribute("aria-valuetext", /^Side, turned 90/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await sidewaysScroll(page)).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/r3-phone.png` });
});

test.describe("with the API", () => {
  test.beforeEach(() => { test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox"); });
  const sql = async (page: Page, text: string) => (await page.request.post(`${process.env.E2E_SANDBOX}/sandbox/sql`, { headers: { "content-type": "text/plain" }, data: text })).json();

  test("the previews are built on a picture of it from that angle, and from the front on the photograph", async ({ page }) => {
    test.setTimeout(150_000);
    await signIn(page, "turner");
    await sql(page, "truncate studio_videos, studio_video_jobs, studio_video_spend cascade; delete from generated_assets");
    const sent: { rebounder_view_url?: string; choices: { view?: object } }[] = [];
    page.on("request", r => { if (r.method() === "POST" && r.url().endsWith("/studio/videos/previews")) sent.push(r.postDataJSON()); });
    await page.goto("/videos/new");
    await page.locator("#scn-script").fill("She steps on and bounces softly.");
    await page.getByRole("button", { name: /^Outdoors/ }).click();
    await page.getByRole("button", { name: "Next: Choices" }).click();
    await expect(page.locator(".r3-tip")).toHaveText("Drag to turn", { timeout: 20_000 });
    await drag(page, -120, 0);
    await page.getByRole("button", { name: "Write my prompt" }).click();
    await page.getByRole("button", { name: "Show me 6 previews" }).click({ timeout: 30_000 });
    await expect(page.locator(".vs-note")).toHaveText("Approve it to go on", { timeout: 90_000 });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.choices.view).toEqual({ turn: 60, tilt: 28, lock: true });
    const picture = await page.request.get(sent[0]!.rebounder_view_url!), bytes = await picture.body(), m = await (await import("sharp")).default(bytes).metadata();
    expect([picture.status(), m.format]).toEqual([200, "jpeg"]); expect(m.width!).toBeGreaterThan(1200); expect(m.width! / m.height!).toBeGreaterThan(1.3);
    if (process.env.SHOTS) (await import("node:fs")).writeFileSync(`${process.env.SHOTS}/r3-sent.jpg`, bytes);
    const prompts = await sql(page, "select compiled_prompt p from generated_assets where compiled_prompt like '%KEEP THAT ANGLE AND SHAPE EXACTLY%'");
    expect(prompts.length).toBeGreaterThan(0);
    // Another angle asks for the words and the pictures again.
    await page.goto(page.url().replace("step=previews", "step=choices"));
    await page.locator(".r3").getByRole("button", { name: "Front", exact: true }).click();
    await expect(page.getByRole("button", { name: "Write my prompt" })).toBeVisible();
  });

  test("Image Studio has the same one, and sends the angle with the image", async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, "turner");
    const sent: Record<string, unknown>[] = [];
    page.on("request", r => { if (r.method() === "POST" && /\/(rounds|generate\/image)$/.test(r.url())) sent.push(r.postDataJSON()); });
    await page.goto("/studio/new");
    await page.getByText("Product & scene").first().click();
    await expect(page.locator(".r3-tip")).toHaveText("Drag to turn", { timeout: 30_000 });
    await drag(page, -90, 0);
    await expect(stage(page)).toHaveAttribute("aria-valuenow", "45");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/r3-image.png` });
    expect(await accessibilityProblems(page, ".r3")).toEqual([]);
    await page.getByRole("button", { name: /^(Generate|Create)/ }).last().click();
    await expect.poll(() => sent.length, { timeout: 30_000 }).toBe(1);
    expect(sent[0]!.rebounder_view_url).toMatch(/studio-rebounder-view/);
  });
});
