import { expect, test } from "@playwright/test";
import { check, openPage, paste, READY, write } from "./tools.ts";

test("empty page to a found mistake, typed by hand, in under a minute", async ({ page }, info) => {
  const t0 = Date.now();
  await openPage(page);
  await write(page, ["x^2"], 250);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("=3x", { delay: 250 });
  await page.keyboard.press("Enter");
  await expect(page.locator(".is-open .number")).toHaveText("2");
  await expect(page.locator("math-field")).toBeFocused();
  await page.keyboard.type("x=3", { delay: 250 });
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".answer.shown h2")).toHaveText("İlk hata 2. satırda.", { timeout: READY });
  const s = (Date.now() - t0) / 1000;
  console.log(`${info.project.name}: first mistake shown after ${s.toFixed(1)} s, typing 4 characters a second`);
  expect(s).toBeLessThan(60);
});

test("a line can be written with the keyboard on the screen only", async ({ page }) => {
  await openPage(page);
  await page.locator("math-field").click();
  const key = (name: string) => page.locator(".keyboard").getByRole("button", { name, exact: true });
  await page.getByRole("button", { name: "Analiz", exact: true }).click();
  await key("integral").click();
  await page.getByRole("button", { name: "Sayılar" }).click();
  await key("x").click();
  await key("kare").click();
  await page.getByRole("button", { name: "Yeni satır" }).click();
  await expect(page.locator(".is-open .number")).toHaveText("2");
  await expect(page.locator("math-field")).toBeFocused();
  await key("eşittir").click();
  await key("kesir").click();
  await key("x").click();
  await key("kuvvet").click();
  await key("3").click();
  await key("sağa git").click();
  await key("sağa git").click();
  await key("3").click();
  await check(page);
  // the constant is missing, so the pen puts a gap mark there
  await expect(page.locator(".answer.shown")).toContainText("türevi aynı kalır");
  await expect(page.locator(".stroke-gap")).toHaveCount(1);
});

test("hints open one at a time, the correction goes into the line, and the work goes on", async ({ page }) => {
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "int_0^2 x e^(x^2) dx\nu = x^2, du = 2x dx\n= 1/2 int_0^2 e^u du\n= (e^2 - 1)/2");
  await check(page);
  await expect(page.locator(".answer.shown h2")).toHaveText("İlk hata 3. satırda.");
  await expect(page.locator(".answer")).toContainText("dedin");
  await expect(page.locator(".stroke-circle")).toHaveCount(1);
  await expect(page.locator(".hints li")).toHaveCount(0);
  await page.getByRole("button", { name: "İpucu" }).click();
  await expect(page.locator(".hints li")).toHaveCount(1);
  await expect(page.locator(".hints li").last()).toBeFocused();
  // the circle has shown where to look, so the first hint is already the rule
  await expect(page.locator(".hints")).toContainText("sınırlar eski kalmış");
  await page.getByRole("button", { name: "Bir ipucu daha" }).click();
  await page.getByRole("button", { name: "Bunu satıra yaz" }).click();
  // line 3 is right now and the next mistake shows up by itself
  await expect(page.locator(".answer.shown h2")).toHaveText("İlk hata 4. satırda.", { timeout: READY });
  await page.getByRole("button", { name: "Düzelt ve devam et" }).click();
  await expect(page.locator(".is-open .number")).toHaveText("4");
  await expect(page.locator("math-field")).toBeFocused();
  await page.keyboard.press("Control+A");
  await paste(page, "= (e^4 - 1)/2");
  await page.keyboard.press("Enter");
  await expect(page.locator(".praise")).toBeVisible({ timeout: READY });
  await expect(page.locator(".stroke-tick")).toHaveCount(3);
});

test("LaTeX and plain text of several lines can be pasted", async ({ page }) => {
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "\\int \\frac{1}{x}\\,dx\n= \\ln x + C");
  await expect(page.locator(".line")).toHaveCount(2);
  await check(page);
  await expect(page.locator(".answer.shown")).toContainText("tanımsız");
  await expect(page.locator(".stroke-circle")).toHaveCount(1);
});

test("a change during the check never gets the old verdict", async ({ page }) => {
  await page.route("**/engine/**/lib.zip", async (r) => { await new Promise((q) => setTimeout(q, 2500)); await r.continue(); });
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "int x^2 dx\n= 2x + C");
  await page.locator(".dock .main").click();
  await page.locator(".line").nth(1).locator(".written, math-field").first().click();
  await expect(page.locator("math-field")).toBeFocused();
  await page.keyboard.press("Control+A");
  await paste(page, "= x^3/3 + C");
  await page.waitForTimeout(9000);
  await expect(page.locator(".is-wrong")).toHaveCount(0);
  await check(page);
  await expect(page.locator(".praise")).toBeVisible();
});

test("keyboard of the computer only", async ({ page }) => {
  await openPage(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const inField = () => page.evaluate(() => document.activeElement?.tagName === "MATH-FIELD");
  for (let i = 0; i < 25 && !(await inField()); i++) await page.keyboard.press("Tab");
  expect(await inField()).toBe(true);
  await page.waitForTimeout(200);
  await page.keyboard.type("x=2+2", { delay: 40 });
  await page.keyboard.press("Enter");
  await expect(page.locator(".is-open .number")).toHaveText("2");
  await expect(page.locator("math-field")).toBeFocused();
  await page.keyboard.type("x=5", { delay: 40 });
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".is-open .number")).toHaveText("1");
  await expect(page.locator("math-field")).toBeFocused();
  await page.waitForTimeout(200);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".answer.shown")).toBeVisible({ timeout: READY });
  const hint = page.getByRole("button", { name: "İpucu" });
  for (let i = 0; i < 25 && !(await hint.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator(".hints li")).toHaveCount(1);
});

test("the graph follows the slider", async ({ page }) => {
  await openPage(page);
  await page.locator("math-field").click();
  await paste(page, "(x+3)^2\n= x^2 + 9");
  await check(page);
  const slider = page.getByRole("slider");
  await slider.fill("2");
  await expect(page.locator(".readout")).toContainText("25");
  await expect(page.locator(".readout")).toContainText("13");
  await expect(page.locator(".stroke-gap")).toHaveCount(1);
});

// Both come from the first student who tried the page on a phone.
test("the helix with the screen keys only: keys stay where they are, erasing gets through empty boxes", async ({ page }, info) => {
  await openPage(page, "/yaz?soru=analiz3-egri-1");
  await page.locator("math-field").click();
  let taps = 0;
  const key = async (name: string): Promise<void> => { taps++; await page.locator(".keyboard").getByRole("button", { name, exact: true }).click(); };
  const value = (): Promise<string> => page.locator("math-field").evaluate((m) => (m as unknown as { value: string }).value);
  await key("karekök");
  await key("üç bileşenli vektör");
  for (let k = 0; k < 6 && (await value()); k++) await key("Sil");
  expect(await value()).toBe("");
  taps = 0;
  // the equals sign comes with r'(t), sine starts with t, and one step goes to the next empty box
  for (const k of ["r’nin türevi", "üç bileşenli vektör", "eksi", "sinüs", "sağa git", "kosinüs", "sağa git", "1"]) await key(k);
  await key("Yeni satır");
  const place = async (): Promise<number> => (await page.locator(".keyboard").getByRole("button", { name: "eşittir", exact: true }).boundingBox())!.y;
  for (const k of ["boy", "r’nin türevi", "sağa git", "1"]) await key(k);
  await check(page);
  await expect(page.locator(".answer.shown")).toContainText("doğru değer");
  await page.getByRole("button", { name: "Düzelt ve devam et" }).click();
  await page.waitForTimeout(800);
  const before = await place();
  await key("karekök"); // the wrong side is selected, so this replaces it
  if (info.project.name === "phone") expect(Math.abs((await place()) - before)).toBeLessThan(2);
  await key("2");
  expect(await value()).toMatch(/=\\sqrt\{?2\}?$/);
  await check(page);
  await expect(page.locator(".praise")).toBeVisible({ timeout: READY });
  taps += 3; // check, correct, check
  console.log(`${info.project.name}: ${taps} taps for the helix, mistake and correction included`);
  expect(taps).toBeLessThan(20);
});

test("sine takes its letter along, and parts of the line above can be taken over", async ({ page }) => {
  await openPage(page, "/yaz?soru=analiz3-egri-3");
  await page.locator("math-field").click();
  const key = (name: string): Promise<void> => page.locator(".keyboard").getByRole("button", { name, exact: true }).click();
  const value = (): Promise<string> => page.locator("math-field").evaluate((m) => (m as unknown as { value: string }).value.replace(/\\(?:left|right)|[\s{}]/g, ""));
  for (const k of ["sinüs", "artı", "kosinüs", "2"]) await key(k);
  expect(await value()).toBe("\\sin(t)+\\cos(2t)");
  while (await value()) await key("Geri al");
  await paste(page, "r'(t) = (-sin t, cos t, 1)");
  await key("Yeni satır");
  await expect(page.locator(".is-open .number")).toHaveText("2");
  await key("T(t)");
  await key("Üst satırdan al");
  await page.locator(".pieces button").nth(1).click();
  expect(await value()).toContain("T(t)=(-\\sint,\\;\\cost,\\;1)");
  await page.goto("/yaz?soru=analiz3-soz-1");
  await page.locator("math-field").waitFor();
  await key("Sorudan al");
  await expect(page.locator(".pieces button")).toHaveCount(1); // the constraint would give the set-up away
});
