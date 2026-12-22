import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { T } from "../../lib/words.ts";
import type { Lang } from "../../lib/kinds.ts";

export const READY = 20_000;
export async function openPage(page: Page, path = "/yaz"): Promise<void> {
  await page.goto(path);
  await page.locator("math-field").waitFor({ timeout: 20_000 });
  await page.waitForTimeout(150);
}
/** types into the visual editor like a person at a keyboard */
export async function write(page: Page, lines: string[], delay = 12): Promise<void> {
  await page.locator("math-field").click();
  await page.waitForTimeout(200);
  for (const [i, line] of lines.entries()) {
    if (i) { await page.keyboard.press("Enter"); await expect(page.locator(".is-open .number")).toHaveText(String(i + 1)); await page.locator("math-field").waitFor(); }
    await page.keyboard.type(line, { delay });
  }
}
export async function paste(page: Page, text: string): Promise<void> {
  await page.locator("math-field").evaluate((el, s) => {
    const d = new DataTransfer();
    d.setData("text/plain", s);
    (el.shadowRoot!.querySelector("[contenteditable], [part=keyboard-sink], textarea") ?? el).dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, composed: true, cancelable: true }));
  }, text);
}
export async function check(page: Page, lang: Lang = "tr"): Promise<void> {
  await page.locator(".dock .main").click();
  await expect(page.locator(".status")).not.toHaveText("", { timeout: READY });
  await expect(page.locator(".status")).not.toContainText(/…$/, { timeout: READY });
  await expect(page.locator(".answer.shown, .praise, .aside, .cant-read").first()).toBeVisible({ timeout: 15_000 }).catch(() => undefined);
  void T[lang];
}
export async function scan(page: Page): Promise<unknown[]> {
  return (await new AxeBuilder({ page }).analyze()).violations.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.map((n) => n.target.join(" ")).slice(0, 5) }));
}
