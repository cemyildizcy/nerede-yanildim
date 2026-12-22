// The open line and its number are never under the keyboard, in any window.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openPage, check } from "./tools.ts";

const SIZES = [[1440, 900], [1440, 780], [1366, 650], [720, 450], [600, 900], [844, 390], [390, 844], [320, 568]] as const;

async function seen(page: Page, what: string): Promise<void> {
  await expect.poll(() => page.evaluate(() => {
    const line = document.querySelector(".line.is-open")!.getBoundingClientRect(), dock = document.querySelector(".dock")!.getBoundingClientRect();
    return { above: line.top >= -1, clear: line.bottom <= dock.top + 1 };
  }), { message: what }).toEqual({ above: true, clear: true });
}

test.describe("the keyboard never covers the open line", () => {
  test.skip(({ isMobile }) => isMobile, "the sizes are set here");
  for (const [width, height] of SIZES) {
    test(`${width}x${height}, ten lines`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await openPage(page, "/yaz?soru=cebir-devirli-3");
      await page.locator("math-field").click();
      for (let n = 1; n <= 10; n++) {
        if (n > 1) await page.keyboard.press("Enter");
        await expect(page.locator(".is-open .number")).toHaveText(String(n));
        await expect(page.locator(".is-open math-field")).toBeFocused();
        await page.keyboard.type("x=1", { delay: 15 });
        await seen(page, `line ${n}`);
      }
      await expect(page.locator(".keys")).toBeVisible();
      await page.screenshot({ path: info.outputPath(`keys-${width}x${height}.png`) });
      await check(page);
      await expect(page.locator(".status")).toBeInViewport();
    });
  }
});

test("a reload keeps the lines", async ({ page }) => {
  await openPage(page, "/yaz?soru=cebir-devirli-3");
  await page.locator("math-field").click();
  await expect(page.locator("math-field")).toBeFocused();
  await page.keyboard.type("x=12", { delay: 30 });
  await page.waitForTimeout(500);
  await page.reload();
  await page.locator("math-field").waitFor();
  await expect.poll(() => page.locator("math-field").evaluate((el) => (el as unknown as { value: string }).value)).toContain("12");
});
