// Every spelling the Help page shows, typed key by key, gives the formula it shows.
import { expect, test } from "@playwright/test";
import { HELP } from "../../lib/help.ts";
import { courseOf, parseLine } from "../../lib/math/parse.ts";
import { openPage } from "./tools.ts";

/** the last three rows are about groups, the ones before about space curves: a single line doesn't always show it */
const examples = new Map((["tr", "en"] as const).flatMap((lang) => HELP[lang].spelling.flatMap(([, s], row, rows) => s.split(/\s{3,}/).map((q) => {
  // a question and a reading direction are written after something
  const text = q.replace("...", "2x").replace(/^(.*\?)$/u, (w) => `${/crit|kritik/.test(w) ? "f(x,y) = x^2 + y^2" : "r(t) = (t, t^2, t^3)"}, ${w}`).replace(/^(right to left|sağdan sola)$/u, "(1 2)(2 3) = (1 2 3) $1");
  return [text, courseOf([text]) ?? (row >= rows.length - 3 ? "group" as const : undefined)] as const;
}))));

test("the Help page's spellings survive a real keyboard", async ({ page, isMobile }) => {
  test.skip(isMobile, "a real keyboard");
  test.setTimeout(240_000);
  const broken: string[] = [];
  await openPage(page);
  for (const [text, course] of examples) {
    const want = parseLine(text, course);
    if (!want.ok) { broken.push(`not read as typed text: ${text}`); continue; }
    // a fresh sheet: the same address again would keep the lines, as a reload does
    await page.goto("about:blank");
    await openPage(page);
    await page.locator("math-field").click();
    await expect(page.locator("math-field")).toBeFocused();
    await page.waitForTimeout(250);
    await page.keyboard.type(text, { delay: 15 });
    await page.waitForTimeout(80);
    const latex = await page.locator("math-field").evaluate((el) => (el as unknown as { getValue(f: string): string }).getValue("latex"));
    const got = parseLine(latex, course);
    if (!got.ok || JSON.stringify(got.stmt) !== JSON.stringify(want.stmt)) broken.push(`${text}  ->  ${latex}`);
  }
  expect(broken).toEqual([]);
});
