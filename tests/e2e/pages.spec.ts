import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { check, openPage, paste, READY, scan } from "./tools.ts";

test("the first screen corrects a solution by itself", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".teacher")).toHaveClass(/shown/, { timeout: 12_000 });
  await expect(page.locator(".stroke-circle")).toHaveCount(1);
  await page.getByRole("link", { name: "Bu hatayı düzelt" }).click();
  await expect(page.locator(".line")).toHaveCount(4);
  await page.goto("/");
  await expect(page.locator(".teacher")).toHaveClass(/shown/, { timeout: 12_000 });
  await page.getByRole("button", { name: "Başka örnek" }).click();
  await expect(page.locator(".demo .page-title")).toHaveText("Modern Cebir");
  await expect(page.locator(".teacher")).toHaveClass(/shown/, { timeout: 12_000 });
});

test("a question told in words: the wrong set-up is found before the calculation", async ({ page }) => {
  await page.goto("/sorular");
  await expect(page.locator(".worded li")).toHaveCount(65 + 6);
  await page.locator("#analiz3 .worded a").first().click();
  await page.locator("math-field").waitFor({ timeout: 20_000 });
  await expect(page.locator(".ask")).toContainText("karton kutunun");
  await expect(page.locator(".is-open .number")).toHaveText("1");
  await page.locator("math-field").click();
  await paste(page, "V(x,y,z) = xyz\nxy + yz + xz = 24");
  await check(page);
  await expect(page.locator(".answer.shown")).toContainText("her yüzden kutuda iki tane var");
  await page.getByRole("button", { name: "Düzelt ve devam et" }).click();
  await expect(page.locator("math-field")).toBeFocused();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("2xy+2yz+2xz=24", { delay: 20 });
  await check(page);
  await expect(page.locator(".praise")).toBeVisible({ timeout: READY });
  await expect(page.locator(".praise")).toContainText("2 adımın hepsi doğru");
});

test("a group question with the group keyboard", async ({ page }) => {
  await openPage(page, "/yaz?soru=cebir-devirli-1");
  await page.locator("math-field").click();
  const key = (name: string) => page.locator(".keys button").filter({ hasText: name }).first();
  await key("mertebe").click();
  await key("5").click();
  await key("sağa git").click();
  for (const d of ["1", "2"]) await page.locator(".keys button.digit", { hasText: new RegExp(`^${d}$`) }).click();
  await check(page);
  await expect(page.locator(".praise")).toBeVisible({ timeout: READY });
});

test("a guided proof: a step too early, a stray card, a weak reason, then the flawed proof", async ({ page }) => {
  await page.goto("/ispat?i=asal");
  const card = (text: string) => page.locator(".cards button").filter({ hasText: text }).first();
  await card("devirlidir").click();
  await expect(page.locator(".pen-says")).toContainText("Henüz değil");
  await card("Her ").click();
  await expect(page.locator(".pen-says")).toContainText("doğru değil");
  for (const [text, reason] of [["farklı bir", ""], ["alt grubunu al", ""], ["yi böler", "Lagrange teoremi"], ["Öyleyse", "asal, başka böleni yok"], ["ikisi de", ""], ["Demek ki", ""], ["devirlidir", ""]]) {
    await card(text).click();
    if (reason) await page.locator(".reasons button").filter({ hasText: reason }).click();
  }
  await expect(page.locator(".written-steps li")).toHaveCount(7);
  await page.locator(".numbered button").nth(0).click();
  await expect(page.locator(".numbered .pen-says")).toContainText("Bu adım doğru");
  await page.locator(".numbered button").nth(2).click();
  await expect(page.locator(".numbered .pen-says")).toContainText("4 asal değil");
});

test("a question from the bank, with its solution and the next one", async ({ page }) => {
  await page.goto("/sorular");
  await expect(page.locator("#temel .asks li")).toHaveCount(64);
  await expect(page.locator(".katex-error")).toHaveCount(0);
  await page.locator("#temel summary").first().click();
  await page.locator("#temel .asks a").first().click();
  await page.locator("math-field").waitFor({ timeout: 20_000 });
  await expect(page.locator(".is-open .number")).toHaveText("2");
  await paste(page, "x = 5");
  await check(page);
  await expect(page.locator(".answer.shown")).toContainText("sorunun çözümü");
  await page.getByRole("button", { name: "Çözümü göster" }).click();
  await expect(page.locator(".model li")).toHaveCount(3);
  await page.getByRole("button", { name: "Sıradaki soru" }).click();
  await expect(page.locator(".line")).toHaveCount(2);
});

test("three verified questions of the same kind, and a notebook that can be exported and deleted", async ({ page }) => {
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "f(x) = sin(3x)\nf'(x) = cos(3x)");
  await check(page);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.getByRole("button", { name: "Hatalarımı bu tarayıcıda biriktir" }).click();
  await expect(page.locator(".kept")).toBeVisible();
  await page.getByRole("button", { name: "Aynı türden üç soru" }).click();
  await expect(page.locator(".more .asks li")).toHaveCount(3, { timeout: READY });
  await page.goto("/hatalarim");
  await expect(page.locator(".tally")).toContainText("Zincir kuralında");
  await expect(page.locator(".tally")).toContainText("1 kez");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Dosya olarak indir" }).click()]);
  const saved = JSON.parse(readFileSync(await file.path(), "utf8")) as { kind: string }[];
  expect(saved[0].kind).toBe("chain_rule");
  await page.getByRole("link", { name: "Bunu çalış" }).click();
  await page.locator("math-field").waitFor({ timeout: 20_000 });
  await expect(page.locator(".line")).toHaveCount(2);
  await page.goto("/hatalarim");
  await page.getByRole("button", { name: "Defteri sil" }).click();
  await page.getByRole("button", { name: "Evet, sil" }).click();
  await expect(page.getByRole("button", { name: "Defteri aç" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("a film is loaded only when it is asked for, and plays", async ({ page }) => {
  const films: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/films/")) films.push(r.url()); });
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "(x+3)^2\n= x^2 + 9");
  await check(page);
  expect(films).toEqual([]);
  await page.getByRole("button", { name: "Nedenini izle" }).click();
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10_000 }).toBeGreaterThan(0.4);
  expect(films.some((f) => f.endsWith("square-tr.mp4"))).toBe(true);
});

test("the English pages are English", async ({ page }) => {
  for (const path of ["/en", "/en/write?ornek=1", "/en/write?soru=cebir-soz-1", "/en/questions", "/en/mistakes", "/en/how", "/en/proof"]) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    if (path.includes("ornek")) { await page.locator("math-field").waitFor(); await check(page, "en"); await page.getByRole("button", { name: "Hint" }).click(); await page.getByRole("button", { name: "One more hint" }).click(); }
    const text = (await page.locator("body").innerText()).replace(/Türkçe|Cem Yıldız/g, "");
    expect(text, path).not.toMatch(/[ğışİĞŞ]|satır|veya|çözüm/);
  }
});

test("nothing is sent out, and nothing is stored without asking", async ({ page, context }) => {
  const outside: string[] = [], sent: string[] = [];
  page.on("request", (r) => {
    if (!/^(http:\/\/localhost:3220\/|blob:|data:)/.test(r.url())) outside.push(r.url());
    if (r.method() !== "GET" || r.url().includes("987")) sent.push(r.url());
  });
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "987x = 987\nx = 2");
  await check(page);
  await expect(page.locator(".answer.shown")).toBeVisible();
  expect(outside).toEqual([]);
  expect(sent).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test("hostile text stays text", async ({ page }) => {
  let dialog = false;
  page.on("dialog", (d) => { dialog = true; void d.dismiss(); });
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "<img src=x onerror=alert(1)>\n\\href{javascript:alert(1)}{x}\n\\htmlClass{x}{y}\n__import__('os')\n9^9^9^9\nx = 1");
  await check(page);
  expect(dialog).toBe(false);
  await expect(page.locator(".lines a, .lines img")).toHaveCount(0);
});

test("a download that breaks is asked for again without a word", async ({ page }) => {
  let broken = 0;
  await page.route("**/engine/**/lib.zip", (r) => (broken++ < 2 ? r.abort("connectionreset") : r.continue()));
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "2x = 4\nx = 2");
  await page.locator(".dock .main").click();
  await expect(page.locator(".praise")).toBeVisible({ timeout: READY });
  expect(broken).toBeGreaterThan(2);
});

test("the engine fails politely and can be retried", async ({ page }) => {
  await page.route("**/engine/**/lib.zip", (r) => r.abort());
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "2x = 4\nx = 2");
  await page.locator(".dock .main").click();
  await expect(page.locator(".status")).toContainText("yüklenemedi", { timeout: READY });
  await page.unroute("**/engine/**/lib.zip");
  await page.getByRole("button", { name: "Yeniden dene" }).click();
  await expect(page.locator(".praise")).toBeVisible({ timeout: READY });
});

test("no accessibility violations on any page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/sorular", "/hatalarim", "/nasil", "/en", "/ispat?i=lagrange", "/yaz?soru=cebir-koset-1"]) { await page.goto(path); expect(await scan(page), path).toEqual([]); }
  await openPage(page);
  expect(await scan(page), "empty page").toEqual([]);
  await page.locator("math-field").click();
  await paste(page, "x^3 = 4x\nx^2 = 4\nx = ±2");
  await check(page);
  for (const b of ["İpucu", "Bir ipucu daha"]) await page.getByRole("button", { name: b }).click();
  expect(await scan(page), "with a correction").toEqual([]);
});

test("fits at 320, 390, 720 (1440 at 200 % zoom) and 1440 px", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 390, 720, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/", "/yaz?ornek=1", "/yaz?soru=cebir-soz-1", "/sorular", "/ispat", "/hatalarim", "/nasil"]) {
      await page.goto(path);
      if (path.includes("ornek")) { await page.locator("math-field").waitFor(); await check(page); }
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${path} ${width}px`).toBeLessThanOrEqual(0);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${width}-${path.replace(/\W/g, "") || "home"}.png`, fullPage: true });
    }
  }
});
