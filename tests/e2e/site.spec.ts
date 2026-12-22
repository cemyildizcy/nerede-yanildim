import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { EXAMPLES, TEXT } from "../../lib/site.ts";

const READY = 45_000;
async function typeSolution(page: Page, lines: string[]): Promise<void> {
  await page.getByRole("textbox").first().click();
  for (const [i, line] of lines.entries()) {
    if (i) await page.keyboard.press("Enter");
    await page.keyboard.type(line);
  }
}
async function check(page: Page, lang: "tr" | "en" = "tr"): Promise<void> {
  await page.getByRole("button", { name: TEXT[lang].check }).click();
  await expect(page.getByRole("button", { name: TEXT[lang].check })).toBeEnabled({ timeout: READY });
}

test("empty page to found mistake, typed by hand", async ({ page }, info) => {
  const t0 = Date.now();
  await page.goto("/");
  await page.getByRole("textbox").first().click();
  for (const [i, line] of ["x^2 = 3x", "x = 3"].entries()) {
    if (i) await page.keyboard.press("Enter");
    await page.keyboard.type(line, { delay: 250 });
  }
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("heading", { name: "İlk hata 2. satırda" })).toBeVisible({ timeout: READY });
  const seconds = (Date.now() - t0) / 1000;
  info.annotations.push({ type: "time", description: `${seconds.toFixed(1)} s` });
  console.log(`${info.project.name}: first mistake after ${seconds.toFixed(1)} s, typing 4 characters a second`);
  expect(seconds).toBeLessThan(60);
  await expect(page.getByText("sorunun çözümü ama bu satırı sağlamıyor")).toBeVisible();
  await page.getByRole("button", { name: "İpucu ver" }).click();
  await expect(page.getByText(/ifadesine bölünmüş/)).toBeVisible();
  await expect(page.getByText("Bu satır şöyle olabilirdi")).toHaveCount(0);
  await page.getByRole("button", { name: "Doğrusunu göster" }).click();
  await expect(page.getByText("Bu satır şöyle olabilirdi")).toBeVisible();
});

test("every example gives the expected line", async ({ page }) => {
  const wrong: Record<string, number | null> = { kare: 2, kok: 2, sahte: 4, zincir: 2, kismi: 5, sinir: 4, limit: 2, satir: 2, dogru: null };
  await page.goto("/");
  for (const x of EXAMPLES) {
    await page.getByRole("button", { name: x.title.tr, exact: true }).click();
    await check(page);
    if (wrong[x.id]) await expect(page.getByRole("heading", { name: `İlk hata ${wrong[x.id]}. satırda` }), x.id).toBeVisible();
    else await expect(page.getByRole("status"), x.id).toContainText("Bütün adımlar doğru");
    if (wrong[x.id]) {
      await page.getByRole("button", { name: "İpucu ver" }).click();
      await page.getByRole("button", { name: "Doğrusunu göster" }).click();
    }
    await expect(page.locator(".katex-error")).toHaveCount(0);
  }
});

test("English version works in English", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: "An equation with a root" }).click();
  await check(page, "en");
  await expect(page.getByRole("heading", { name: "The first mistake is in line 4" })).toBeVisible();
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/satır|çözüm|veya|doğru/);
});

test("keyboard only", async ({ page }) => {
  await page.goto("/");
  const first = page.getByRole("textbox").first();
  for (let i = 0; i < 40 && !(await first.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.type("d/dx (sin(2x))");
  await page.keyboard.press("Enter");
  await page.keyboard.type("= cos(2x)");
  await page.keyboard.press("ArrowUp");
  await expect(first).toBeFocused();
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("heading", { name: "İlk hata 2. satırda" })).toBeVisible({ timeout: READY });
  const hint = page.getByRole("button", { name: "İpucu ver" });
  for (let i = 0; i < 12 && !(await hint.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/içerinin türevi unutulmuş/)).toBeVisible();
});

test("pasting LaTeX fills one row per line; keys write at the cursor", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.evaluate(() => navigator.clipboard.writeText("\\int \\frac{1}{x}\\,dx\n= \\ln x + C"));
  await page.getByRole("textbox").first().click();
  await page.keyboard.press("Control+V");
  await expect(page.getByRole("textbox").nth(1)).toHaveValue("= \\ln x + C");
  await check(page);
  await expect(page.getByRole("heading", { name: "İlk hata 2. satırda" })).toBeVisible();
  await page.getByRole("button", { name: "Sayfayı temizle" }).click();
  await page.getByRole("textbox").first().click();
  await page.getByRole("button", { name: "√ karekök" }).click();
  await page.keyboard.type("x+1");
  await expect(page.getByRole("textbox").first()).toHaveValue("sqrt(x+1)");
});

test("nothing is sent out or stored", async ({ page, context }) => {
  const outside: string[] = [];
  const bodies: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://localhost:3220/") && !r.url().startsWith("blob:") && !r.url().startsWith("data:")) outside.push(r.url());
    if (r.method() !== "GET" || r.url().includes("987")) bodies.push(r.url());
  });
  await page.goto("/");
  await typeSolution(page, ["987x = 987", "x = 2"]);
  await check(page);
  await expect(page.getByRole("heading", { name: "İlk hata 2. satırda" })).toBeVisible();
  expect(outside).toEqual([]);
  expect(bodies).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test("hostile text stays text", async ({ page }) => {
  let dialog = false;
  page.on("dialog", (d) => { dialog = true; void d.dismiss(); });
  await page.goto("/");
  await typeSolution(page, ["<img src=x onerror=alert(1)>", "\\href{javascript:alert(1)}{x}", "__import__('os')", "9^9^9^9", "x = 1"]);
  await check(page);
  expect(dialog).toBe(false);
  await expect(page.locator("main a, main img")).toHaveCount(0);
});

test("no accessibility violations before, with a result, and on the English page", async ({ page }) => {
  await page.goto("/");
  const scan = async (): Promise<unknown[]> => (await new AxeBuilder({ page }).analyze()).violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(" ")).slice(0, 4), help: v.help }));
  expect(await scan()).toEqual([]);
  await page.getByRole("button", { name: "Gauss yok etme" }).click();
  await check(page);
  await page.getByRole("button", { name: "İpucu ver" }).click();
  await page.getByRole("button", { name: "Doğrusunu göster" }).click();
  expect(await scan()).toEqual([]);
  await page.goto("/en");
  expect(await scan()).toEqual([]);
});

test("fits at 320, 390, 720 (1440 at 200 % zoom) and 1440 px", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 390, 720, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("button", { name: "Kısmi integrasyon" }).click();
    await check(page);
    await page.getByRole("button", { name: "İpucu ver" }).click();
    await page.getByRole("button", { name: "Doğrusunu göster" }).click();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `${width}px`).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${width}.png`, fullPage: true });
  }
});

test("the engine fails politely and can be retried", async ({ page }) => {
  await page.route("**/engine/**/lib.zip", (r) => r.abort());
  await page.goto("/");
  await typeSolution(page, ["2x = 4", "x = 2"]);
  await page.getByRole("button", { name: "Kontrol et" }).click();
  await expect(page.getByText(/yüklenemedi/)).toBeVisible({ timeout: READY });
  await page.unroute("**/engine/**/lib.zip");
  await page.getByRole("button", { name: "Yeniden dene" }).click();
  await check(page);
  await expect(page.getByRole("status")).toContainText("Bütün adımlar doğru");
});
