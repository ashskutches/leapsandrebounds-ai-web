import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { accessibilityProblems, sidewaysScroll, signIn } from "./helpers";

const file = (name: string) => path.join(__dirname, "fixtures", name);
const items = (page: Page, track: string) => page.getByRole("group", { name: `${track} track` }).getByRole("button");
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const total = (page: Page) => page.locator(".ve-time");
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`), fullPage: true }); };

/** The editor with a 4 second clip and a 3 second one. */
async function open(page: Page, query = "") {
  await signIn(page);
  await page.goto(`/videos/editor${query}`);
  await expect(page.getByText("Add a video or an image to begin.")).toBeVisible();
  const input = page.getByLabel("Video and image files");
  await input.setInputFiles(file("one.mp4"));
  await expect(total(page)).toContainText("/ 0:04.0");
  await page.getByRole("slider", { name: "Time" }).focus(); await page.keyboard.press("End");
  await input.setInputFiles(file("two.mp4"));
  await expect(total(page)).toContainText("/ 0:07.0");
}
async function drag(page: Page, from: { x: number; y: number }, by: number, down = 0) {
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + by * i / 8, from.y + down * i / 8);
  await page.mouse.up();
}

test("clips are cut, trimmed, moved and removed, and each is one step back", async ({ page }) => {
  await open(page);
  const clips = items(page, "Video");
  await expect(clips).toHaveCount(2);

  // Trim the end of the first by its edge.
  const one = (await clips.first().boundingBox())!, second = one.width / 4;
  await drag(page, { x: one.x + one.width - 4, y: one.y + 20 }, -second);
  await expect(total(page)).toContainText("/ 0:06.0");
  await press(page, "Undo");
  await expect(total(page)).toContainText("/ 0:07.0");

  // Past the middle of the second, it changes places.
  await drag(page, { x: one.x + one.width / 2, y: one.y + 20 }, one.width);
  await expect(clips.first()).toHaveAccessibleName(/^two\.mp4/);
  await press(page, "Undo");
  await expect(clips.first()).toHaveAccessibleName(/^one\.mp4/);

  // Cut on the ruler at about 2 seconds, then take the right half out.
  await clips.first().press("Escape");
  const ruler = (await page.getByRole("slider", { name: "Time" }).boundingBox())!;
  await page.mouse.click(ruler.x + second * 2, ruler.y + 10);
  await press(page, "Split");
  await expect(clips).toHaveCount(3);
  await page.keyboard.press("Escape");
  await clips.nth(1).focus(); await clips.nth(1).click(); await page.keyboard.press("Delete");
  await expect(clips).toHaveCount(2);
  await expect(total(page)).toContainText("/ 0:05.0");
  await page.keyboard.press("ControlOrMeta+z"); await page.keyboard.press("ControlOrMeta+z");
  await expect(total(page)).toContainText("/ 0:07.0");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(clips).toHaveCount(3);

  await clips.first().click();
  await page.getByLabel("Speed").selectOption("2");
  await expect(total(page)).toContainText("/ 0:06.0");
});

test("it plays across a cut, and the pictures move with it", async ({ page }) => {
  await open(page);
  await page.getByRole("slider", { name: "Time" }).focus(); await page.keyboard.press("Home");
  await press(page, "Play");
  await page.waitForFunction(() => { const v = document.querySelector<HTMLVideoElement>(".ve-frame video"); return !!v && !v.paused && v.currentTime > 0.5; });
  await expect.poll(async () => Number((await page.locator(".ve-time strong").textContent())!.split(":")[1]), { timeout: 15_000 }).toBeGreaterThan(4.6);
  const playing = await page.locator(".ve-frame video").evaluateAll(all => (all as HTMLVideoElement[]).filter(v => !v.paused).map(v => ({ seen: getComputedStyle(v).opacity, at: v.currentTime })));
  expect(playing).toHaveLength(1);
  expect(playing[0]!.seen).toBe("1");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(total(page)).toContainText("0:07.0 / 0:07.0");
});

test("words are typed, styled and moved on the picture, and music is added", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Text" }).click();
  await page.getByRole("button", { name: "Title" }).click();
  await page.getByRole("textbox", { name: "Words" }).fill("Ten minutes. s");
  const words = page.locator(".ve-words");
  await expect(words).toHaveText("Ten minutes. s");
  await expect(items(page, "Video")).toHaveCount(2); // the letter s was a letter
  const was = (await words.boundingBox())!;
  await drag(page, { x: was.x + was.width / 2, y: was.y + was.height / 2 }, 0, 60);
  const now = (await words.boundingBox())!;
  expect(Math.abs(now.y - was.y - 60)).toBeLessThan(3);
  await press(page, "Undo");
  expect(Math.abs((await words.boundingBox())!.y - was.y)).toBeLessThan(2);
  await page.getByRole("button", { name: "Orange" }).click();
  await expect(words).toHaveCSS("color", "rgb(232, 141, 31)");

  await page.getByRole("tab", { name: "Sound" }).click();
  await page.getByLabel("Sound files").setInputFiles(file("tone.mp3"));
  await page.getByRole("slider", { name: "Time" }).focus(); await page.keyboard.press("Home");
  await page.getByRole("button", { name: "Add tone.mp3 as music" }).click();
  await expect(items(page, "Music")).toHaveAccessibleName("tone.mp3, 0:00.0 to 0:07.0");
  // The shape of the sound is drawn.
  await expect.poll(() => page.locator(".ve-wave").evaluate(c => { const el = c as HTMLCanvasElement; return el.getContext("2d")!.getImageData(0, 0, el.width, el.height).data.some(n => n > 0); })).toBe(true);
  await page.getByLabel("Volume").fill("0.2");
  await expect.poll(() => page.locator(".ve-frame audio").evaluate(a => (a as HTMLAudioElement).volume)).toBeCloseTo(0.2);
  await shot(page, "editor");
  expect(await accessibilityProblems(page, ".ve")).toEqual([]);
});

test("a file that is not a video says so, and it fits a phone and a tablet", async ({ page }) => {
  await open(page);
  await page.getByLabel("Video and image files").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.locator(".ve-error")).toContainText("notes.txt: This is not a video");
  for (const [name, width] of [["tablet", 900], ["phone", 390]] as const) {
    await page.setViewportSize({ width, height: 844 });
    expect(await sidewaysScroll(page)).toEqual([]);
    await shot(page, name);
  }
});

test("the page is told what to save and export, and a save that fails can be tried again", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { heard: { name: string; length: number }[]; refuse: boolean };
    w.heard = []; w.refuse = false;
    for (const name of ["try-save", "try-export"]) window.addEventListener(name, e => { if (w.refuse) e.preventDefault(); else w.heard.push({ name, length: JSON.stringify((e as CustomEvent).detail).length }); });
  });
  const heard = () => page.evaluate(() => (window as unknown as { heard: { name: string }[] }).heard.map(h => h.name));
  const refuse = (on: boolean) => page.evaluate(v => { (window as unknown as { refuse: boolean }).refuse = v; }, on);
  await open(page, "?hooks");
  await expect(page.locator(".ve-saved")).toHaveText("Saved");
  const before = (await heard()).length;
  expect(before).toBeGreaterThan(0);
  await refuse(true);
  await press(page, "Duplicate");
  const again = page.getByRole("button", { name: "Not saved. Try again" });
  await expect(again).toBeVisible();
  await press(page, "Export");
  await expect(page.locator(".ve-error")).toContainText("Refused by the test.");
  await refuse(false);
  await again.click();
  await expect(page.locator(".ve-saved")).toHaveText("Saved");
  expect(await heard()).toHaveLength(before + 1);
  await press(page, "Export");
  await expect.poll(async () => (await heard()).at(-1)).toBe("try-export");
});

test("the video is cropped freely from any side, after a shape is chosen on the left", async ({ page }) => {
  await open(page);
  const frame = page.locator(".ve-frame"), ratio = async (l = frame) => { const b = (await l.boundingBox())!; return b.width / b.height; };
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Settings" }).getByRole("button")).toHaveCount(0); // no shape on the right
  await page.getByRole("tab", { name: "Crop" }).click();
  const shapes = page.getByRole("group", { name: "Shape" }), box = page.locator(".ve-crop");
  await expect(shapes.getByRole("button")).toHaveCount(9);
  for (const f of await shapes.getByRole("button").allTextContents()) { await shapes.getByRole("button", { name: f, exact: true }).click(); const [a, b] = f.split(":").map(Number); expect(Math.abs(await ratio() / (a! / b!) - 1)).toBeLessThan(0.02); }
  await shapes.getByRole("button", { name: "4:5", exact: true }).click();

  // Each side on its own, a corner, and the box itself.
  const whole = (await frame.boundingBox())!, pull = async (name: string, dx: number, dy: number) => { const h = (await page.getByRole("button", { name, exact: true }).boundingBox())!; await drag(page, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, dx, dy); };
  const is = async (x: number, y: number, w: number, h: number) => { const b = (await box.boundingBox())!; [b.x - whole.x - x, b.y - whole.y - y, b.width - w, b.height - h].forEach(n => expect(Math.abs(n)).toBeLessThan(2)); };
  await pull("Right side", -60, 30); await is(0, 0, whole.width - 60, whole.height);
  await pull("Top side", 30, 40); await is(0, 40, whole.width - 60, whole.height - 40);
  await pull("Bottom left corner", 20, -50); await is(20, 40, whole.width - 80, whole.height - 90);
  await pull("Move the crop", 500, 10); await is(80, 50, whole.width - 80, whole.height - 90);
  await expect(page.getByText("Custom, from 4:5")).toBeVisible();
  await shot(page, "crop");
  expect(await accessibilityProblems(page, ".ve")).toEqual([]);
  await press(page, "Undo"); await is(20, 40, whole.width - 80, whole.height - 90);
  await page.getByRole("button", { name: "Left side" }).press("ArrowRight"); await is(20 + whole.width / 100, 40, whole.width - 80 - whole.width / 100, whole.height - 90);

  // Done shows only what is kept, and the words are placed in it.
  const kept = await ratio(box);
  await press(page, "Done");
  await expect(box).toHaveCount(0);
  expect(Math.abs(await ratio() / kept - 1)).toBeLessThan(0.02);
  await page.getByRole("tab", { name: "Text" }).click();
  await page.getByRole("button", { name: "Title" }).click();
  const f = (await frame.boundingBox())!, t = (await page.locator(".ve-words").boundingBox())!;
  expect(Math.abs((t.y + t.height / 2 - f.y) / f.height - 0.3)).toBeLessThan(0.02);
  await shot(page, "cropped");

  await page.getByRole("tab", { name: "Crop" }).click();
  await press(page, "Reset");
  await expect(shapes.getByRole("button", { name: "4:5", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await sidewaysScroll(page)).toEqual([]);
  await shot(page, "crop-phone");
});
