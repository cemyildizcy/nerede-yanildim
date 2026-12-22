// Every line of the test sets goes through the real visual editor and must come back with the same meaning.
import { expect, test } from "@playwright/test";
import { editLatex } from "../../lib/math/latex.ts";
import { parseLine } from "../../lib/math/parse.ts";
import { loadCases } from "../../tools/cases.ts";
import { openPage } from "./tools.ts";

test("the visual editor doesn't change what a line means", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const files = ["own-cases.txt", "own-cases-2.txt", "blind-a.json", "blind-b.json", "review-right.txt"];
  const lines = [...new Set(files.flatMap((f) => loadCases(`tests/data/${f}`)).flatMap((c) => c.lines))].filter((l) => parseLine(l).ok);
  const tex = lines.map((l) => { const p = parseLine(l); return p.ok ? editLatex(p.stmt, { or: "veya", none: "çözüm yok" }) : ""; });
  await openPage(page);
  const back = await page.evaluate((list) => {
    const mf = document.querySelector("math-field") as HTMLElement & { value: string; getValue: (f: string) => string };
    return list.map((t) => { mf.value = t; return mf.getValue("latex"); });
  }, tex);
  const flat = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(flat);
    if (!v || typeof v !== "object") return v;
    const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, flat(x)])) as { t?: string; a?: { t?: string; a?: unknown }[] };
    if (o.t === "mul") {
      o.a = o.a!.flatMap((x) => (x.t === "mul" ? (x.a as typeof o.a & object) : [x]));
      const i = o.a.findIndex((q) => q.t === "neg");
      if (i >= 0) return flat({ t: "neg", a: { t: "mul", a: o.a.map((q, k) => (k === i ? q.a : q)) } });
    }
    const inner = o as unknown as { t?: string; a?: { t?: string; a?: unknown } };
    return inner.t === "neg" && inner.a?.t === "neg" ? inner.a.a : o;
  };
  const bad: string[] = [];
  lines.forEach((l, i) => {
    const p = parseLine(l), q = parseLine(back[i]);
    if (!p.ok || !q.ok || JSON.stringify(flat(p.stmt)) !== JSON.stringify(flat(q.stmt))) bad.push(`${l}  ->  ${back[i]}  ${q.ok ? "" : `${q.code} ${q.detail}`}`);
  });
  console.log(`${lines.length} different lines through the editor, ${bad.length} changed`);
  expect(bad.slice(0, 25)).toEqual([]);
});
