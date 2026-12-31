import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { COOKIE_NAME, createToken, type Role } from "../src/app/lib/session";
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
      look: "A plain gray tee.", prompt: `Summary number ${asked.length}. A quiet moment at home.`, reviewed: true, checks,
      beats: names.map((name, i) => ({ name, shows: `Picture ${i + 1} of answer ${asked.length}.`, caption: i === 5 ? "Find your bounce" : "Step on", says: "Start small", camera: "still", seconds: seconds[i], ...(body.mode === "check" ? body.beats[i] : {}) })),
    } });
  });
  return asked;
}
/** The server making previews: one more is ready each time it is asked. Returns what was asked for. */
async function fakePreviews(page: Page, wrong: number[] = []) {
  const asked: { id: string; only: number[]; keep: { n: number; url: string }[]; beats: { shows: string }[]; choices: { color: string } }[] = [];
  const pictures = ["living", "office", "bedroom", "deck", "cosy"];
  let looked = 0;
  const answer = () => {
    const a = asked.at(-1)!, done = looked >= a.only.length;
    return {
      id: a.id, status: done ? "done" : "running", together: { ok: true, note: "" },
      shots: [...a.keep.map(k => ({ n: k.n, state: "ready", url: k.url, score: null, ok: true, note: "" })),
        ...a.only.map((n, i) => ({ n, state: i < looked ? "ready" : i === looked ? "making" : "waiting", url: i < looked ? `/brand/scenarios/${pictures[n - 1]}.webp?${asked.length}` : null, score: 86, ok: asked.length > 1 || !wrong.includes(n), note: asked.length === 1 && wrong.includes(n) ? "One foot is off the mat." : "" }))],
    };
  };
  await page.route("**/api/bot/admin/studio/videos/previews", r => { asked.push(r.request().postDataJSON()); looked = 0; return r.fulfill({ status: 202, json: answer() }); });
  await page.route("**/api/bot/admin/studio/videos/previews/*", r => { looked++; return r.fulfill({ json: answer() }); });
  return asked;
}
const box = (page: Page) => page.getByLabel("Your prompt"), summary = (page: Page) => page.getByRole("region", { name: "Summary" });
/** Changes the text of one part of the prompt: 1 is the hook, 2 to 5 the middle, 6 the outro. */
async function changePart(page: Page, n: number, change: (part: string) => string) {
  await expect(box(page)).toHaveValue(/^HOOK/);
  const text = await box(page).inputValue(), parts = text.split(/(\n{2,})/); // the gaps stay where they were
  parts[(n - 1) * 2] = change(parts[(n - 1) * 2]!);
  await box(page).fill(parts.join(""));
}
const onScreen = (words: string) => (part: string) => part.replace(/On screen: .*/, `On screen: ${words}`);
const weSee = (words: string) => (part: string) => part.split("\n").map((l, i, all) => (i === (/^(HOOK|MIDDLE|OUTRO)/.test(all[0]!) ? 1 : 0) ? words : l)).join("\n");
/** From an open Video Studio with a scenario to a written prompt. */
async function writePrompt(page: Page) {
  // A saved video gets its own address with its first save.
  if (page.url().includes("/videos/")) await expect(page).toHaveURL(/\/videos\/[0-9a-f-]{36}/);
  await page.goto(`${new URL(page.url()).pathname}?step=prompt`);
  await page.getByRole("button", { name: "Write my prompt" }).click();
  await expect(page.getByRole("button", { name: "Show me 6 previews" })).toBeEnabled();
}
const line = (label: string, usd: number) => ({ label, usd });
/** The price, by model. */
const fakeQuote = (page: Page) => page.route("**/api/bot/admin/studio/videos/quote?*", r => r.fulfill({ json: { default: "kling-4.5", models: [
  { model: "kling-4.5", label: "Best quality", hint: "Each shot is made as a cheap draft first.", length: 15, shots: 4, seconds: 13, stills: 0, lines: [line("Drafts to check first", 0.64), line("4 moving shots, 13 seconds", 2.56), line("Checks against the real product", 0.6), line("Voice", 0.02), line("Music", 0.04)], estimate_usd: 3.86, max_usd: 4.5, refused: null },
  { model: "kling-3.0-pro", label: "Lower cost", hint: "Straight to the final shot.", length: 15, shots: 4, seconds: 13, stills: 0, lines: [line("4 moving shots, 13 seconds", 1.25), line("Voice", 0.02)], estimate_usd: 1.71, max_usd: 2.1, refused: null },
] } }));
const plus = (page: Page) => page.getByRole("button", { name: /^Create your own/ });
const SCRIPT = "She steps on, bounces softly for ten minutes, and breathes out.";
/** A background, with a script first where there is none: every video needs one. */
async function pick(page: Page, name: string) {
  const script = page.locator("#scn-script");
  await expect(script).toBeEnabled();
  if (!await script.inputValue()) await script.fill(SCRIPT);
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
}
/** The plus, the words, and Generate. */
async function describeOwn(page: Page, text: string) {
  await plus(page).click();
  const dialog = page.getByRole("dialog", { name: "Create your own background" });
  await dialog.getByLabel("Describe the place").fill(text);
  await dialog.getByRole("button", { name: "Generate" }).click();
  await expect(dialog).toHaveCount(0);
}
/** The server making the picture of a person's own scenario. Returns what was asked for. */
async function fakePictures(page: Page) {
  const asked: { id: string; idea: string; color: string; who: object }[] = [];
  const pictures = ["living", "office", "cosy", "deck", "fresh", "bedroom"];
  // Each is finished at the first look after it was asked for. A background has no product in it to check.
  const answer = (id: string, done: boolean) => ({ id, status: done ? "done" : "running", shots: [{ n: 1, url: done ? `/brand/scenarios/${pictures[asked.findIndex(a => a.id === id) % 6]}.webp` : null, score: null, ok: null, note: "" }] });
  await page.route("**/api/bot/admin/studio/videos/scenario", r => { asked.push(r.request().postDataJSON()); return r.fulfill({ status: 202, json: answer(asked.at(-1)!.id, false) }); });
  await page.route("**/api/bot/admin/studio/videos/scenario/*", r => r.fulfill({ json: answer(r.request().url().split("/").at(-1)!, true) }));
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

test("the cards and the panel move together, and the address keeps the place", async ({ page }) => {
  await signIn(page);
  // Before the first page: the menu reads ahead, and an answer from the real API would be kept.
  await fakeApi(page, { batches: false, research: false });
  await page.goto("/dashboard");
  await fakeWriter(page);
  await page.getByRole("link", { name: "Video Studio" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Video Studio" })).toBeVisible();
  await expect(page.locator(".vs-step")).toHaveCount(6); // where nothing is saved there is no thumbnail
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Your script and its scenario");

  // Nothing else opens until there is a scenario, not even from a link.
  await expect(next(page)).toBeDisabled();
  await expect(page.locator(".vs-step").nth(3)).toBeDisabled();
  await page.goto("/videos?step=prompt");
  await expect(page).toHaveURL(/step=scenario/);
  await pick(page, "Outdoors");
  await expect(page.getByRole("button", { name: /^Outdoors/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".vs-note")).toHaveText("Chosen: Outdoors");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Your script and its scenario");

  await page.getByRole("button", { name: "Next: Choices" }).click();
  await expect(page).toHaveURL(/step=choices/);
  await expect(page.getByRole("heading", { level: 2 })).toBeFocused();

  // The previews need a prompt, and going back to the choices keeps it.
  await expect(page.locator(".vs-step").nth(3)).toBeDisabled();
  await page.getByRole("button", { name: "Write my prompt" }).click();
  await expect(page.getByRole("button", { name: "Show me 6 previews" })).toBeEnabled();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: "Next: Prompt" })).toBeEnabled();

  await page.locator(".vs-step").nth(3).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("See your previews and approve");
  await expect(page.locator(".vs-steps [aria-current=step]")).toContainText("Previews");
  await expect(page.locator(".vs-steps .is-done")).toHaveCount(3);
  await page.reload();
  await expect(page.locator(".vs-steps .is-current")).toContainText("Previews");
  await page.goBack();
  await expect(page.locator(".vs-steps .is-current")).toContainText("Choices");
});

test("the video can speak the script, as a voice-over or by the person in it", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await page.route("**/api/bot/admin/studio/videos/voices", r => r.fulfill({ json: { voice: true, music: false, in_video: true, voices: [{ choice: "warm_female", name: "Warm, female", sample: null }] } }));
  const asked: { choices: { speaker?: string } }[] = [];
  await page.route("**/api/bot/admin/studio/videos/prompt", r => { asked.push(r.request().postDataJSON()); return r.fulfill({ status: 500, json: { error: "x" } }); });
  await page.goto("/videos");
  await pick(page, "Outdoors"); await next(page).click();
  const says = page.getByRole("group", { name: "Who says the script" }), voice = page.getByRole("group", { name: "Voice", exact: true });
  await expect(says.getByRole("button", { name: "Voice-over" })).toHaveAttribute("aria-pressed", "true");
  await says.getByRole("button", { name: "The person in the video" }).click();
  await expect(page.getByText(/their lips match your script/)).toBeVisible();
  // The button that was just let go is still fading to its own colour.
  await expect.poll(() => accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/speaker.png`, fullPage: true });
  // Nobody to say it, or nothing to say.
  await voice.getByRole("button", { name: "No voice" }).click(); await expect(says).toHaveCount(0);
  await voice.getByRole("button", { name: "Calm, female" }).click(); await expect(says.getByRole("button", { name: "The person in the video" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("group", { name: "Who is in it" }).getByRole("button", { name: /^No one/ }).click(); await expect(says).toHaveCount(0);
});

test("scenarios and people can be named, favourited and removed, and it is saved", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await fakePictures(page);
  // A server that keeps what it is told.
  const team = new Map<string, Record<string, unknown>>(); let people = PEOPLE.map(p => ({ ...p, favorite: false })), down = true;
  await page.route("**/api/bot/admin/studio/avatars", r => r.fulfill({ json: { avatars: people, suggestions: [] } }));
  await page.route("**/api/bot/admin/studio/avatars/*", r => {
    const id = r.request().url().split("/").at(-1)!;
    if (r.request().method() === "DELETE") { people = people.filter(p => p.id !== id); return r.fulfill({ json: { ok: true } }); }
    people = people.map(p => (p.id === id ? { ...p, ...r.request().postDataJSON() } : p));
    return r.fulfill({ json: { avatar: people.find(p => p.id === id) } });
  });
  await page.route("**/api/bot/admin/studio/videos/scenarios", r => {
    if (r.request().method() === "GET") return r.fulfill({ json: { scenarios: [...team.values()] } });
    // Like the real one: the same picture twice is still one.
    const b = r.request().postDataJSON(), had = [...team.values()].find(t => (t.own as { url: string } | undefined)?.url === b.own.url), scenario = had ?? { favorite: false, hidden: false, ...b }; team.set(scenario.id as string, scenario);
    return r.fulfill({ status: 201, json: { scenario } });
  });
  await page.route("**/api/bot/admin/studio/videos/scenarios/*", r => {
    if (down) return r.fulfill({ status: 500, json: { error: "The database did not answer" } });
    const id = r.request().url().split("/").at(-1)!, scenario = { id, title: null, favorite: false, hidden: false, ...team.get(id), ...r.request().postDataJSON() }; team.set(id, scenario);
    return r.fulfill({ json: { scenario } });
  });
  const tiles = page.locator(".vs-tile > .scn-scene strong"), dialog = page.getByRole("dialog");
  await page.goto("/videos");

  // Not saved is said, and nothing looks changed.
  await page.getByRole("button", { name: "Favourite: Outdoors" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tiles.first()).toHaveText("Living room");
  down = false;

  await page.getByRole("button", { name: "Favourite: Outdoors" }).click();
  await expect(tiles.first()).toHaveText("Outdoors");
  await page.getByRole("button", { name: "Rename Outdoors" }).click();
  await dialog.getByLabel("Name").fill("Garden");
  expect(await accessibilityProblems(page, ".modal")).toEqual([]);
  await dialog.getByRole("button", { name: "Save name" }).click();
  await pick(page, "Garden");
  await expect(page.locator(".vs-note")).toHaveText("Chosen: Garden");
  await page.getByRole("button", { name: "Delete Work break" }).click();
  await expect(dialog).toHaveAccessibleName("Delete Work break?");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(tiles).toHaveCount(6);
  await page.getByRole("button", { name: "Delete Work break" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(tiles).toHaveCount(5);
  await page.reload();
  await expect(tiles).toHaveCount(5);
  await expect(tiles.first()).toHaveText("Garden");
  await page.getByText("Deleted scenarios (1)").click();
  await page.getByRole("button", { name: "Bring back Work break" }).click();
  await expect(tiles).toHaveCount(6);

  // The person's own scenario becomes one of the list, and can be picked again.
  await describeOwn(page, "Mountains, clouds and a dog on the grass");
  await expect(tiles).toHaveCount(7, { timeout: 20_000 });
  await expect.poll(() => [...team.values()].filter(t => t.own).length).toBe(1);
  // Before the page has the new list: its star goes to the one the server saved.
  await page.getByRole("button", { name: /^Favourite: Mountains/ }).click();
  await expect(page.getByRole("button", { name: /^Favourite: Mountains/ })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(tiles).toHaveCount(7);
  await page.getByRole("button", { name: /^Garden/ }).click();
  await page.getByRole("button", { name: /^Mountains, clouds/ }).click();
  await expect(page.locator(".vs-note")).toHaveText("Chosen: Mountains, clouds and a dog on");
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/tiles-scenario.png`, fullPage: true });

  // Changing it: new words and a new picture in its place, also after a reload.
  const mine = [...team.values()].find(t => t.own)!.id as string, words = dialog.getByLabel("Describe the place");
  await page.getByRole("button", { name: /^Change Mountains/ }).click();
  await expect(words).toHaveValue("Mountains, clouds and a dog on the grass");
  await expect(dialog.getByRole("button", { name: "Make the new picture" })).toBeDisabled();
  expect(await accessibilityProblems(page, ".modal")).toEqual([]);
  await words.fill("A quiet beach at sunrise"); await dialog.getByRole("button", { name: "Make the new picture" }).click();
  await expect(page.getByRole("button", { name: /^A quiet beach at sunrise/ })).toBeVisible({ timeout: 20_000 });
  await expect(tiles).toHaveCount(7);
  await expect(page.locator(".vs-note")).toHaveText("Chosen: A quiet beach at sunrise");
  expect(team.get(mine)).toMatchObject({ title: "A quiet beach at sunrise", favorite: true, own: { idea: "A quiet beach at sunrise" } });
  await page.reload();
  await expect(tiles).toHaveCount(7);
  // A ready-made one stays as it is, and the change is a new one.
  await page.getByRole("button", { name: "Change Calm morning" }).click();
  await expect(words).toHaveValue("A quiet bedroom corner in pale morning light");
  await words.fill("A bedroom with plants"); await dialog.getByRole("button", { name: "Make the new picture" }).click();
  await expect(tiles).toHaveCount(8, { timeout: 20_000 });
  await expect(page.getByRole("button", { name: /^Calm morning/ })).toBeVisible();

  await next(page).click();
  const who = page.getByRole("group", { name: "Who is in it" });
  await who.getByRole("button", { name: "Favourite: Avatar 2" }).click();
  await expect(who.locator(".vs-tile").first()).toContainText("Avatar 2");
  await who.getByRole("button", { name: "Rename Avatar 2" }).click();
  await dialog.getByLabel("Name").fill("Tom");
  await page.keyboard.press("Enter");
  await expect(who.getByRole("button", { name: "Tom", exact: true })).toBeVisible();
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/tiles-people.png` });
  await who.getByRole("button", { name: "Delete Maya" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await page.reload();
  await expect(who.locator(".vs-tile")).toHaveCount(1);
  await expect(who.locator(".vs-tile")).toContainText("Tom");
});

test("the API really keeps a scenario's star and name, and a person's", async ({ page }) => {
  test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  await signIn(page);
  await page.goto("/videos/new");
  const star = page.getByRole("button", { name: /^Favourite: Cosy/ }), dialog = page.getByRole("dialog"), was = await star.getAttribute("aria-pressed");
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", was === "true" ? "false" : "true");
  await page.getByRole("button", { name: /^Rename Cosy/ }).click();
  await dialog.getByLabel("Name").fill("Cosy night"); await dialog.getByRole("button", { name: "Save name" }).click();
  await page.reload();
  await expect(page.locator(".scn-scene", { hasText: "Cosy night" })).toBeVisible();
  await expect(star).toHaveAttribute("aria-pressed", was === "true" ? "false" : "true");
  await page.getByRole("button", { name: "Delete Cosy night" }).click(); await dialog.getByRole("button", { name: "Delete" }).click();
  await page.getByText(/^Deleted scenarios/).click();
  await page.getByRole("button", { name: "Bring back Cosy night" }).click();
  await expect(page.locator(".scn-scene", { hasText: "Cosy night" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the plus makes a scenario from your own words, and then waits for the next one", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const asked = await fakePictures(page);
  const saved: Record<string, unknown>[] = [];
  await page.route("**/api/bot/admin/studio/videos/scenarios", r => {
    if (r.request().method() === "GET") return r.fulfill({ json: { scenarios: saved } });
    const scenario = { favorite: false, hidden: false, ...r.request().postDataJSON() }; saved.unshift(scenario);
    return r.fulfill({ status: 201, json: { scenario } });
  });
  await page.goto("/videos");
  const note = page.locator(".vs-note"), dialog = page.getByRole("dialog", { name: "Create your own background" }), box = dialog.getByLabel("Describe the place");
  await expect(way(page, "Describe your own")).toHaveCount(0);
  await expect(way(page, "Competitor analysis")).toContainText("Not turned on for this server yet.");
  await pick(page, "Living room");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/own-plus.png` });

  // Closing without Generate changes nothing and pays for nothing.
  await plus(page).click();
  await expect(box).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Generate" })).toBeDisabled();
  await box.fill("a mum takes ten minutes for herself");
  expect(await accessibilityProblems(page, ".modal-box")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/own-dialog.png` });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.getByRole("button", { name: "Discard changes" }).click();
  await expect(note).toHaveText("Chosen: Living room");
  expect(asked).toHaveLength(0);

  await describeOwn(page, "a mum takes ten minutes for herself");
  const making = page.locator(".scn-new.is-making");
  await expect(making).toContainText("a mum takes ten minutes for herself");
  await expect(plus(page)).toBeEnabled();
  await expect(note).toHaveText("Your background is being made");
  await expect(next(page)).toBeDisabled();
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/own-making.png` });
  const mum = page.getByRole("button", { name: /^a mum takes ten/ }), dad = page.getByRole("button", { name: /^a dad takes ten/ });
  await expect(mum).toHaveAttribute("aria-pressed", "true");
  await expect(making).toHaveCount(0);
  await expect(note).toHaveText("Chosen: a mum takes ten minutes for");
  const tile = page.locator(".vs-tile", { has: mum });
  await tile.getByRole("button", { name: /full size$/ }).click();
  await expect(page.locator(".lightbox img")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".lightbox")).toHaveCount(0);
  expect(asked[0]).toMatchObject({ idea: "a mum takes ten minutes for herself", color: "green", who: { kind: "saved", id: "1" } });
  await expect.poll(() => saved.length).toBe(1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/own-made.png` });
  await page.reload();
  await expect(mum).toHaveCount(1);
  await expect(mum).toHaveAttribute("aria-pressed", "true");

  // The next one starts empty. What is chosen while it is made stays chosen.
  await plus(page).click();
  await expect(box).toHaveValue("");
  await page.keyboard.press("Escape");
  await describeOwn(page, "a dad takes ten minutes for himself");
  await mum.click();
  await expect(dad).toBeVisible();
  await expect(mum).toHaveAttribute("aria-pressed", "true");
  await expect(next(page)).toBeEnabled();
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);

  // Two side by side, each with a tile of its own until it is there.
  await describeOwn(page, "a quiet library"); await describeOwn(page, "a sunny gym");
  await expect(making).toHaveCount(2);
  await expect(making).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole("button", { name: /^a quiet library/ })).toBeVisible(); await expect(page.getByRole("button", { name: /^a sunny gym/ })).toHaveAttribute("aria-pressed", "true");

  // It is only the place, so another colour asks for nothing.
  await next(page).click();
  await expect(page.locator(".chs-own")).toContainText("carried forward");
  await page.getByRole("group", { name: "Bungee colour" }).getByRole("button", { name: "blue" }).click();
  await expect(page.locator(".chs-own").getByRole("button")).toHaveCount(0);
  expect(asked).toHaveLength(4);
});

test("a conversation, a story and a logo each ask for what they need", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const pictures = await fakePictures(page), asked: Record<string, unknown>[] = [];
  await page.route("**/api/bot/admin/studio/videos/scenarios", r => r.fulfill({ status: r.request().method() === "GET" ? 200 : 201, json: r.request().method() === "GET" ? { scenarios: [] } : { scenario: { favorite: false, hidden: false, ...r.request().postDataJSON() } } }));
  await page.route("**/api/bot/admin/studio/videos/script", r => { asked.push(r.request().postDataJSON()); return r.fulfill({ json: { script: "A doctor's office.\nDoctor: How are the stairs?\nSam: Slow.\nAt home, a month later." } }); });
  await page.route("**/api/bot/admin/studio/videos/places", r => { asked.push(r.request().postDataJSON()); return r.fulfill({ json: { places: ["A small doctor's office", "A living room in the morning"] } }); });
  await page.goto("/videos");
  const kinds = page.getByRole("group", { name: "Kind of video" }), box = page.locator("#scn-script"), note = page.locator(".vs-note");
  await expect(note).toHaveText("Add your script to continue"); await expect(next(page)).toBeDisabled();
  await kinds.getByRole("button", { name: /^Conversation/ }).click();
  await page.getByRole("group", { name: "How many people talk" }).getByRole("button", { name: "Three" }).click();
  await kinds.getByRole("button", { name: /^Story/ }).click();
  await box.fill("a man with a stiff knee sees a doctor");
  await page.getByRole("button", { name: "Write it for me" }).click();
  await expect(box).toHaveValue(/Doctor: How are the stairs/);
  expect(asked[0]).toMatchObject({ kind: "story", idea: "a man with a stiff knee sees a doctor", length: 15 });
  await expect(page.getByText("About 5 spoken words.")).toBeVisible();
  // The script alone is enough to go on. Its places can be made too, side by side.
  await expect(note).toHaveText("Chosen: The place in your script"); await expect(next(page)).toBeEnabled();
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kinds.png`, fullPage: true });
  await page.getByRole("button", { name: "Make it from my script" }).click();
  await expect(page.locator(".scn-new.is-making")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^A small doctor/ })).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: /^A living room in the/ })).toBeVisible();
  expect(pictures.map(p => p.idea)).toEqual(["A small doctor's office", "A living room in the morning"]);
  const sent: { scenario: { more?: unknown[] }; choices: Record<string, unknown> }[] = [];
  await page.route("**/api/bot/admin/studio/videos/prompt", r => { sent.push(r.request().postDataJSON()); return r.fulfill({ status: 500, json: { error: "x" } }); });
  await next(page).click();
  await expect(page.getByRole("group", { name: "Who says the script" })).toHaveCount(0);
  await page.getByRole("button", { name: "Write my prompt" }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ choices: { kind: "story" }, scenario: { kind: "own", text: "A small doctor's office", more: [{ text: "A living room in the morning" }] } }); expect(sent[0]!.choices).not.toHaveProperty("places");
  // A logo has no script and nobody in it.
  await page.goto("/videos?step=scenario");
  await kinds.getByRole("button", { name: /^Logo animation/ }).click();
  await expect(box).toHaveCount(0); await expect(next(page)).toBeEnabled();
  await next(page).click();
  await expect(page.getByRole("group", { name: "Voice" })).toHaveCount(0); await expect(page.getByRole("group", { name: "Who is in it" })).toHaveCount(0);
  for (const width of [390, 1440]) { await page.goto("/videos?step=scenario"); await page.setViewportSize({ width, height: 900 }); expect(await sidewaysScroll(page), `${width}`).toEqual([]); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kinds-${width}.png`, fullPage: true }); }
});

test("the script is needed, goes into the prompt, and gets the time it takes", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const asked = await fakeWriter(page);
  await page.goto("/videos");
  const box = page.getByRole("textbox", { name: "Your script" }), section = page.locator(".scn-script");
  await box.fill("Kettle's on. You have two minutes. Bounce them.");
  await expect(section).toContainText("About 8 spoken words. The video is 15 seconds.");
  await pick(page, "Outdoors");
  await expect(next(page)).toBeEnabled();
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/script.png`, fullPage: true });
  await page.reload();
  await expect(box).toHaveValue("Kettle's on. You have two minutes. Bounce them.");
  await writePrompt(page);
  expect(asked[0]).toMatchObject({ mode: "write", scenario: { kind: "scene", id: "deck" }, choices: { script: "Kettle's on. You have two minutes. Bounce them." } });
  await expect(page.getByRole("list", { name: "Written from" })).toContainText("Your script");
  // A change asks for new words. The scenario can change under the same script.
  await page.goto("/videos?step=scenario");
  await box.fill(`${"word ".repeat(60)}`);
  await expect(section).toContainText("About 60 spoken words. The video is 30 seconds.");
  await pick(page, "Living room");
  await page.goto("/videos?step=prompt");
  await expect(page.locator(".pr .notice-brand")).toContainText("You changed the scenario, colour, length and script in step 1 after this was written.");
  await page.goto("/videos?step=scenario");
  await box.fill("");
  await expect(section).toContainText("Type a few words about your idea");
  // The words that were written stay usable.
  await expect(next(page)).toBeEnabled();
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
  await page.locator("#scn-script").fill(SCRIPT);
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
  await pick(page, "Outdoors");
  await next(page).click();
  const group = (name: string) => page.getByRole("group", { name, exact: true }), note = page.locator(".vs-note"), go = page.getByRole("button", { name: "Write my prompt" });
  await expect(note).toHaveText("Outdoors. Red, Maya, 15 seconds, Reels and TikTok, warm female");
  await expect(go).toBeEnabled();

  await group("Bungee colour").getByRole("button", { name: "blue" }).click();
  await expect(page.getByRole("slider", { name: /^Angle of the rebounder/ })).toHaveAttribute("aria-valuetext", /^Front/);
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
  await pick(page, "Living room");
  await next(page).click();
  await expect(note).toContainText("Living room. Blue");
  const asked = await fakeWriter(page);
  await go.click();
  await expect(page).toHaveURL(/step=prompt/);
  await expect(box(page)).toHaveValue(/Picture 1 of answer 1\./);
  await expect(summary(page)).toContainText("Summary number 1");
  // Ids, and the words a person typed. Nothing is written twice for one press.
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ mode: "write", scenario: { kind: "scene", id: "living" }, choices: { color: "blue", who: { kind: "animal", text: "a white rabbit" }, length: 30, light: "golden", offer: "20% off" } });
});

test("the prompt and script can be edited, added to, undone and written again", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const asked = await fakeWriter(page);
  await page.goto("/videos");
  await pick(page, "Outdoors");
  // Opening the step from a link writes nothing by itself.
  await page.goto("/videos?step=prompt");
  await expect(page.getByRole("button", { name: "Write my prompt" })).toBeVisible();
  expect(asked).toHaveLength(0);
  await writePrompt(page);
  const text = box(page), note = page.locator(".vs-note"), go = page.getByRole("button", { name: "Show me 6 previews" });
  const checks = page.getByRole("region", { name: "Quick checks" }), first = await text.inputValue();
  await expect(note).toHaveText("Ready for the previews");
  // Checks that passed say nothing.
  await expect(checks).toHaveCount(0);
  // One text in three parts, and a short summary beside it.
  expect(first.match(/^(HOOK|MIDDLE|OUTRO), .*$/gm)).toEqual(["HOOK, 0 to 3 seconds", "MIDDLE, 3 to 13 seconds", "OUTRO, 13 to 15 seconds"]);
  for (let n = 1; n <= 5; n++) expect(first).toContain(`Picture ${n} of answer 1.`);
  expect(first).toContain("Same throughout: A plain gray tee.");
  await expect(summary(page)).toContainText("Summary number 1. A quiet moment at home.");
  await expect(page.getByText("Product locked")).toHaveCount(0);
  await expect(page.getByText("What we see")).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/prompt.png`, fullPage: true });

  // The three headings are bold, and stand exactly behind the ones that are typed: a bold layer of the same size as the box, with the same lines.
  await expect(page.locator(".pr-text b")).toHaveText([/^HOOK/, /^MIDDLE/, /^OUTRO/]);
  const layers = await page.locator(".pr-text > .input").evaluateAll(els => els.map(el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, s.font, s.letterSpacing, s.padding, s.borderWidth, s.whiteSpace, s.overflowWrap].join(" "); }));
  expect(layers[0]).toBe(layers[1]);
  expect(await text.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);

  // A wish has to be worked in. It can be let go of, too.
  await page.getByRole("button", { name: "+ More energy" }).click();
  await expect(text).toHaveValue(/Also: More energy\.$/);
  await expect(page.getByRole("button", { name: "+ More energy" })).toHaveCount(0);
  await expect(note).toHaveText("Update the prompt to continue");
  await expect(go).toBeDisabled();
  await page.waitForTimeout(300); // colours finish changing
  expect(await accessibilityProblems(page, ".pr")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/prompt-wish.png`, fullPage: true });
  await page.getByRole("button", { name: "Discard this change" }).click();
  await expect(text).toHaveValue(first);
  await expect(go).toBeEnabled();
  await page.getByRole("button", { name: "+ More energy" }).click();
  const mine = await text.inputValue();
  // It is still there after a refresh.
  await page.reload();
  await expect(text).toHaveValue(mine);
  await page.getByRole("button", { name: "Update the prompt" }).click();
  await expect(text).toHaveValue(/Picture 1 of answer 2\./);
  await expect(text).not.toHaveValue(/Also:/);
  await expect(summary(page)).toContainText("Summary number 2");
  expect(asked[1]).toMatchObject({ mode: "script", prompt: mine });

  // A line that is changed goes straight into its part: counted at once, and no longer shown as checked.
  await changePart(page, 2, p => p.replace("Start small", "one two three four five six seven eight nine"));
  // Nine words in three seconds are quick, and still fine.
  await expect(page.getByRole("list", { name: "Too long" })).toHaveCount(0);
  await expect(checks).toContainText("Not checked since the last change.");
  await expect(summary(page)).toContainText("From before your last changes.");
  await expect(go).toBeEnabled();
  await page.getByRole("button", { name: "Check the words" }).click();
  await expect(checks).toHaveCount(0);
  expect((asked[2] as { beats: { says: string }[] }).beats.map(b => b.says)).toEqual(["Start small", "one two three four five six seven eight nine", "Start small", "Start small", "Start small", "Start small"]);
  await expect(summary(page)).toContainText("Summary number 3");
  await expect(summary(page)).not.toContainText("From before");
  await expect(text).toHaveValue(/Spoken: one two/);

  await page.reload();
  await expect(text).toHaveValue(/Spoken: one two/);
  // The script at the bottom is the same words, and changes them from there too, one letter at a time.
  const script = page.getByRole("textbox", { name: "Your script" });
  await expect(script).toHaveValue("Start small\none two three four five six seven eight nine\nStart small\nStart small\nStart small\nStart small");
  await script.press("ControlOrMeta+a");
  await script.pressSequentially("Kettle is on.\nTwo minutes.");
  await expect(script).toHaveValue("Kettle is on.\nTwo minutes.");
  await expect(text).toHaveValue(/^HOOK[^]*Spoken: Kettle is on\.\n[^]*Spoken: Two minutes\.\n/);
  expect((await text.inputValue()).match(/^Spoken: .*$/gm)).toHaveLength(2);
  await expect(page.getByRole("list", { name: "Too long" })).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/script.png`, fullPage: true });
  // Undo goes back to Claude's own words.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(text).toHaveValue(first);
  await page.getByRole("button", { name: "Write it again" }).click();
  await expect(text).toHaveValue(/Picture 1 of answer 4\./);
  expect(asked[3]).toMatchObject({ mode: "write", prompt: "Summary number 1. A quiet moment at home." });
});

test("what is missing from the script is said and put back, and a check alone does not put it back", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const asked = await fakeWriter(page, [{ id: "length", ok: true, note: "" }, { id: "script", ok: false, note: "In your script, but not in the prompt: a small tree." }]);
  await page.goto("/videos");
  await pick(page, "Outdoors");
  await writePrompt(page);
  const checks = page.getByRole("region", { name: "Quick checks" });
  await expect(checks).toContainText("Follows your script: In your script, but not in the prompt: a small tree.");
  // The person may have taken it out themselves, so a check says it and changes nothing.
  await changePart(page, 2, onScreen("Mine"));
  await checks.getByRole("button", { name: "Check the words" }).click();
  await expect(checks).toContainText("a small tree");
  await page.waitForTimeout(600);
  expect(asked.map(a => a.mode)).toEqual(["write", "check"]);
  await checks.getByRole("button", { name: "Fix it for me" }).click();
  await expect.poll(() => asked.at(-1)).toMatchObject({ mode: "script", fix: "In your script, but not in the prompt: a small tree." });
});

test("a background that is not where the script plays is said, and is no mistake", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await fakeWriter(page, [{ id: "script", ok: true, note: "Your script plays somewhere else than the background you chose, so the place in your script is used: a living room." }]);
  await page.goto("/videos");
  await pick(page, "Outdoors");
  await writePrompt(page);
  const checks = page.getByRole("region", { name: "Quick checks" });
  await expect(checks).toContainText("the place in your script is used: a living room");
  await expect(checks.getByRole("button")).toHaveCount(0);
  await expect(page.locator(".vs-note")).toHaveText("Ready for the previews");
});

test("a choice changed later keeps the person's words and says what no longer matches", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const asked = await fakeWriter(page, [{ id: "length", ok: true, note: "" }, { id: "voice", ok: false, note: "Part 2 is pushy." }, { id: "claims", ok: null, note: "Not reviewed." }]);
  await page.goto("/videos");
  await pick(page, "Outdoors");
  await writePrompt(page);
  await expect(page.locator(".vs-note")).toHaveText("Ready, but one check needs a look");
  await expect(page.locator(".pr-checks")).toContainText("Middle paragraph 1 is pushy.");
  await expect(page.locator(".pr-checks")).toContainText("Not checked since the last change.");

  await changePart(page, 2, weSee("My own words."));
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("group", { name: "Bungee colour" }).getByRole("button", { name: "blue" }).click();
  await page.getByRole("group", { name: "Length" }).getByRole("button", { name: "30 s" }).click();
  await page.getByRole("button", { name: "Next: Prompt" }).click();
  await expect(page.locator(".pr .notice")).toContainText("You changed the colour and length after this was written. Your own words were kept");
  await expect(box(page)).toHaveValue(/\nMy own words\.\n/);
  await expect(page.locator(".vs-note")).toHaveText("The length changed. Write it again to continue");
  expect(asked).toHaveLength(1);
});

test("six previews are made once, one can be marked and made again, and the rest stay", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await fakeQuote(page);
  await fakeWriter(page);
  const asked = await fakePreviews(page, [4]);
  await page.goto("/videos");
  await pick(page, "Outdoors");
  await writePrompt(page);
  await page.getByRole("button", { name: "Show me 6 previews" }).click();
  const note = page.locator(".vs-note"), yes = page.getByRole("button", { name: /^Yes, approve/ }), image = (n: number) => page.getByRole("listitem", { name: new RegExp(`^Image ${n},`) });
  await expect(note).toHaveText("Making your previews");
  await expect(yes).toHaveCount(0);
  await expect(image(1)).toContainText("Being made");
  // Refreshing the page finds the work again and starts nothing new.
  await page.reload();
  await expect(image(5).locator("img")).toBeVisible({ timeout: 40_000 });
  await expect(note).toHaveText("Approve it to go on", { timeout: 10_000 });
  await expect(yes).toBeVisible();
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ only: [1, 2, 3, 4, 5], keep: [], choices: { color: "red" }, scenario: { kind: "scene", id: "deck" } });
  await expect(image(6)).toContainText("Find your bounce");

  await expect(image(4)).toContainText("One foot is off the mat.");
  await page.getByRole("button", { name: "Something is wrong with image 4" }).click();
  await expect(note).toHaveText("1 marked");
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/previews-marked.png`, fullPage: true });
  await image(4).getByRole("button", { name: "Make it again" }).click();
  await expect(note).toHaveText("Approve it to go on", { timeout: 20_000 });
  expect(asked[1]!.only).toEqual([4]);
  expect(asked[1]!.keep.map(k => k.n)).toEqual([1, 2, 3, 5]);
  await expect(image(4)).not.toContainText("One foot");

  // Another script makes all of them new, by itself on the way there, and the old ones leave the screen at once.
  await page.getByRole("button", { name: "Back" }).click();
  await changePart(page, 2, p => weSee("Another moment by the window.")(onScreen("New words")(p)));
  await page.getByRole("button", { name: "Show me 6 previews" }).click();
  await expect(note).toHaveText("Making your previews");
  await expect(image(5).locator("img")).toHaveCount(0);
  await expect(yes).toHaveCount(0);
  await expect(image(2)).toContainText("New words");
  await expect(yes).toBeVisible({ timeout: 40_000 });
  expect(asked[2]).toMatchObject({ only: [1, 2, 3, 4, 5], keep: [], look: "A plain gray tee." });
  expect(asked[2]!.beats[1]!.shows).toBe("Another moment by the window.");
});

test("previews and backgrounds are not given up while their request is still on its way", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await fakeQuote(page); await fakeWriter(page);
  // A slow line: the server hears of the work four seconds after the press, and until then knows nothing about it.
  const known = new Set<string>(); let early = 0;
  for (const [what, shots] of [["previews", [1, 2, 3, 4, 5]], ["scenario", [1]]] as const) {
    const answer = (id: string) => ({ id, status: "running", together: { ok: null, note: "" }, shots: shots.map(n => ({ n, state: "making", url: null, score: null, ok: null, note: "" })) });
    await page.route(`**/api/bot/admin/studio/videos/${what}`, async r => { const { id } = r.request().postDataJSON(); await new Promise(f => setTimeout(f, 4000)); known.add(id); await r.fulfill({ status: 202, json: answer(id) }); });
    await page.route(`**/api/bot/admin/studio/videos/${what}/*`, r => { const id = r.request().url().split("/").at(-1)!; if (known.has(id)) return r.fulfill({ json: answer(id) }); early++; return r.fulfill({ status: 404, json: { error: "x", code: "job_not_found" } }); });
  }
  await page.goto("/videos");
  await describeOwn(page, "a quiet library");
  await expect.poll(() => known.size, { timeout: 10_000 }).toBe(1);
  await expect(page.locator(".scn-new.is-making")).toHaveCount(1);
  await page.reload(); await pick(page, "Outdoors");
  await writePrompt(page);
  await page.getByRole("button", { name: "Show me 6 previews" }).click();
  await expect.poll(() => known.size, { timeout: 10_000 }).toBe(2);
  await page.waitForTimeout(1000);
  await expect(page.locator(".vs-note")).toHaveText("Making your previews");
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(page.locator(".pv").getByRole("alert")).toHaveCount(0);
  expect(early).toBe(0);
});

test("a no asks three questions, a second one gets three other ways, and only what was marked is made again", async ({ page }) => {
  test.setTimeout(150_000);
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  const wrote = await fakeWriter(page), asked = await fakePreviews(page);
  await fakeQuote(page);
  const said: Record<string, any>[] = [];
  const names = ["Hook", "First bounce", "Soft landing", "The room", "The feeling", "End card"], seconds = [3, 3, 2, 3, 2, 2];
  await page.route("**/api/bot/admin/studio/videos/reject", r => {
    const b = r.request().postDataJSON(); said.push(b);
    return r.fulfill({ json: { prompt: "A warmer evening.", look: b.look, reviewed: true, checks: [], beats: names.map((name, i) => ({ ...b.beats[i], name, seconds: seconds[i], ...(b.answers.images.includes(i + 1) ? { shows: "Warm lamps are on." } : {}) })) } });
  });
  await page.route("**/api/bot/admin/studio/videos/directions", r => { said.push(r.request().postDataJSON()); return r.fulfill({ json: { directions: [1, 2, 3].map(n => ({ title: `Way ${n}`, what: `We see something else first, number ${n}. Then it goes on another way.` })) } }); });
  await page.goto("/videos");
  await pick(page, "Outdoors");
  await writePrompt(page);
  await page.getByRole("button", { name: "Show me 6 previews" }).click();
  const note = page.locator(".vs-note"), yes = page.getByRole("button", { name: /^Yes, approve/ });
  await expect(yes).toBeVisible({ timeout: 40_000 });
  await page.getByRole("button", { name: "Something is wrong with image 2" }).click();
  // A label and the model, and no price, no player and no green anywhere.
  await expect(page.getByRole("group", { name: "How it is made" }).getByRole("button")).toHaveText(["Best qualityKling 4.5", "Lower costKling 3.0 Pro"]);
  await page.getByRole("button", { name: /^Lower cost/ }).click();
  await expect(page.getByRole("button", { name: /^Lower cost/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".vs")).not.toContainText("$");
  await expect(page.locator(".pv-play, .vs .badge-ok, .vs .notice-ok")).toHaveCount(0);
  const card = (await page.locator(".pv-six .pv-end").boundingBox())!, photo = (await page.locator(".pv-six .pv-end-photo").boundingBox())!;
  expect(photo.width).toBeGreaterThan(card.width * 0.7);
  // Without saving there is nowhere to keep an approval, and the video step stays shut.
  await expect(yes).toBeDisabled();
  await expect(page.getByRole("button", { name: "Next: Video" })).toBeDisabled();
  await page.waitForTimeout(600); // the cards finish growing
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);

  // The image that was marked is chosen already, and stays the same thing as the mark.
  await page.getByRole("button", { name: "No, something is not right" }).click();
  await expect(page.getByRole("button", { name: "2. First bounce" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "4. The room" }).click();
  await expect(page.getByRole("button", { name: "Something is wrong with image 4" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Something is wrong with image 4" }).click();
  await expect(page.getByRole("button", { name: "4. The room" })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "The light or mood" }).click();
  await page.getByRole("button", { name: "Warmer" }).click();
  await page.getByLabel("Or say it in your own words").fill("like early evening");
  await page.waitForTimeout(400); // the chips finish changing colour
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/decision-no.png`, fullPage: true });
  await page.getByRole("button", { name: "Make 1 new preview" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toBeFocused();
  await expect(note).toHaveText("Approve it to go on", { timeout: 20_000 });
  expect(said[0]!.answers).toEqual({ wrong: ["light"], instead: ["warmer"], note: "like early evening", images: [2] });
  expect(asked[1]).toMatchObject({ only: [2], fix: "Not right: the light or mood. Wanted instead: warmer. like early evening" });
  expect(asked[1]!.keep.map(k => k.n)).toEqual([1, 3, 4, 5]);
  // Only what was made again says so, and nothing else.
  await expect(page.locator(".pv-flag.is-new")).toHaveCount(1);
  await expect(page.getByRole("listitem", { name: /^Image 2,/ })).toContainText("New");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/previews-new.png`, fullPage: true });

  // Twice in a row: something else is offered.
  await page.getByRole("button", { name: "No, something is not right" }).click();
  await expect(page.getByText("None chosen, so all five are made again.")).toBeVisible();
  await page.getByRole("button", { name: "The story" }).click();
  await page.getByRole("button", { name: "Show me three other ways" }).click();
  await expect(page.getByRole("heading", { name: "Three other ways to tell it" })).toBeVisible();
  expect(said[1]!.rejected.map((x: any) => x.wrong)).toEqual([["light"], ["story"]]);
  expect(asked).toHaveLength(2);
  await page.waitForTimeout(400);
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/decision-ways.png`, fullPage: true });
  await page.getByRole("button", { name: /^Way 2/ }).click();
  await expect(note).toHaveText("Approve it to go on", { timeout: 40_000 });
  expect(wrote.at(-1)).toMatchObject({ mode: "write", direction: "Way 2. We see something else first, number 2. Then it goes on another way." });
  expect(asked[2]!.only).toEqual([1, 2, 3, 4, 5]);
  // A new way of telling it starts the count again.
  await page.getByRole("button", { name: "No, something is not right" }).click();
  await expect(page.getByRole("button", { name: "Make 5 new previews" })).toBeVisible();

  // Somebody else: not until one is chosen, and then in every image.
  await page.getByRole("button", { name: "2. First bounce" }).click();
  await page.getByRole("button", { name: "A different person" }).click();
  const go = page.getByRole("button", { name: "Make 5 new previews" });
  await expect(go).toBeDisabled();
  await page.getByRole("group", { name: "Who is in it" }).getByRole("button", { name: "Avatar 2", exact: true }).click();
  await page.waitForTimeout(400);
  expect(await accessibilityProblems(page, ".vs")).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/decision-person.png`, fullPage: true });
  await go.click();
  await expect(note).toHaveText("Approve it to go on", { timeout: 40_000 });
  expect(said[2]).toMatchObject({ choices: { who: { kind: "saved", id: "2" } }, answers: { instead: ["other"], images: [] } });
  expect(asked[3]).toMatchObject({ only: [1, 2, 3, 4, 5], keep: [], choices: { who: { kind: "saved", id: "2" } } });
  expect(asked[3]).not.toHaveProperty("fix");
  await expect(page.locator(".pv-flag.is-new")).toHaveCount(5);
});

test("a restarted server is explained, and what was finished stays", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await fakeWriter(page);
  await fakePreviews(page);
  await page.goto("/videos");
  await pick(page, "Outdoors");
  await writePrompt(page);
  await page.getByRole("button", { name: "Show me 6 previews" }).click();
  await expect(page.getByRole("listitem", { name: /^Image 1,/ }).locator("img")).toBeVisible({ timeout: 15_000 });
  await page.route("**/api/bot/admin/studio/videos/previews/*", r => r.fulfill({ status: 404, json: { error: "gone", code: "job_not_found" } }));
  await expect(page.locator(".pv").getByRole("alert")).toContainText("The server restarted", { timeout: 10_000 });
  await expect(page.locator(".pv .notice-brand")).toContainText("missing");
  await expect(page.getByRole("listitem", { name: /^Image 1,/ }).locator("img")).toBeVisible();
});

test("the API really makes the previews, with the first one shown to the rest", async ({ page }) => {
  test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  test.setTimeout(150_000);
  await signIn(page, "previewer");
  await page.goto("/videos/new");
  await pick(page, "Outdoors");
  await writePrompt(page);
  await changePart(page, 4, weSee("Waist down: an odd bounce."));
  await page.getByRole("button", { name: "Show me 6 previews" }).click();
  await expect(page.locator(".vs-note")).toHaveText("Approve it to go on", { timeout: 120_000 });
  await expect(page.locator(".pv-six img[alt]:not([alt=''])")).toHaveCount(5);
  // It was made once more, is still odd, and says so.
  await expect(page.getByRole("listitem", { name: /^Image 4,/ })).toContainText("One foot is off the mat.");
  // Four whole views: the first with the background that was picked, three with the first as their scene. And the one that was typed as a close view, cut from the first, twice.
  const sent = await (await page.request.post(`${process.env.E2E_SANDBOX}/sandbox/sql`, { headers: { "content-type": "text/plain" }, data: "select compiled_prompt like '%SCENE REFERENCE%' scene, compiled_prompt like '%closer view%' closer from generated_assets order by created_at desc limit 6" })).json() as { scene: boolean; closer: boolean }[];
  expect([sent.filter(x => x.scene).length, sent.filter(x => x.closer).length]).toEqual([4, 2]);
});

test("a server without prompt writing says so", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await page.route("**/api/bot/admin/studio/videos/prompt", r => r.fulfill({ status: 404, json: { error: "Not found" } }));
  await page.goto("/videos");
  await pick(page, "Outdoors");
  await page.goto("/videos?step=prompt");
  await page.getByRole("button", { name: "Write my prompt" }).click();
  await expect(page.locator(".pr").getByRole("alert")).toContainText("Writing prompts is not turned on for this server yet.");
  await expect(page.getByRole("button", { name: "Write my prompt" })).toBeEnabled();
});

test("the API really writes, updates and checks", async ({ page }) => {
  test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  await signIn(page);
  await page.goto("/videos/new");
  await pick(page, "Outdoors");
  await writePrompt(page);
  await expect(summary(page)).toContainText("a backyard deck in golden evening light");
  await expect(box(page)).toHaveValue(/^HOOK[^]*\nMIDDLE[^]*\nOUTRO[^]*On screen: Find your bounce/);
  await expect(box(page)).not.toHaveValue(/The whole scene:/);
  await page.getByRole("button", { name: "+ Keep it calm" }).click();
  await page.getByRole("button", { name: "Update the prompt" }).click();
  await expect(page.locator(".vs-note")).toHaveText("Ready for the previews");
  await expect(box(page)).not.toHaveValue(/Also:/);
  // The rules in the API find what was typed, whatever the reviewer says.
  await changePart(page, 2, onScreen("Burn 300 calories"));
  await page.getByRole("button", { name: "Check the words" }).click();
  // And it is put right by itself, with a way back.
  await expect(box(page)).not.toHaveValue(/Burn 300/, { timeout: 20_000 });
  await expect(page.locator(".pr-checks")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(box(page)).toHaveValue(/Burn 300/);
  await expect(page.locator(".pr-checks")).toContainText("Middle paragraph 1 makes a claim we cannot support");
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
  await pick(page, "Outdoors");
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
  await expect(page.getByRole("button", { name: "Nora", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".vs-note")).toContainText("Nora");
});

test("a picture that fails says so, and nothing is lost", async ({ page }) => {
  await signIn(page);
  await fakeApi(page, { batches: false, research: false });
  await fakePictures(page);
  await page.route("**/api/bot/admin/studio/videos/scenario", r => r.fulfill({ status: 500, json: { error: "The image service is busy." } }));
  await page.goto("/videos");
  await describeOwn(page, "a mum rests");
  await expect(page.locator(".scn").getByRole("alert")).toContainText("The image service is busy.");
  await expect(plus(page)).toContainText("Create your own");
  await plus(page).click();
  await expect(page.getByLabel("Describe the place")).toHaveValue("a mum rests");
  await page.keyboard.press("Escape");
  await expect(next(page)).toBeDisabled();
});

test("the API really makes the picture that is asked for", async ({ page }) => {
  test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  await signIn(page);
  await page.goto("/videos/new");
  await describeOwn(page, "a mum takes ten minutes for herself while the kids do homework");
  await expect(page.locator(".vs-bar [role=status]")).toContainText("Saved", { timeout: 15_000 });
  // Closing the page while it is made loses nothing, and pays for nothing twice.
  await page.goto("/videos");
  await page.getByRole("link", { name: /^A mum takes|^a mum takes/ }).first().click();
  await expect(page.locator(".scn-on").first()).toBeVisible({ timeout: 30_000 });
  await page.locator("#scn-script").fill(SCRIPT);
  const sql = async (text: string) => (await page.request.post(`${process.env.E2E_SANDBOX}/sandbox/sql`, { headers: { "content-type": "text/plain" }, data: text })).json();
  const [made] = await sql("select compiled_prompt p from generated_assets where prompt like '%mum takes ten minutes%' order by created_at desc limit 1") as { p: string }[];
  // Only the place, without the product.
  for (const part of ["a mum takes ten minutes for herself while the kids do homework.", "nobody is in the picture"]) expect(made!.p).toContain(part);
  expect(made!.p).not.toContain("GREEN");
  expect(await sql("select kind, status from studio_video_jobs order by created_at desc limit 1")).toEqual([{ kind: "scenario", status: "done" }]);
  await expect(next(page)).toBeEnabled({ timeout: 30_000 });
});

test("competitor research gives one idea", async ({ page }) => {
  test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox");
  test.setTimeout(120_000);
  await page.route("https://www.instagram.com/**", r => r.fulfill({ contentType: "text/html", body: "A post" }));
  await signIn(page, "researcher");
  await page.goto("/videos/new");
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
  await page.locator("#scn-script").fill(SCRIPT);
  await expect(report).toHaveCount(0);
  await expect(mine).toContainText("Chosen");
  await expect(next(page)).toBeEnabled();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/scenario-chosen.png`, fullPage: true });
});

for (const [width, height] of [[1440, 900], [1200, 800], [768, 1024], [390, 844]] as const) {
  test(`fits and is accessible at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await signIn(page);
    await fakeApi(page, { batches: false, research: true });
    await page.route("**/api/bot/admin/studio/research/latest", r => r.fulfill({ json: { active: null, run: null, failed: null, usual: { seconds: 300 }, ready: true, missing: [], brands: [] } }));
    await page.goto("/videos");
    await pick(page, "Living room");
    const sizes: number[] = [];
    await fakeQuote(page);
    for (const step of ["scenario", "choices", "prompt", "previews"]) {
      if (step === "prompt") { await fakeWriter(page); await writePrompt(page); await page.evaluate(() => window.scrollTo(0, 0)); }
      if (step === "previews") {
        await fakePreviews(page, [2]);
        await page.goto("/videos?step=previews");
        await page.getByRole("button", { name: "Make my previews" }).click();
        await expect(page.locator(".vs-note")).toHaveText("Approve it to go on", { timeout: 40_000 });
      }
      await page.goto(`/videos?step=${step}`);
      if (step === "choices") { await page.getByText("More options").click(); await page.evaluate(() => window.scrollTo(0, 0)); }
      const open = page.locator(".vs-steps .is-current");
      await expect(open).toBeInViewport();
      // One line at every width, and it leaves the room to the step itself.
      expect((await page.locator(".vs-steps").boundingBox())!.height).toBeLessThan(50);
      const box = (await open.locator(".vs-step").boundingBox())!;
      sizes.push(Math.round(box.height));
      expect(await sidewaysScroll(page)).toEqual([]);
      // On a laptop or wider all eight names show, and none is cut.
      if (width >= 1200) {
        expect(await page.locator(".vs-steps").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
        expect(await page.locator(".vs-step strong").evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent))).toEqual([]);
      }
      // What has scrolled behind the bar at the bottom is not too small, only out of view.
      const bar = (position: string) => page.locator(".vs-panel > footer").evaluate((e, p) => { e.style.position = p; }, position);
      await bar("static"); expect(await accessibilityProblems(page, ".vs")).toEqual([]); await bar("");
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${step}-${width}.png` });
      if (process.env.SHOTS) {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(200);
        await page.screenshot({ path: `${process.env.SHOTS}/${step}-${width}-end.png` });
      }
    }
    // The line of steps keeps its height from step to step.
    expect(new Set(sizes).size, sizes.join(", ")).toBe(1);
  });
}

// ── Videos saved on the server ───────────────────────────────────────────────

test.describe("saved videos", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(() => { test.skip(!process.env.E2E_SANDBOX, "Only when E2E_SANDBOX names the API sandbox"); });
  const sql = async (page: Page, text: string) => (await page.request.post(`${process.env.E2E_SANDBOX}/sandbox/sql`, { headers: { "content-type": "text/plain" }, data: text })).json();
  const saved = (page: Page) => expect(page.locator(".vs-bar [role=status]")).toContainText("Saved", { timeout: 15_000 });
  const fresh = async (page: Page, id = "saver") => { await signIn(page, id); await sql(page, "truncate studio_videos, studio_video_jobs, studio_video_spend cascade"); };
  const row = (page: Page, name: string | RegExp) => page.getByRole("list", { name: "Videos" }).getByRole("listitem", { name });

  test("a new video is saved as it is made, and opens for somebody else in another browser", async ({ page, browser }) => {
    await fresh(page);
    await page.goto("/videos");
    await expect(page.getByText("No videos yet")).toBeVisible();
    await page.getByRole("link", { name: "New video" }).first().click();
    // Looking is not making: nothing reaches the list until something is chosen.
    await expect(page.locator(".vs-bar")).toContainText("Not saved yet");
    expect(await sql(page, "select id from studio_videos")).toHaveLength(0);
    await pick(page, "Outdoors");
    await saved(page);
    await expect(page).toHaveURL(/\/videos\/[0-9a-f-]{36}/);
    await page.getByLabel("Video name").fill("Evening on the deck");
    await next(page).click();
    await page.getByRole("group", { name: "Bungee colour" }).getByRole("button", { name: "blue" }).click();
    await page.getByRole("button", { name: "Write my prompt" }).click();
    await expect(summary(page)).toContainText("backyard deck");
    await changePart(page, 2, weSee("My own words."));
    await saved(page);
    expect(await sql(page, "select by, in_use from studio_video_prompts order by position")).toEqual([{ by: "claude", in_use: true }, { by: "person", in_use: true }]);

    const other = await (await browser.newContext()).newPage();
    await signIn(other, "colleague");
    await other.goto("/videos");
    await expect(row(other, "Evening on the deck")).toContainText("saver");
    await expect(row(other, "Evening on the deck")).toContainText("Previews");
    expect(await accessibilityProblems(other, ".bl")).toEqual([]);
    if (process.env.SHOTS) await other.screenshot({ path: `${process.env.SHOTS}/videos-list.png` });
    await other.getByRole("link", { name: "Evening on the deck" }).click();
    await other.getByRole("button", { name: "Back" }).click();
    await expect(box(other)).toHaveValue(/\nMy own words\.\n/);
    // A change that still waits is saved too.
    await other.getByRole("button", { name: "+ Keep it calm" }).click();
    await saved(other);
    await page.reload();
    await expect(box(page)).toHaveValue(/Also: Keep it calm\.$/);
    await other.context().close();
  });

  test("an approval is kept, covers exactly what is there, and is asked for again after a change", async ({ page, browser }) => {
    test.setTimeout(150_000);
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    await writePrompt(page);
    await page.getByRole("button", { name: "Show me 6 previews" }).click();
    await expect(page.getByRole("button", { name: "Yes, approve" })).toBeEnabled({ timeout: 90_000 });
    const yes = page.getByRole("button", { name: "Yes, approve" }), closed = page.getByRole("button", { name: "Next: Video" }), video = page.getByRole("button", { name: "Make my video" });
    await expect(closed).toBeDisabled();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/decision-price.png`, fullPage: true });
    await yes.click();
    await expect(page.locator(".dc-ask")).toContainText("Approved by saver");
    await expect(video).toBeEnabled();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/decision-approved.png`, fullPage: true });
    expect(await sql(page, "select model, shots, seconds, approved_by, cardinality(preview_ids) n, revoked_at from studio_video_approvals")).toEqual([{ model: "kling-4.5", shots: 1, seconds: 15, approved_by: "saver", n: 5, revoked_at: null }]);

    // A colleague sees it, and a changed word on screen undoes it for both.
    const other = await (await browser.newContext()).newPage();
    await signIn(other, "colleague");
    await other.goto(page.url());
    await expect(other.locator(".dc-ask")).toContainText("Approved by saver");
    await other.goto(page.url().replace("step=previews", "step=prompt"));
    await changePart(other, 2, onScreen("New words"));
    await saved(other);
    await expect(other.locator(".vs-step").nth(4)).toBeDisabled();
    await page.reload();
    await expect(page.locator(".dc-ask")).toContainText("Something was changed after saver approved this video");
    await expect(closed).toBeDisabled();
    await yes.click();
    await expect(page.locator(".dc-ask")).toContainText("Approved by saver");
    await page.getByRole("button", { name: "Take the approval back" }).click();
    await expect(yes).toBeVisible();
    await expect(closed).toBeDisabled();
    await other.context().close();
  });

  test("an approved video is made while the page is closed, asks when it is not right, and is never paid for twice", async ({ page, browser }) => {
    test.setTimeout(240_000);
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    await writePrompt(page);
    // The sandbox's reviewer fails a video with this word in it, every time.
    await changePart(page, 5, weSee("Chest up: a wobbly smile."));
    await page.getByRole("button", { name: "Show me 6 previews" }).click();
    await expect(page.getByRole("button", { name: "Yes, approve" })).toBeEnabled({ timeout: 90_000 });
    await page.getByRole("button", { name: "Yes, approve" }).click();
    await expect(page.locator(".dc-ask")).toContainText("Approved by");
    expect(await sql(page, "select id from studio_video_makes")).toEqual([]);
    await page.getByRole("button", { name: "Make my video" }).click();
    await expect(page).toHaveURL(/step=video/);
    await expect(page.locator(".mk [role=status]").first()).toContainText("This takes several minutes");
    // Refreshing or leaving while it is made asks first, and never with the browser's own question.
    expect(await page.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })))).toBe(true);
    await page.keyboard.press("F5");
    const refresh = page.getByRole("dialog", { name: "Refresh this page?" });
    await expect(refresh).toContainText("Your video is still being generated.");
    await refresh.getByRole("button", { name: "Stay on page" }).click();
    await expect(refresh).toHaveCount(0);
    await expect(page.getByRole("list", { name: "Your video" }).getByRole("listitem")).toHaveCount(1);
    const url = page.url();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/video-making.png`, fullPage: true });
    await page.goto("/dashboard");
    await expect.poll(async () => (await sql(page, "select status from studio_video_makes"))[0].status, { timeout: 90_000 }).toBe("paused");

    // A colleague answers. The clip is there to be watched first, through a link that ends.
    const other = await (await browser.newContext()).newPage();
    await signIn(other, "colleague");
    await other.goto(url);
    const shot = other.getByRole("listitem", { name: "Your full video" });
    await expect(shot).toContainText("The front legs join at 1.4 seconds.");
    await expect(shot.locator("video")).toHaveAttribute("src", /\/object\/sign\/studio-videos\//);
    await expect.poll(() => shot.locator("video").evaluate(v => (v as HTMLVideoElement).videoWidth), { timeout: 10_000 }).toBeGreaterThan(0);
    await expect(other.locator(".vs-note")).toHaveText("Your video needs your answer");
    await expect(other.locator(".mk")).not.toContainText(/\$|paid|price|cost|free/i);
    await other.waitForTimeout(600); // the cards finish growing
    expect(await accessibilityProblems(other, ".vs")).toEqual([]);
    if (process.env.SHOTS) await other.screenshot({ path: `${process.env.SHOTS}/video-asking.png`, fullPage: true });
    await other.setViewportSize({ width: 390, height: 844 });
    expect(await sidewaysScroll(other)).toEqual([]);
    if (process.env.SHOTS) await other.screenshot({ path: `${process.env.SHOTS}/video-390.png`, fullPage: true });
    await other.setViewportSize({ width: 1440, height: 900 });
    await shot.getByRole("button", { name: "Use it as it is" }).click();
    await expect(other.locator(".vs-note")).toHaveText("Your video is ready", { timeout: 60_000 });
    // The file itself plays, with a voice and music in it.
    const whole = other.getByRole("region", { name: "Your complete video" }), film = whole.locator("video");
    // The last look was done and found nothing, so it says nothing. No price and no green box either.
    await expect.poll(async () => (await sql(other, "select review->>'score' n from studio_video_makes"))[0].n, { timeout: 60_000 }).toBe("87");
    await expect(whole.getByRole("group", { name: "Final check" })).toHaveCount(0);
    await expect(other.locator(".mk")).not.toContainText(/\$|paid|price|cost|free/i);
    await expect(other.locator(".mk .notice-ok, .mk .badge-ok")).toHaveCount(0);
    await expect(film).toHaveCount(1);
    // It has a voice and music, and nothing on the page asks for a file.
    expect((await sql(other, "select sound->'voice'->>'state' v, sound->'music'->>'state' m from studio_video_makes"))[0]).toEqual({ v: "ready", m: "ready" });
    await expect(other.locator(".mk input[type=file]")).toHaveCount(0);
    await expect(other.locator(".mk")).not.toContainText(/recording|music|voice/i);
    await film.evaluate(v => { (v as HTMLVideoElement).muted = true; return (v as HTMLVideoElement).play(); });
    await expect.poll(() => film.evaluate(v => (v as HTMLVideoElement & { webkitAudioDecodedByteCount: number }).webkitAudioDecodedByteCount), { timeout: 10_000 }).toBeGreaterThan(0);
    await film.evaluate(v => (v as HTMLVideoElement).pause());
    const down = other.waitForEvent("download");
    await whole.getByRole("button", { name: "Download MP4" }).click();
    expect((await down).suggestedFilename()).toBe("leaps-and-rebounds-outdoors.mp4");
    expect(fs.readFileSync(await (await down).path()).subarray(4, 8).toString()).toBe("ftyp");
    // The list says so too, and opens it there. The editor gives the same video as long as nothing is changed.
    await other.getByRole("link", { name: "All videos" }).click();
    await expect(other.getByRole("listitem", { name: "Outdoors" })).toContainText("Video ready");
    await other.getByRole("link", { name: "Outdoors" }).click();
    await expect(other).toHaveURL(/step=video/);
    await other.getByRole("button", { name: "Next: Edit" }).click();
    const same = other.waitForEvent("download");
    await other.getByRole("button", { name: "Download MP4" }).click({ timeout: 30_000 });
    await same;
    expect(await sql(other, "select id from studio_video_exports")).toEqual([]);
    await other.goto(url);
    await expect(film).toHaveCount(1, { timeout: 30_000 });

    await other.waitForTimeout(400);
    if (process.env.SHOTS) await whole.screenshot({ path: `${process.env.SHOTS}/video-sound.png` });
    expect(await accessibilityProblems(other, ".vs")).toEqual([]);
    // One video to watch, and no list of clips.
    await expect(other.locator(".mk video")).toHaveCount(1);
    await expect(other.locator(".mk-list")).toHaveCount(0);
    if (process.env.SHOTS) await other.screenshot({ path: `${process.env.SHOTS}/video-done.png`, fullPage: true });
    // A draft and one more try of it, then one final.
    expect(await sql(page, "select kind, count(*)::int n, bool_and(status = 'done') ok from studio_video_requests group by 1 order by 1")).toEqual([{ kind: "draft", n: 2, ok: true }, { kind: "final", n: 1, ok: true }]);
    await other.context().close();
  });

  test("making can be stopped and gone on with, and a change asks for a new yes", async ({ page }) => {
    test.setTimeout(240_000);
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    await writePrompt(page);
    await page.getByRole("button", { name: "Show me 6 previews" }).click();
    await expect(page.getByRole("button", { name: "Yes, approve" })).toBeEnabled({ timeout: 90_000 });
    await page.getByRole("button", { name: "Yes, approve" }).click();
    await page.getByRole("button", { name: "Make my video" }).click();
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.locator(".vs-note")).toHaveText("Stopped", { timeout: 40_000 });
    const asked = async () => (await sql(page, "select count(*)::int n from studio_video_requests"))[0].n as number;
    const before = await asked();
    expect(before).toBeLessThan(2);
    await page.getByRole("button", { name: "Go on" }).click();
    await expect(page.locator(".vs-note")).toHaveText("Your video is ready", { timeout: 90_000 });
    expect((await sql(page, "select count(*)::int n from studio_video_requests where status = 'done'"))[0].n).toBe(2);

    // While there is no file yet, the video itself plays, then the end card.
    await page.route("**/api/bot/admin/studio/videos/*/make", async r => { const res = await r.fetch(), json = await res.json(); await r.fulfill({ response: res, json: { ...json, make: { ...json.make, cut: null } } }); });
    await page.reload();
    const whole = page.getByRole("region", { name: "Your complete video" });
    await expect(whole.locator("video")).toHaveCount(1);
    const showing = () => whole.locator(".pv-layer[data-on]").evaluate(l => (l.querySelector("video") ? "clip" : l.querySelector(".pv-end") ? "end" : "image"));
    await whole.getByRole("button", { name: "Play preview" }).click();
    await expect.poll(() => whole.locator(".pv-layer[data-on] video").evaluate(v => (v as HTMLVideoElement).currentTime), { timeout: 10_000 }).toBeGreaterThan(0.5);
    const move = whole.getByLabel("Move through the preview");
    for (const [t, kind] of [["7", "clip"], ["9", "clip"], ["14", "end"], ["1", "clip"]] as const) { await move.fill(t); await expect.poll(showing).toBe(kind); }
    await expect.poll(() => whole.locator(".pv-layer[data-on] video").evaluate(v => [(v as HTMLVideoElement).paused, Math.round((v as HTMLVideoElement).currentTime * 10) / 10])).toEqual([true, 1]);
    await page.unroute("**/api/bot/admin/studio/videos/*/make");

    // Other words on screen: a new yes, and no new video.
    const total = await asked();
    await page.goto(page.url().replace("step=video", "step=prompt"));
    await changePart(page, 2, onScreen("New words"));
    await saved(page);
    await page.goto(page.url().replace("step=prompt", "step=video"));
    await expect(page.locator(".mk")).toContainText("Something was changed after this video was approved");
    await page.getByRole("button", { name: "Open Previews" }).click();
    await page.getByRole("button", { name: "Yes, approve" }).click();
    await page.getByRole("button", { name: "Make my video" }).click();
    await expect(page.locator(".vs-note")).toHaveText("Your video is ready", { timeout: 30_000 });
    expect(await asked()).toBe(total);
  });

  test("the finished video opens in the editor, is changed, and the file is what was seen there", async ({ page, browser }) => {
    test.setTimeout(300_000);
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    await writePrompt(page);
    await page.getByRole("button", { name: "Show me 6 previews" }).click();
    await expect(page.getByRole("button", { name: "Yes, approve" })).toBeEnabled({ timeout: 90_000 });
    await page.getByRole("button", { name: "Yes, approve" }).click();
    await page.getByRole("button", { name: "Make my video" }).click();
    const on = page.getByRole("button", { name: "Next: Edit" });
    await expect(on).toBeDisabled();
    await expect(page.locator(".vs-note")).toHaveText("Your video is ready", { timeout: 120_000 });
    await on.click();
    await expect(page).toHaveURL(/step=edit/);
    // The video speaks by itself, so its voice is one piece.
    const track = (p: Page, name: string) => p.getByRole("group", { name: `${name} track` }).getByRole("button"), time = page.locator(".ve-time");
    await expect(time).toContainText("/ 0:15.0", { timeout: 30_000 });
    for (const [name, n] of [["Video", 2], ["Text", 5], ["Voice", 1], ["Music", 1]] as const) await expect(track(page, name)).toHaveCount(n);
    await expect(track(page, "Video").last()).toHaveAccessibleName(/^End card/);
    expect(await sql(page, "select * from studio_video_edits")).toEqual([]); // looking changes nothing

    // Other words, and a shorter and nearer picture.
    await track(page, "Text").first().click();
    await page.getByRole("textbox", { name: "Words" }).fill("Made for evenings");
    await page.getByRole("group", { name: "Style" }).getByRole("button", { name: "Box" }).click();
    await track(page, "Video").first().click();
    await page.getByLabel("Length").fill("12"); await page.keyboard.press("Enter");
    await expect(time).toContainText("/ 0:14.0");
    await page.getByLabel(/^Nearer/).fill("1.5");
    // Cropped from two sides, to a shape of its own. The file is compared with it below.
    await page.getByRole("tab", { name: "Crop" }).click();
    await page.getByRole("button", { name: "Right side" }).focus(); for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
    await page.getByRole("button", { name: "Top side" }).focus(); for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowDown");
    await expect(page.getByText("Custom, from 9:16")).toBeVisible();
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.locator(".ve-saved")).toHaveText("Saved", { timeout: 10_000 });
    expect((await sql(page, "select version > 0 ok, updated_by from studio_video_edits"))[0]).toEqual({ ok: true, updated_by: "saver" });
    await page.waitForTimeout(500);
    expect(await accessibilityProblems(page, ".vs")).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/edit.png`, fullPage: true });

    // A file of one's own goes straight to the storage and is ready to be used.
    await page.getByLabel("Video and image files").setInputFiles("e2e/fixtures/two.mp4");
    await expect(track(page, "Video")).toHaveCount(3, { timeout: 30_000 });
    await page.keyboard.press("ControlOrMeta+z");
    await expect(track(page, "Video")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Add two.mp4" })).toBeVisible();
    await expect(page.locator(".ve-saved")).toHaveText("Saved", { timeout: 10_000 });

    const spent = (await sql(page, "select sum(usd)::float n from studio_video_spend"))[0].n;
    // Straight on after a change that is not saved yet: it is in the file, which downloads by itself once it is made.
    await track(page, "Text").first().click();
    await page.getByRole("textbox", { name: "Words" }).fill("Made for late evenings");
    let down = page.waitForEvent("download", { timeout: 120_000 });
    await page.getByRole("button", { name: "Download MP4" }).click();
    // The file is on its way: refreshing asks here as well.
    await page.keyboard.press("F5");
    await page.getByRole("dialog", { name: "Refresh this page?" }).getByRole("button", { name: "Stay on page" }).click();
    await expect(page.locator(".ed-foot")).toContainText("Making your video");
    const got = await down;
    expect(got.suggestedFilename()).toBe("leaps-and-rebounds-outdoors.mp4");
    await expect(page.locator(".ed-foot")).toContainText("Your video was downloaded.");
    expect((await sql(page, "select project::text like '%Made for late evenings%' ok, seconds::float s from studio_video_exports"))).toEqual([{ ok: true, s: 14 }]);
    // Pressed again, the same file comes at once.
    down = page.waitForEvent("download", { timeout: 10_000 });
    await page.getByRole("button", { name: "Download MP4" }).click();
    await down;
    expect(await sql(page, "select count(*)::int n from studio_video_exports")).toEqual([{ n: 1 }]);
    expect(await accessibilityProblems(page, ".vs")).toEqual([]);
    await expect(page.locator(".ve-saved")).toHaveText("Saved", { timeout: 10_000 });
    const side = await page.context().newPage(), bytes = fs.readFileSync(await got.path()).toString("base64");
    await side.setViewportSize({ width: 1440, height: 900 });
    await side.setContent(`<video muted style="height:460px" src="data:video/mp4;base64,${bytes}"></video>`);
    const film = side.locator("video");
    await expect.poll(() => film.evaluate(v => (v as HTMLVideoElement).readyState)).toBeGreaterThan(1);
    await page.bringToFront();
    expect((await sql(page, "select sum(usd)::float n from studio_video_spend"))[0].n).toBe(spent);

    // The file and the editor show the same picture at the same moment: words, crop, slow move and end card.
    // The bar at the bottom stays on the screen, and the corners are rounded: neither is in the picture.
    for (const p of [page, side]) await p.addStyleTag({ content: ".vs-panel > footer { position: static !important; } .mk-film video { border-radius: 0 !important; }" });
    const sharp = (await import("sharp")).default, small = (b: Buffer) => sharp(b).resize(90, 160, { fit: "fill" }).removeAlpha().raw().toBuffer();
    for (const at of [0.8, 3.2, 6, 9.5, 13]) {
      await page.keyboard.press("Escape");
      const ruler = page.getByRole("slider", { name: "Time" });
      await ruler.focus(); await page.keyboard.press("Home");
      for (let i = 0; i < Math.floor(at); i++) await page.keyboard.press("Shift+ArrowRight");
      for (let i = 0; i < Math.round(at % 1 * 30); i++) await page.keyboard.press("ArrowRight");
      await side.bringToFront();
      await film.evaluate((v, t) => new Promise<void>(done => { const el = v as HTMLVideoElement; el.controls = false; el.addEventListener("seeked", () => done(), { once: true }); el.currentTime = t + 0.01; }), at);
      await page.waitForTimeout(700);
      await side.bringToFront();
      const made = await film.screenshot();
      await page.bringToFront();
      const seen = await page.locator(".ve-frame").screenshot(), [x, y] = await Promise.all([small(seen), small(made)]);
      let far = 0; for (let i = 0; i < x.length; i++) far += Math.abs(x[i]! - y[i]!);
      if (process.env.SHOTS) { fs.writeFileSync(`${process.env.SHOTS}/same-${at}-editor.png`, seen); fs.writeFileSync(`${process.env.SHOTS}/same-${at}-file.png`, made); }
      // Chrome on a Mac shows the middle tones of a video a little lighter than a picture. The file itself has the right color.
      expect(far / x.length, `at ${at} seconds`).toBeLessThan(11);
    }
    await page.reload();
    await expect(time).toContainText("/ 0:14.0", { timeout: 30_000 });
    await side.close();

    // A colleague changes it as well. Neither writes over the other.
    const other = await (await browser.newContext()).newPage();
    await signIn(other, "colleague");
    await other.goto(page.url());
    await expect(track(other, "Text").first()).toHaveAccessibleName(/^Made for late evenings/, { timeout: 30_000 });
    await track(other, "Text").nth(1).click(); await other.keyboard.press("Delete");
    await expect(other.locator(".ve-saved")).toHaveText("Saved", { timeout: 10_000 });
    await track(page, "Text").nth(2).click(); await page.keyboard.press("Delete");
    await expect(page.locator(".ed")).toContainText("Somebody else changed this edit.", { timeout: 10_000 });
    await page.getByRole("button", { name: "Load theirs" }).click();
    await expect(track(page, "Text")).toHaveCount(4);
    // From the beginning again, and nothing of the video itself was touched.
    await page.getByRole("button", { name: "Begin again" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Begin again" }).click();
    await expect(time).toContainText("/ 0:15.0");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await sidewaysScroll(page)).toEqual([]);
    expect((await sql(page, "select studio_video_approval(id)->>'holds' h from studio_videos"))[0].h).toBe("true");
    await other.context().close();
  });

  test("a thumbnail is optional, is made better and seen before it is downloaded, and never keeps the video waiting", async ({ page }) => {
    test.setTimeout(300_000);
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    await writePrompt(page);
    await page.getByRole("button", { name: "Show me 6 previews" }).click();
    await expect(page.getByRole("button", { name: "Yes, approve" })).toBeEnabled({ timeout: 90_000 });
    await page.getByRole("button", { name: "Yes, approve" }).click();
    await page.getByRole("button", { name: "Make my video" }).click();
    await expect(page.locator(".vs-note")).toHaveText("Your video is ready", { timeout: 120_000 });
    await page.getByRole("button", { name: "Next: Edit" }).click();
    await expect(page.locator(".ve-time")).toContainText("/ 0:15.0", { timeout: 30_000 });
    // Changed and left at once: the thumbnail still waits for that save.
    await page.getByRole("group", { name: "Text track" }).getByRole("button").first().click();
    await page.getByRole("textbox", { name: "Words" }).fill("Saved on the way out");
    await page.getByRole("button", { name: "Next: Thumbnail" }).click();
    await expect(page).toHaveURL(/step=thumbnail/);
    const th = page.locator(".th"), made = th.locator(".th-pic > img"), shot = async (name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/thumb-${name}.png`, fullPage: true }); };
    await expect(th.getByRole("group", { name: "Suggested moments" }).getByRole("button")).toHaveCount(6, { timeout: 20_000 });
    expect((await sql(page, "select project::text like '%Saved on the way out%' ok from studio_video_edits"))[0].ok).toBe(true);

    // Three new pictures from one press, each with its own words, in the shape YouTube shows.
    await expect(th.getByRole("button", { name: /^Eye-catching cover/ })).toHaveAttribute("aria-pressed", "true");
    await th.getByRole("button", { name: "YouTube 16:9" }).click();
    await shot("cover-new");
    expect(await accessibilityProblems(page, ".vs")).toEqual([]);
    await th.getByRole("button", { name: "Make 3 covers" }).click();
    const all = th.locator(".th-had button");
    await expect(all).toHaveCount(3, { timeout: 20_000 }); await expect(all.locator("img")).toHaveCount(3, { timeout: 60_000 });
    await th.getByRole("button", { name: /Why so happy/ }).click();
    await expect(made).toHaveAccessibleName(/Why so happy/);
    expect(await made.evaluate(i => [(i as HTMLImageElement).naturalWidth, (i as HTMLImageElement).naturalHeight])).toEqual([1920, 1080]);
    // The same one for another place, whole, and only once however often it is asked for.
    await th.getByRole("button", { name: "Square 1:1" }).click();
    await expect.poll(() => made.evaluate(i => [(i as HTMLImageElement).naturalWidth, (i as HTMLImageElement).naturalHeight]).catch(() => null), { timeout: 60_000 }).toEqual([1080, 1080]);
    await expect(made).toHaveAccessibleName(/Why so happy/);
    await shot("cover-square");
    expect(await accessibilityProblems(page, ".vs")).toEqual([]);
    await th.getByRole("button", { name: "YouTube 16:9" }).click();
    await expect.poll(() => made.evaluate(i => (i as HTMLImageElement).naturalWidth).catch(() => 0)).toBe(1920);
    await th.getByRole("button", { name: "Square 1:1" }).click();
    await expect.poll(() => made.evaluate(i => (i as HTMLImageElement).naturalWidth).catch(() => 0)).toBe(1080);
    await expect(all).toHaveCount(4);
    await shot("cover");
    expect(await accessibilityProblems(page, ".vs")).toEqual([]);
    await th.getByRole("button", { name: "New thumbnail" }).click();
    await th.getByRole("button", { name: /^Frame with headline/ }).click();

    // What is shown is what is made.
    await th.getByRole("textbox", { name: "Headline" }).fill("Ten minutes");
    await th.getByRole("button", { name: /^Moment 3/ }).click();
    await expect(th.locator(".ve-words")).toHaveText("Ten minutes");
    await page.waitForTimeout(800);
    await shot("new");
    expect(await accessibilityProblems(page, ".vs")).toEqual([]);
    const seen = await th.locator(".ve-frame").screenshot();
    await th.getByRole("button", { name: "Make thumbnail" }).click();
    await expect(made).toBeVisible({ timeout: 30_000 });
    await expect(th.getByRole("button", { name: "Download thumbnail" })).toBeEnabled({ timeout: 30_000 });
    const file = await (await page.request.get((await made.getAttribute("src"))!)).body();
    if (process.env.SHOTS) { fs.writeFileSync(`${process.env.SHOTS}/thumb-seen.png`, seen); fs.writeFileSync(`${process.env.SHOTS}/thumb-file.jpg`, file); }
    const small = async (b: Buffer, type: string) => page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement("canvas"); c.width = 45; c.height = 80; const x = c.getContext("2d")!; x.drawImage(i, 0, 0, 45, 80); return [...x.getImageData(0, 0, 45, 80).data]; }, `data:${type};base64,${b.toString("base64")}`);
    const [a, b] = [await small(seen, "image/png"), await small(file, "image/jpeg")];
    expect(a.reduce((n, v, i) => n + Math.abs(v - b[i]!), 0) / a.length).toBeLessThan(11);

    // Made better with one press, and with words. Each is seen before it is downloaded, and none is lost.
    await th.getByRole("button", { name: "Bigger headline" }).click();
    await expect(th.getByRole("button", { name: "Version 2" })).toHaveAttribute("aria-pressed", "true");
    await expect(th.getByRole("button", { name: "Download thumbnail" })).toBeEnabled({ timeout: 30_000 });
    await th.getByRole("button", { name: "Blur the background" }).click();
    await expect(th.getByRole("button", { name: "Version 3" })).toHaveAttribute("aria-pressed", "true");
    await expect(th.locator(".th-pic > p")).toContainText("AI is working on it");
    await expect(th.getByRole("button", { name: "Download thumbnail" })).toBeEnabled({ timeout: 60_000 });
    await shot("improved");
    await th.getByRole("button", { name: "Before", exact: true }).click(); await expect(made).toHaveAccessibleName(/version 2/);
    await th.getByRole("button", { name: "After", exact: true }).click(); await expect(made).toHaveAccessibleName(/version 3/);
    await th.getByRole("textbox", { name: "Or say what should be better" }).fill("Make the headline shorter");
    await th.getByRole("button", { name: "Improve", exact: true }).click();
    await expect(made).toHaveAccessibleName(/version 4: Just ten/, { timeout: 30_000 });
    await th.getByRole("textbox", { name: "Or say what should be better" }).fill("I want a red frame");
    await th.getByRole("button", { name: "Improve", exact: true }).click();
    await expect(th.getByRole("alert")).toContainText("The rebounder has to stay exactly as it is");
    expect(await accessibilityProblems(page, ".vs")).toEqual([]);
    expect(await sql(page, "select count(*)::int n from studio_video_spend where kind = 'pictures' and units = 1")).toEqual([{ n: 5 }]);
    const [picture] = await Promise.all([page.waitForEvent("download"), th.getByRole("button", { name: "Download thumbnail" }).click()]);
    expect(picture.suggestedFilename()).toMatch(/-thumbnail-1080x1920\.jpg$/);

    // The video, with a thumbnail still on its way.
    await th.getByRole("button", { name: "Remove distractions" }).click();
    await expect(page.getByText("Add a thumbnail (optional)")).toHaveCount(0); await expect(page.getByRole("button", { name: "Download video only" })).toHaveCount(0);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    const [film] = await Promise.all([page.waitForEvent("download", { timeout: 120_000 }), page.locator(".vs-panel").getByRole("button", { name: /^Download/ }).first().click()]);
    expect(film.suggestedFilename()).toMatch(/\.mp4$/);
    // Back in the step, by its own link too, it is still there.
    await page.getByRole("button", { name: "Next: Thumbnail" }).click();
    await expect(page).toHaveURL(/step=thumbnail/);
    await page.reload();
    await expect(page.locator(".vs-steps .is-current")).toContainText("Thumbnail"); await expect(made).toBeVisible({ timeout: 30_000 });
    await expect(th.getByRole("button", { name: "Download thumbnail" })).toBeEnabled({ timeout: 60_000 });
    await th.getByRole("button", { name: "New thumbnail" }).click();
    await th.getByRole("button", { name: /^Product card/ }).click();
    await page.waitForTimeout(500);
    await shot("card");
    await th.getByRole("button", { name: "Make thumbnail" }).click();
    await expect(made).toHaveAccessibleName(/^Product card/, { timeout: 30_000 });
    await expect(th.getByRole("button", { name: "Another background color" })).toBeVisible({ timeout: 30_000 });
    await shot("card-made");

    // The library has a place for them.
    await page.goto("/library");
    await page.getByRole("button", { name: "Thumbnails" }).click();
    await expect(page.locator(".lib-tile")).toHaveCount(6);
    await expect.poll(() => page.locator(".lib-tile img").evaluateAll(all => all.filter(i => (i as HTMLImageElement).naturalWidth > 0).length)).toBe(6);
    await shot("library");
    await page.getByRole("button", { name: "Image Studio" }).click(); await expect(page.getByRole("button", { name: "Thumbnails" })).toHaveCount(0);
    await page.goto("/library?tab=thumbnails"); await expect(page.locator(".lib-tile")).toHaveCount(6);
    await page.locator(".lib-tile .lib-open").first().click();
    await page.getByRole("dialog").getByRole("link", { name: "Open in Video Studio" }).click();
    await expect(page).toHaveURL(/step=thumbnail/); await expect(made).toBeVisible({ timeout: 30_000 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    expect(await sidewaysScroll(page)).toEqual([]);
    expect(await page.locator(".vs-steps").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
    await shot("phone");
  });

  test("two people on one video are asked, and neither loses their work", async ({ page, browser }) => {
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    const other = await (await browser.newContext()).newPage();
    await signIn(other, "colleague");
    await other.goto(page.url());
    await pick(other, "Work break");
    await saved(other);
    await pick(page, "Living room");
    const notice = page.locator(".vs-saved > .notice-bad");
    await expect(notice).toContainText("Somebody else changed this video.");
    expect(await accessibilityProblems(page, ".vs-saved")).toEqual([]);
    await notice.getByRole("button", { name: "Keep mine as a copy" }).click();
    await saved(page);
    await expect(page.getByRole("button", { name: /^Living room/ })).toHaveAttribute("aria-pressed", "true");
    expect(await sql(page, "select title from studio_videos order by title")).toEqual([{ title: "Living room" }, { title: "Work break" }]);
    // The other way: take theirs.
    const mine = page.url();
    await other.goto(mine);
    await pick(other, "Calm morning");
    await saved(other);
    await pick(page, "Simple and clean");
    await notice.getByRole("button", { name: "Load theirs" }).click();
    await expect(page.getByRole("button", { name: /^Calm morning/ })).toHaveAttribute("aria-pressed", "true");
    await saved(page);
    await other.context().close();
  });

  test("a change made while the server is away is kept, and sent when it is back", async ({ page }) => {
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    await page.route("**/api/bot/admin/studio/videos/*", r => (r.request().method() === "PATCH" ? r.fulfill({ status: 500, json: { error: "Something went wrong." } }) : r.fallback()));
    await pick(page, "Living room");
    await expect(page.locator(".vs-bar [role=status]")).toContainText("Not saved");
    // Closing the page now loses nothing.
    await page.reload();
    await expect(page.getByRole("button", { name: /^Living room/ })).toHaveAttribute("aria-pressed", "true");
    await page.unroute("**/api/bot/admin/studio/videos/*");
    await saved(page);
    expect(await sql(page, "select title from studio_videos")).toEqual([{ title: "Living room" }]);
  });

  test("previews go on while another video is open, and come back to their own", async ({ page }) => {
    test.setTimeout(150_000);
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    await writePrompt(page);
    await page.getByRole("button", { name: "Show me 6 previews" }).click();
    await expect(page.locator(".vs-note")).toHaveText("Making your previews");
    await page.getByRole("link", { name: "All videos" }).click();
    await page.getByRole("dialog", { name: "Leave this page?" }).getByRole("button", { name: "Leave anyway" }).click();
    await page.getByRole("link", { name: "New video" }).first().click();
    await pick(page, "Living room");
    await saved(page);
    await expect(page.locator(".vs-note")).toHaveText("Chosen: Living room");
    await page.getByRole("link", { name: "All videos" }).click();
    await page.getByRole("link", { name: "Outdoors" }).click();
    await expect(page.locator(".vs-bar")).toBeVisible();
    await page.goto(`${new URL(page.url()).pathname}?step=previews`);
    await expect(page.locator(".vs-note")).toHaveText("Approve it to go on", { timeout: 90_000 });
    await saved(page);
    expect(await sql(page, "select v.title, count(*)::int n from studio_video_previews p join studio_videos v on v.id = p.video_id where on_show group by 1")).toEqual([{ title: "Outdoors", n: 5 }]);
    expect(await sql(page, "select kind, sum(units)::int n from studio_video_spend group by 1 order by 1")).toEqual([{ kind: "pictures", n: 5 }, { kind: "words", n: 1 }]);
  });

  test("the list renames, duplicates, archives, finds and deletes", async ({ page }) => {
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    await page.getByRole("link", { name: "All videos" }).click();
    const menu = async (name: string, item: string) => { await page.getByRole("button", { name: `More for ${name}` }).click(); await page.getByRole("menuitem", { name: item }).click(); };
    await menu("Outdoors", "Rename");
    await page.getByLabel("Video name").fill("Deck");
    await page.keyboard.press("Enter");
    await menu("Deck", "Duplicate");
    await expect(row(page, "Deck copy")).toBeVisible();
    await page.getByLabel("Search videos").fill("copy");
    await expect(row(page, /.*/)).toHaveCount(1);
    await page.getByLabel("Search videos").fill("");
    await menu("Deck copy", "Archive");
    await expect(row(page, "Deck copy")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(row(page, "Deck copy")).toBeVisible();
    await menu("Deck copy", "Delete");
    await page.getByRole("dialog").getByRole("button", { name: "Delete video" }).click();
    await expect(row(page, /.*/)).toHaveCount(1);
    await page.goto("/videos/00000000-0000-4000-8000-000000000000");
    await expect(page.getByRole("alert").filter({ hasText: "no longer exists" })).toBeVisible();
  });

  test("a video that is saved while its previews are being made still gets them", async ({ page }) => {
    test.setTimeout(150_000);
    await fresh(page);
    await page.route("**/api/bot/admin/studio/options", async r => { const res = await r.fetch(), json = await res.json(); await r.fulfill({ response: res, json: { ...json, features: { ...json.features, video_saving: false } } }); });
    await page.goto("/videos");
    await pick(page, "Outdoors");
    await writePrompt(page);
    await page.getByRole("button", { name: "Show me 6 previews" }).click();
    await expect(page.locator(".vs-note")).toHaveText("Making your previews");
    await page.unroute("**/api/bot/admin/studio/options");
    await page.evaluate(() => sessionStorage.clear());
    await page.goto("/videos");
    await page.getByRole("button", { name: "Save it" }).click();
    await expect(page).toHaveURL(/\/videos\/[0-9a-f-]{36}/);
    await page.goto(`${new URL(page.url()).pathname}?step=previews`);
    await expect(page.locator(".vs-note")).toHaveText("Approve it to go on", { timeout: 60_000 });
    await saved(page);
    // Exactly what the server finished, and paid for once.
    const [job] = await sql(page, "select result from studio_video_jobs") as { result: { shots: { url: string }[] } }[];
    expect((await sql(page, "select url from studio_video_previews where on_show order by position")).map((x: { url: string }) => x.url)).toEqual(job!.result.shots.map(x => x.url));
    expect(await sql(page, "select sum(units)::int n from studio_video_spend where kind = 'pictures'")).toEqual([{ n: 5 }]);
  });

  test("a video from before saving is offered, and moves whole", async ({ page }) => {
    await fresh(page);
    // Made while saving was off, in this browser.
    await page.route("**/api/bot/admin/studio/options", async r => { const res = await r.fetch(), json = await res.json(); await r.fulfill({ response: res, json: { ...json, features: { ...json.features, video_saving: false } } }); });
    await page.goto("/videos");
    await pick(page, "Outdoors");
    await writePrompt(page);
    await page.unroute("**/api/bot/admin/studio/options");
    await page.evaluate(() => sessionStorage.clear());
    await page.goto("/videos");
    await expect(page.locator(".bl-import")).toContainText("Outdoors");
    await page.getByRole("button", { name: "Save it" }).click();
    await expect(page).toHaveURL(/\/videos\/[0-9a-f-]{36}/);
    await saved(page);
    await page.goto(`${new URL(page.url()).pathname}?step=prompt`);
    await expect(summary(page)).toContainText("backyard deck");
    await page.goto("/videos");
    await expect(row(page, "Outdoors")).toBeVisible();
    await expect(page.locator(".bl-import")).toHaveCount(0);
  });

  test("a guest is told why they cannot approve or make a video, and an admin is let through", async ({ page, baseURL }) => {
    test.skip(!process.env.SESSION_SECRET, "Only where the web app's own SESSION_SECRET is known");
    await page.goto("/login");
    const id = "00000000-0000-4000-8000-000000000000";
    const as = async (role: Role) => { await page.context().addCookies([{ name: COOKIE_NAME, value: await createToken(role, process.env.SESSION_SECRET!, { id: "9", username: "someone", avatar: null }), url: baseURL! }]); };
    const press = (path: string) => page.request.post(`/api/bot/admin/studio/videos/${id}/${path}`, { data: { version: 1, model: "kling-3.0-pro", max_usd: 1.9 } });
    await as("guest");
    for (const path of ["approval", "make"]) {
      const r = await press(path);
      expect([r.status(), (await r.json()).detail]).toEqual([403, "Approving and making a video needs dashboard access. Ask Ash to add you to the team directory, then sign in again."]);
    }
    // Past the door: the API itself says there is no such video.
    for (const role of ["teammate", "admin"] as const) { await as(role); expect((await press("approval")).status()).toBe(404); }
  });

  test("the whole card opens the video, and its menu does not", async ({ page }) => {
    await fresh(page);
    await page.goto("/videos/new");
    await pick(page, "Outdoors");
    await saved(page);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/videos");
      const card = row(page, "Outdoors");
      await expect(card.getByText(/^(Open|Continue)$/)).toHaveCount(0);
      await card.getByRole("button", { name: "More for Outdoors" }).click();
      await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
      await expect(page).toHaveURL(/\/videos$/);
      expect(await accessibilityProblems(page, ".bl")).toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/list-card-${width}.png` });
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menuitem")).toHaveCount(0);
      const box = (await card.boundingBox())!;
      await page.mouse.click(box.x + box.width * 0.6, box.y + box.height - 6);
      await expect(page).toHaveURL(/\/videos\/[0-9a-f-]{36}\?step=/);
    }
  });

  for (const width of [1440, 768, 390]) test(`the list and the save bar fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, "saver");
    for (const at of ["/videos", "/videos/new"]) {
      await page.goto(at);
      await expect(page.getByRole("heading", { level: 1, name: "Video Studio" })).toBeVisible();
      if (at === "/videos") await expect(page.getByLabel("Show", { exact: true })).toBeVisible();
      if (at === "/videos/new") { await pick(page, "Outdoors"); await saved(page); await page.evaluate(() => scrollTo(0, 0)); }
      await page.waitForTimeout(500);
      expect(await sidewaysScroll(page)).toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/saved-${at.length}-${width}.png` });
    }
  });
});
