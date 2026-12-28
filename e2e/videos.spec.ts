import { expect, test, type Page } from "@playwright/test";
import { accessibilityProblems, sidewaysScroll, signIn } from "./helpers";

/** A picture of nothing much, big enough to be read. */
const PICTURE = "public/brand/logo.png";
const NOTE = "A bright kitchen with soft window light, calm and tidy.";

const PEOPLE = [{ id: "2", name: "Avatar 2", description: "a man", image_url: "/brand/scenarios/deck.webp" }, { id: "1", name: "Maya", description: "a woman", image_url: "/brand/scenarios/living.webp" }];

const next = (page: Page) => page.getByRole("button", { name: "Next: Choices" });
const way = (page: Page, name: string) => page.getByRole("region", { name });
/** The writer's answers. Returns what was asked for. `checks` is how the words were found. */
async function fakeWriter(page: Page, checks: { id: string; ok: boolean | null; note: string }[] = ["length", "voice", "claims"].map(id => ({ id, ok: true, note: "" }))) {
  const asked: Record<string, unknown>[] = [];
  const names = ["Hook", "First bounce", "Soft landing", "The room", "The feeling", "End card"], seconds = [3, 3, 2, 3, 2, 2];
  await page.route("**/api/bot/admin/studio/videos/prompt", async r => {
    const body = r.request().postDataJSON(); asked.push(body);
    await new Promise(done => setTimeout(done, 300));
    await r.fulfill({ json: {
      prompt: body.mode === "write" ? `Prompt number ${asked.length}. A quiet moment at home.` : body.prompt, reviewed: true, checks,
      beats: names.map((name, i) => ({ name, shows: `Picture ${i + 1} of answer ${asked.length}.`, caption: i === 5 ? "Find your bounce" : "Step on", says: "Start small", camera: "still", seconds: seconds[i], ...(body.mode === "check" ? body.beats[i] : {}) })),
    } });
  });
  return asked;
}
/** From an open Video Studio with a scenario to a written prompt. */
async function writePrompt(page: Page) {
  await page.goto("/videos?step=prompt");
  await page.getByRole("button", { name: "Write my prompt" }).click();
  await expect(page.getByRole("button", { name: "Show me 6 previews" })).toBeEnabled();
}
/** Image Studio's own calls for one picture, answered without making one. Returns what was asked for. */
async function fakePictures(page: Page) {
  const asked: { compose: Record<string, unknown>; image: Record<string, unknown> }[] = [];
  const pictures = ["living", "office", "cosy"];
  let compose: Record<string, unknown> = {};
  await page.route("**/api/bot/admin/studio/products", r => r.fulfill({ json: { products: [] } }));
  await page.route("**/api/bot/admin/studio/reference-sets", r => r.fulfill({ json: { sets: [{ id: "set-1", name: "Rebounder", thumbnail: null, colors: ["black"], image_count: 8, images: [] }] } }));
  await page.route("**/api/bot/admin/studio/compose", r => { compose = r.request().postDataJSON(); return r.fulfill({ json: { scene: `SCENE ${String(compose.idea)}` } }); });
  await page.route("**/api/bot/admin/generate/image", async r => {
    asked.push({ compose, image: r.request().postDataJSON() });
    await new Promise(done => setTimeout(done, 500));
    await r.fulfill({ json: { url: "x", variants: [{ url: `/brand/scenarios/${pictures[asked.length - 1]}.webp`, accuracy: { score: 86, verdict: "pass", issues: [] } }] } });
  });
  return asked;
}
/** The API's answers, so these tests need no server behind the web app and spend nothing. */
async function fakeApi(page: Page, features: { batches: boolean; research: boolean }) {
  await page.route("**/api/bot/admin/studio/options", r => r.fulfill({ json: { features, layouts: [],
    questions: [{ id: "light", options: [{ id: "golden", label: "Golden hour" }] }, { id: "mood", options: [{ id: "calm", label: "Calm" }] }],
    themes: [{ id: "golden_hour", name: "Golden hour", description: "Warm", swatches: ["#f0c080", "#a06030"] }], goals: [{ id: "lifestyle", label: "Lifestyle", hint: "" }, { id: "promo", label: "Sale or offer", hint: "" }] } }));
  await page.route("**/api/bot/admin/studio/avatars", r => r.fulfill({ json: { avatars: PEOPLE, suggestions: ["a white woman in her early 60s with a silver bob and glasses, slim build"] } }));
  await page.route("**/api/bot/admin/studio/summary", r => r.fulfill({ json: { recent: [{ id: "a", image_url: "/brand/scenarios/deck.webp" }] } }));
  await page.route("**/api/bot/admin/studio/inspiration", r => r.fulfill({ json: { note: NOTE } }));
}

test("the stepper, the cards and the panel move together, and the address keeps the place", async ({ page }) => {
  await signIn(page);
  await page.goto("/dashboard");
  await fakeApi(page, { batches: false, research: false });
  await fakeWriter(page);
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

  // The previews need a prompt, and going back to the choices keeps it.
  await expect(page.locator(".vs-card").nth(3)).toBeDisabled();
  await page.getByRole("button", { name: "Write my prompt" }).click();
  await expect(page.getByRole("button", { name: "Show me 6 previews" })).toBeEnabled();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: "Next: Prompt" })).toBeEnabled();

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
  const asked = await fakePictures(page);
  await page.goto("/videos");
  await page.getByRole("button", { name: /Living room/ }).click();
  const box = page.getByLabel("Describe your own scenario", { exact: true });
  await box.fill("a mum takes ten minutes for herself");
  await expect(way(page, "Describe your own")).toContainText("Chosen");
  await expect(page.getByRole("button", { name: /Living room/ })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /Work break/ }).click();
  await expect(box).toHaveValue("a mum takes ten minutes for herself");
  const mine = way(page, "Describe your own"), note = page.locator(".vs-note");
  await mine.getByRole("button", { name: "Use this instead" }).click();
  // The words alone are not enough: they become a picture first, and only when asked.
  await expect(note).toHaveText("Create the picture to continue");
  await expect(next(page)).toBeDisabled();
  await expect(mine).toContainText("green bungees and Maya");
  expect(asked).toHaveLength(0);
  await mine.getByRole("button", { name: "Create picture" }).click();
  await expect(mine.getByRole("button", { name: "Making the picture" })).toBeDisabled();
  await expect(note).toHaveText("Chosen: Your own idea");
  await expect(mine).toContainText("Product check 86");
  expect(asked[0]!.compose).toMatchObject({ idea: "a mum takes ten minutes for herself", answers: {}, avatar_id: "1" });
  expect(asked[0]!.image).toMatchObject({ prompt: "SCENE a mum takes ten minutes for herself", engine: "gpt-image-2", reference_set_id: "set-1", color: "green", person_reference_url: "/brand/scenarios/living.webp", count: 1, realism: true, full_product: true });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/own.png` });
  await page.reload();
  await expect(note).toHaveText("Chosen: Your own idea");
  // Different words need a new picture. The first one can be had back.
  await box.fill("a dad takes ten minutes for himself");
  await expect(note).toHaveText("Make the new picture to continue");
  await expect(next(page)).toBeDisabled();
  await mine.getByRole("button", { name: "Make the new picture" }).click();
  await expect(next(page)).toBeEnabled();
  await mine.getByRole("button", { name: /^Picture 1:/ }).click();
  await expect(box).toHaveValue("a mum takes ten minutes for herself");
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  // Another colour in step 2 asks, and does not make one by itself.
  await next(page).click();
  const own = page.locator(".chs-own");
  await expect(own).toContainText("carried forward");
  await page.getByRole("group", { name: "Bungee colour" }).getByRole("button", { name: "blue" }).click();
  await expect(own).toContainText("It shows green and Maya. You have now chosen blue and Maya.");
  expect(asked).toHaveLength(2);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/own-choices.png` });
  await own.getByRole("button", { name: /Update it/ }).click();
  await expect(own.getByRole("button")).toHaveCount(0);
  expect(asked[2]!.image).toMatchObject({ color: "blue" });
  await page.getByRole("button", { name: "Back" }).click();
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

test("the choices are made already, follow the scenario, and are remembered", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await page.goto("/videos");
  await page.getByRole("button", { name: /Outdoors/ }).click();
  await next(page).click();
  const group = (name: string) => page.getByRole("group", { name, exact: true }), note = page.locator(".vs-note"), go = page.getByRole("button", { name: "Write my prompt" });
  await expect(note).toHaveText("Outdoors. Red, Maya, 15 seconds, Reels and TikTok, warm female");
  await expect(go).toBeEnabled();

  await group("Bungee colour").getByRole("button", { name: "blue" }).click();
  await expect(page.getByAltText("The rebounder with blue bungees")).toBeVisible();
  await group("Length").getByRole("button", { name: "30 s" }).click();
  await group("Who is in it").getByRole("button", { name: "Other animal" }).click();
  await expect(note).toHaveText("Say which animal to continue");
  await expect(go).toBeDisabled();
  await page.getByLabel("Which animal").fill("a white rabbit");
  await page.getByText("More options").click();
  await expect(group("What the person does")).toHaveCount(0);
  await group("Light").getByRole("button", { name: "Golden hour" }).click();
  await page.getByLabel("Offer").fill("20% off");
  await expect(page.locator(".chs-more summary")).toContainText("2 changed");

  await page.reload();
  await expect(note).toHaveText("Outdoors. Blue, a white rabbit, 30 seconds, Reels and TikTok, warm female");
  // A colour that was pressed stays when the scenario changes.
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: /Living room/ }).click();
  await next(page).click();
  await expect(note).toContainText("Living room. Blue");
  const asked = await fakeWriter(page);
  await go.click();
  await expect(page).toHaveURL(/step=prompt/);
  await expect(page.getByLabel("Your prompt")).toHaveValue(/^Prompt number 1/);
  // Ids, and the words a person typed. Nothing is written twice for one press.
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ mode: "write", scenario: { kind: "scene", id: "living" }, choices: { color: "blue", who: { kind: "animal", text: "a white rabbit" }, length: 30, light: "golden", offer: "20% off" } });
});

test("the prompt and script can be edited, added to, undone and written again", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const asked = await fakeWriter(page);
  await page.goto("/videos");
  await page.getByRole("button", { name: /Outdoors/ }).click();
  // Opening the step from a link writes nothing by itself.
  await page.goto("/videos?step=prompt");
  await expect(page.getByRole("button", { name: "Write my prompt" })).toBeVisible();
  expect(asked).toHaveLength(0);
  await writePrompt(page);
  const text = page.getByLabel("Your prompt"), note = page.locator(".vs-note"), go = page.getByRole("button", { name: "Show me 6 previews" });
  const checks = page.getByRole("list", { name: "Quick checks" });
  await expect(note).toHaveText("Ready for the previews");
  await expect(checks).not.toContainText("not checked");

  // An edited prompt needs its script again, and stays exactly as it was typed.
  await page.getByRole("button", { name: "+ More energy" }).click();
  await expect(text).toHaveValue(/Also: More energy\.$/);
  await expect(note).toHaveText("Update the script to match your prompt");
  await expect(go).toBeDisabled();
  await page.waitForTimeout(300); // colours finish changing
  expect(await accessibilityProblems(page, ".pr")).toEqual([]);
  const mine = await text.inputValue();
  await page.getByRole("button", { name: "Update the script" }).click();
  await expect(page.getByLabel("What we see").first()).toHaveValue("Picture 1 of answer 2.");
  await expect(text).toHaveValue(mine);
  expect(asked[1]).toMatchObject({ mode: "script", prompt: mine });

  // A line that is changed is counted at once, and is no longer shown as checked.
  const second = page.getByRole("listitem", { name: "Part 2, First bounce" });
  await second.getByLabel("Spoken").fill("one two three four five six seven eight nine");
  await expect(second).toContainText("9 words, 7 fit");
  await expect(checks).toContainText("Fits the seconds: not checked");
  await page.getByRole("button", { name: "Check the words" }).click();
  await expect(checks).not.toContainText("not checked");
  await expect(second.getByLabel("Spoken")).toHaveValue(/^one two/);

  await page.reload();
  await expect(second.getByLabel("Spoken")).toHaveValue(/^one two/);
  // One step at a time: first the script as it was before the update, then Claude's own words.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(second.getByLabel("What we see")).toHaveValue("Picture 2 of answer 1.");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(text).toHaveValue("Prompt number 1. A quiet moment at home.");
  await page.getByRole("button", { name: "Write it again" }).click();
  await expect(text).toHaveValue(/^Prompt number 4/);
  expect(asked[3]).toMatchObject({ mode: "write", prompt: "Prompt number 1. A quiet moment at home." });
});

test("a choice changed later keeps the person's words and says what no longer matches", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const asked = await fakeWriter(page, [{ id: "length", ok: true, note: "" }, { id: "voice", ok: false, note: "Part 2 is pushy." }, { id: "claims", ok: null, note: "Not reviewed." }]);
  await page.goto("/videos");
  await page.getByRole("button", { name: /Outdoors/ }).click();
  await writePrompt(page);
  await expect(page.locator(".vs-note")).toHaveText("Ready, but one check needs a look");
  await expect(page.locator(".pr-checks")).toContainText("Part 2 is pushy.");
  await expect(page.locator(".pr-checks")).toContainText("No unsupported claims: not checked");

  await page.getByLabel("Your prompt").fill("My own words.");
  await page.getByRole("button", { name: "Keep it as it is" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("group", { name: "Bungee colour" }).getByRole("button", { name: "blue" }).click();
  await page.getByRole("group", { name: "Length" }).getByRole("button", { name: "30 s" }).click();
  await page.getByRole("button", { name: "Next: Prompt" }).click();
  await expect(page.locator(".pr .notice")).toContainText("You changed the colour and length after this was written. Your own words were kept");
  await expect(page.getByLabel("Your prompt")).toHaveValue("My own words.");
  await expect(page.locator(".vs-note")).toHaveText("The length changed. Write it again to continue");
  expect(asked).toHaveLength(1);
});

test("a server without prompt writing says so", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await page.route("**/api/bot/admin/studio/videos/prompt", r => r.fulfill({ status: 404, json: { error: "Not found" } }));
  await page.goto("/videos");
  await page.getByRole("button", { name: /Outdoors/ }).click();
  await page.goto("/videos?step=prompt");
  await page.getByRole("button", { name: "Write my prompt" }).click();
  await expect(page.locator(".pr").getByRole("alert")).toContainText("Writing prompts is not turned on for this server yet.");
  await expect(page.getByRole("button", { name: "Write my prompt" })).toBeEnabled();
});

test("the API really writes, updates and checks", async ({ page }) => {
  test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  await signIn(page);
  await page.goto("/videos");
  await page.getByRole("button", { name: /Outdoors/ }).click();
  await writePrompt(page);
  await expect(page.getByLabel("Your prompt")).toHaveValue(/a backyard deck in golden evening light/);
  await expect(page.locator(".pr-script > li")).toHaveCount(6);
  await expect(page.getByRole("listitem", { name: "Part 6, End card" })).toContainText("Find your bounce");
  await page.getByRole("button", { name: "+ Keep it calm" }).click();
  await page.getByRole("button", { name: "Update the script" }).click();
  await expect(page.locator(".vs-note")).toHaveText("Ready for the previews");
  await expect(page.getByLabel("Your prompt")).toHaveValue(/Also: Keep it calm\.$/);
  // The rules in the API find what was typed, whatever the reviewer says.
  await page.getByRole("listitem", { name: "Part 2, First bounce" }).getByLabel("On screen").fill("Burn 300 calories");
  await page.getByRole("button", { name: "Check the words" }).click();
  await expect(page.locator(".pr-checks")).toContainText("Part 2 makes a claim we cannot support");
});

test("a new person is added to the list and chosen", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  let asked: unknown = null;
  await page.route("**/api/bot/admin/studio/avatars/generate", async r => {
    asked = r.request().postDataJSON();
    await r.fulfill({ status: 201, json: { avatar: { id: "9", name: "Nora", description: "x", image_url: "/brand/scenarios/cosy.webp" } } });
  });
  await page.goto("/videos");
  await page.getByRole("button", { name: /Outdoors/ }).click();
  await next(page).click();
  await page.getByRole("button", { name: "New person" }).click();
  const dialog = page.getByRole("dialog", { name: "New person" }), create = dialog.getByRole("button", { name: "Create person" });
  await expect(create).toBeDisabled();
  await dialog.getByLabel("Name").fill("Nora");
  await dialog.getByRole("button", { name: /silver bob/ }).click();
  await page.waitForTimeout(300); // the button's colour finishes changing
  expect(await accessibilityProblems(page, ".modal-box")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/choices-person.png` });
  await create.click();
  await expect(dialog).toHaveCount(0);
  expect(asked).toEqual({ name: "Nora", description: "a white woman in her early 60s with a silver bob and glasses, slim build" });
  await expect(page.getByRole("button", { name: "Nora" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".vs-note")).toContainText("Nora");
});

test("a picture that fails says so, and nothing is lost", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await fakePictures(page);
  await page.route("**/api/bot/admin/generate/image", r => r.fulfill({ status: 500, json: { error: "The image service is busy." } }));
  await page.goto("/videos");
  await page.getByLabel("Describe your own scenario", { exact: true }).fill("a mum rests");
  await page.getByRole("button", { name: "Create picture" }).click();
  await expect(way(page, "Describe your own").getByRole("alert")).toContainText("The image service is busy.");
  await expect(page.getByRole("button", { name: "Create picture" })).toBeEnabled();
  await expect(next(page)).toBeDisabled();
});

test("the API really makes the picture that is asked for", async ({ page }) => {
  test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  await signIn(page);
  await page.goto("/videos");
  await page.getByLabel("Describe your own scenario", { exact: true }).fill("a mum takes ten minutes for herself while the kids do homework");
  const answer = page.waitForResponse(r => r.url().endsWith("/admin/generate/image"));
  await page.getByRole("button", { name: "Create picture" }).click();
  const made = await (await answer).json() as { product_identity: { used: boolean; references: unknown[]; compiled_prompt: string } };
  // The product lock was on, with the photos and the words that go with the colour.
  expect(made.product_identity.used).toBe(true);
  expect(made.product_identity.references.length).toBeGreaterThan(0);
  expect(made.product_identity.compiled_prompt).toContain("the GREEN variant");
  expect(made.product_identity.compiled_prompt).toContain("A mum takes ten minutes for herself while the kids do homework.");
  await expect(next(page)).toBeEnabled({ timeout: 30_000 });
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
  // Ideas written before for the same question are shown at once, and then there is nothing to press.
  await report.getByRole("button", { name: "Write directions" }).click({ timeout: 3_000 }).catch(() => {});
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
    for (const step of ["scenario", "choices", "prompt", "previews"]) {
      if (step === "prompt") { await fakeWriter(page); await writePrompt(page); await page.evaluate(() => window.scrollTo(0, 0)); }
      await page.goto(`/videos?step=${step}`);
      if (step === "choices") { await page.getByText("More options").click(); await page.evaluate(() => window.scrollTo(0, 0)); }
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
      if (process.env.SHOTS && step !== "previews") {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(200);
        await page.screenshot({ path: `${process.env.SHOTS}/${step}-${width}-end.png` });
      }
    }
  });
}
