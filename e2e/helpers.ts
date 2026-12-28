import { expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

/** The local sign-in password, read from the developer's own env file. Never printed. */
export function localPassword(): string {
  if (process.env.DASHBOARD_PASSWORD) return process.env.DASHBOARD_PASSWORD;
  try {
    const env = fs.readFileSync(path.join(__dirname, "..", ".env.local"), "utf8");
    return (/^DASHBOARD_PASSWORD="?([^"\n]*)"?/m.exec(env) ?? [])[1] ?? "";
  } catch { return ""; }
}

/** Elements wider than their scroll container: the cause of a sideways scrollbar. */
export async function sidewaysScroll(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) out.push(`page ${doc.scrollWidth} > ${doc.clientWidth}`);
    for (const el of document.querySelectorAll<HTMLElement>("main, .ws-scroll, .ws-side, .ws-stage, .side, .modal-box, .bl, .bl-row")) {
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${el.className.split(" ")[0] || el.tagName} ${el.scrollWidth} > ${el.clientWidth}`);
    }
    return out;
  });
}

export async function signIn(page: Page, id = "e2e") {
  await page.goto("/login");
  expect((await page.request.post("/api/auth/login", { data: { id, password: localPassword() } })).ok()).toBeTruthy();
}

/** What an automated accessibility check finds at WCAG 2.2 AA, one line each. `within` narrows it to one part of the page. */
export async function accessibilityProblems(page: Page, within?: string): Promise<string[]> {
  await page.evaluate(fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"));
  return page.evaluate(async sel => {
    const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; nodes: { target: string[]; failureSummary?: string }[] }[] }> } }).axe;
    const out = await axe.run(sel ? { include: [sel], exclude: ["iframe"] } : { exclude: ["iframe", "nextjs-portal"] }, { iframes: false, runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] });
    return out.violations.flatMap(v => v.nodes.slice(0, 4).map(n => `${v.id}: ${n.target.join(" ")} ${(n.failureSummary ?? "").split("\n")[1]?.trim().slice(0, 140) ?? ""}`));
  }, within);
}

/** The row on the left for one choice, by its label. */
export const partRow = (page: Page, name: string) => page.locator(".ws-row").filter({ has: page.locator(".ws-row-label", { hasText: new RegExp(`^${name}$`) }) });
/** Back to the short list, from whatever is open. */
export async function closePart(page: Page) {
  const back = page.locator(".ws-drill:visible .ws-back");
  if (await back.count()) await back.click();
}
/** Open one choice on the left, from wherever the panel is. */
export async function openPart(page: Page, name: string) {
  await expect(page.locator(".ws-go .btn-primary")).toBeVisible({ timeout: 30_000 });
  await closePart(page);
  const row = partRow(page, name);
  if (!(await row.isVisible())) await page.locator(".ws-more > summary").click();
  await row.click();
}
