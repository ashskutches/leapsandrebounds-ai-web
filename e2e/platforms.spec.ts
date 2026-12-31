/**
 * Campaigns > Connect platforms, against the API sandbox (npm run studio:sandbox in leapsandrebounds-ai-api),
 * whose stand-ins for Meta and Google accept tokens that start with "good". Needs one account per tier on this app:
 *
 *   LOGIN_USERS='[{"id":"e2e-guest","password":"sandbox-pass","role":"guest"},{"id":"e2e-team","password":"sandbox-pass","role":"teammate"},{"id":"e2e-admin","password":"sandbox-pass","role":"admin"}]'
 *   BOT_ORIGIN=http://localhost:8799 BOT_API_KEY=sandbox-admin npm run dev
 *   E2E_PLATFORMS=1 npx playwright test platforms
 */
import { expect, test, type Page } from "@playwright/test";
import { accessibilityProblems, sidewaysScroll } from "./helpers";

test.skip(!process.env.E2E_PLATFORMS, "needs the API sandbox and one account per tier");

const PAGE_ID = "100200300", IG_ID = "17841400000000001";
const as = async (page: Page, who: "guest" | "team" | "admin") => {
  // As signing out does: nothing read under the last sign-in is kept.
  await page.context().clearCookies();
  await page.goto("/login");
  await page.evaluate(() => sessionStorage.clear());
  expect((await page.request.post("/api/auth/login", { data: { id: `e2e-${who}`, password: "sandbox-pass" } })).ok()).toBeTruthy();
};
const open = async (page: Page) => { await page.goto("/campaigns"); await page.getByRole("button", { name: /Connect platforms/ }).first().click(); };
const row = (page: Page, id: string) => page.locator(`[data-platform="${id}"]`);
/** The key must not be left in the page, its fields, or the browser's storage. */
const leftBehind = (page: Page) => page.evaluate(() => [document.documentElement.outerHTML, ...[...document.querySelectorAll("input")].map(i => i.value), JSON.stringify(sessionStorage), JSON.stringify(localStorage)].filter(t => t.includes("SECRETTOKEN")).length);

test.beforeEach(async ({ page }) => {
  await as(page, "admin");
  for (const p of ["facebook", "instagram", "youtube"]) expect((await page.request.delete(`/api/bot/admin/campaigns/connections/${p}`)).ok()).toBeTruthy();
});

test("each platform asks for its own fields and says whether it connected", async ({ page }) => {
  await open(page);
  await expect(row(page, "tiktok")).toContainText("Coming soon");
  await expect(row(page, "tiktok").getByRole("button")).toHaveCount(0);
  await expect(row(page, "facebook")).toContainText("Not connected");
  await page.screenshot({ path: "test-results/platforms-1-list.png" });

  await page.getByRole("button", { name: "Connect Instagram" }).click();
  await expect(page.getByLabel("Instagram account ID")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();

  await page.getByRole("button", { name: "Connect Facebook" }).click();
  const save = page.getByRole("button", { name: "Save and connect" });
  await expect(page.getByLabel("Page access token")).toHaveAttribute("type", "password");
  await page.getByLabel("Page access token").fill("wrong-SECRETTOKEN");
  await expect(save).toBeDisabled();
  await page.getByLabel("Page ID").fill(PAGE_ID);
  await save.click();
  await expect(page.locator(".modal-box [role=alert]")).toContainText("did not accept this access token");
  expect(await accessibilityProblems(page, ".modal-box")).toEqual([]);
  await page.screenshot({ path: "test-results/platforms-2-refused.png" });

  await page.getByLabel("Page access token").fill("good-SECRETTOKEN");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "connected as Leaps Test Page" })).toBeVisible();
  await expect(row(page, "facebook").locator(".badge")).toHaveText("Connected");
  await expect(row(page, "facebook")).toContainText("Saved by e2e-admin");
  expect(await leftBehind(page)).toBe(0);
  expect(await accessibilityProblems(page, ".modal-box")).toEqual([]);
  await page.screenshot({ path: "test-results/platforms-3-connected.png" });
  await page.reload();
  await page.getByRole("button", { name: /Connect platforms/ }).first().click();
  await expect(row(page, "facebook").locator(".badge")).toHaveText("Connected");
});

test("YouTube asks for a Google sign-in, not an API key", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Connect YouTube" }).click();
  await page.getByRole("button", { name: "I already have a refresh token" }).click();
  await page.getByLabel("Client ID").fill("1-abc.apps.googleusercontent.com");
  await page.getByLabel("Client secret").fill("GOCSPX-SECRETTOKEN");
  await page.getByLabel("Refresh token").fill("expired-SECRETTOKEN");
  const save = page.getByRole("button", { name: "Save and connect" });
  await expect(save).toBeDisabled();
  await page.getByLabel("Channel ID").fill("UCleapstestchannel000001");
  for (const secret of ["Client secret", "Refresh token"]) await expect(page.getByLabel(secret)).toHaveAttribute("type", "password");
  await save.click();
  await expect(page.locator(".modal-box [role=alert]")).toContainText("7 days");
  expect(await accessibilityProblems(page, ".modal-box")).toEqual([]);
  await page.screenshot({ path: "test-results/platforms-5-youtube.png" });
  await page.getByLabel("Refresh token").fill("good-SECRETTOKEN");
  await save.click();
  await expect(row(page, "youtube").locator(".badge")).toHaveText("Connected");
  await expect(row(page, "youtube")).toContainText("Leaps Test Channel");
  expect(await leftBehind(page)).toBe(0);
});

test("signing in with Google connects the channel, and turning back changes nothing", async ({ page }) => {
  // Google's page: answers at once, the way this test says.
  let answer: Record<string, string> = { error: "access_denied" };
  await page.route("https://accounts.google.com/**", route => {
    const q = new URL(route.request().url()).searchParams;
    return route.fulfill({ status: 302, headers: { location: `${q.get("redirect_uri")}?${new URLSearchParams({ state: q.get("state")!, ...answer })}` } });
  });
  const go = async () => {
    await page.getByLabel("Client ID").fill("1-abc.apps.googleusercontent.com");
    await page.getByLabel("Client secret").fill("GOCSPX-SECRETTOKEN");
    await page.getByRole("button", { name: "Sign in with Google" }).click();
  };
  await open(page);
  await page.getByRole("button", { name: "Connect YouTube" }).click();
  await expect(page.getByLabel("Refresh token")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeDisabled();
  await expect(page.locator(".cp-return code")).toHaveText(/\/campaigns$/);
  expect(await accessibilityProblems(page, ".modal-box")).toEqual([]);
  await page.screenshot({ path: "test-results/platforms-6-google.png" });
  await go();
  await expect(page.locator(".modal-box [role=alert]")).toContainText("not finished");
  await expect(row(page, "youtube").locator(".badge")).toHaveText("Not connected");

  // The refresh token Google gives for this code has SECRETTOKEN in it, and must never reach the browser.
  answer = { code: "good-code" };
  await page.getByRole("button", { name: "Connect YouTube" }).click();
  await go();
  await expect(page.getByRole("status").filter({ hasText: "Connected as Leaps Test Channel" })).toBeVisible();
  await expect(row(page, "youtube").locator(".badge")).toHaveText("Connected");
  expect(new URL(page.url()).search).toBe("");
  expect(await leftBehind(page)).toBe(0);
  await page.screenshot({ path: "test-results/platforms-7-google-done.png" });

  // Signing in again needs nothing typed.
  await page.getByRole("button", { name: "Edit YouTube" }).click();
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Connected as Leaps Test Channel" })).toBeVisible();
});

test("edit keeps what is left blank, cancel keeps everything, remove asks first", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Connect Instagram" }).click();
  await page.getByLabel("Access token").fill("good-SECRETTOKEN");
  await page.getByLabel("Instagram account ID").fill(IG_ID);
  await page.getByRole("button", { name: "Save and connect" }).click();
  await expect(row(page, "instagram")).toContainText("@leapstest");

  await page.getByRole("button", { name: "Edit Instagram" }).click();
  await expect(page.getByLabel("Access token")).toHaveValue("");
  await page.getByLabel("Access token").fill("good-other-SECRETTOKEN");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Edit Instagram" }).click();
  await expect(page.getByLabel("Access token")).toHaveValue("");
  await page.getByLabel("Access token").fill("expired-SECRETTOKEN");
  await page.getByRole("button", { name: "Save and connect" }).click();
  await expect(page.locator(".modal-box [role=alert]")).toContainText("expired");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(row(page, "instagram").locator(".badge")).toHaveText("Connected");
  await page.getByRole("button", { name: "Edit Instagram" }).click();
  await page.getByLabel("Access token").fill("IG-good-SECRETTOKEN");
  await page.getByRole("button", { name: "Save and connect" }).click();
  await expect(row(page, "instagram").locator(".badge")).toHaveText("Connected");

  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("button", { name: "Check again" })).toBeEnabled();
  await expect(row(page, "instagram").locator(".badge")).toHaveText("Connected");

  await page.getByRole("button", { name: "Remove Instagram" }).click();
  await page.getByRole("dialog", { name: "Disconnect Instagram?" }).getByRole("button", { name: "Cancel" }).click();
  await expect(row(page, "instagram").locator(".badge")).toHaveText("Connected");
  await page.getByRole("button", { name: "Remove Instagram" }).click();
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(row(page, "instagram").locator(".badge")).toHaveText("Not connected");
});

for (const who of ["guest", "team"] as const) {
  test(`a ${who} account sees the status and can change nothing`, async ({ page }) => {
    expect((await page.request.put("/api/bot/admin/campaigns/connections/facebook", { data: { values: { access_token: "good-SECRETTOKEN", page_id: PAGE_ID }, actor_name: "somebody else" } })).ok()).toBeTruthy();
    await as(page, who);
    await open(page);
    await expect(row(page, "facebook").locator(".badge")).toHaveText("Connected");
    // The name comes from the session, whatever the request said.
    await expect(row(page, "facebook")).toContainText("Saved by e2e-admin");
    await expect(page.locator(".cp-connect button")).toHaveCount(0);
    for (const [method, path] of [["PUT", "facebook"], ["DELETE", "facebook"], ["POST", "facebook/check"], ["POST", "youtube/signin"], ["POST", "youtube/signin/finish"], ["DELETE", "Facebook/"], ["DELETE", "../Connections/facebook"]] as const) {
      expect((await page.request.fetch(`/api/bot/admin/campaigns/connections/${path}`, { method, data: {} })).ok(), `${method} ${path}`).toBeFalsy();
    }
    expect((await page.request.delete("/api/bot/admin/campaigns/connections/facebook")).status()).toBe(403);
  });
}

test("it fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.request.put("/api/bot/admin/campaigns/connections/facebook", { data: { values: { access_token: "good-quiet-SECRETTOKEN", page_id: PAGE_ID } } });
  await open(page);
  await expect(row(page, "facebook").locator(".badge")).toHaveText("Connected, posting limited");
  expect(await sidewaysScroll(page)).toEqual([]);
  await page.screenshot({ path: "test-results/platforms-4-phone.png" });
});
