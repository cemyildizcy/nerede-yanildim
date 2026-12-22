// A line opened in the visual editor must come back as the same tree.
import assert from "node:assert/strict";
import { test } from "node:test";
import { editLatex } from "../../lib/math/latex.ts";
import { parseLine } from "../../lib/math/parse.ts";
import { loadCases } from "../../tools/cases.ts";

test("every line of the test sets survives printing and reading", () => {
  let n = 0;
  const bad: string[] = [];
  for (const f of ["own-cases.txt", "own-cases-2.txt", "hard-truths.txt", "blind-a.json", "blind-b.json"]) {
    for (const c of loadCases(`tests/data/${f}`)) for (const line of c.lines) {
      const p = parseLine(line);
      if (!p.ok) continue;
      n++;
      const tex = editLatex(p.stmt, { or: "veya", none: "çözüm yok" });
      const q = parseLine(tex);
      // a product inside a product is the same product
      const flat = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map(flat);
        if (!v || typeof v !== "object") return v;
        const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, flat(x)])) as { t?: string; a?: { t?: string; a?: unknown[] }[] };
        if (o.t === "mul") o.a = o.a!.flatMap((x) => (x.t === "mul" ? (x.a as typeof o.a & object) : [x]));
        // a minus on any factor is a minus on the product
        const parts = o.t === "mul" ? (o.a as { t?: string; a?: unknown }[]) : [];
        const i = parts.findIndex((q) => q.t === "neg");
        if (i >= 0) return flat({ t: "neg", a: { t: "mul", a: parts.map((q, k) => (k === i ? q.a : q)) } });
        const inner = o as unknown as { t?: string; a?: { t?: string; a?: unknown } };
        if (inner.t === "neg" && inner.a?.t === "neg") return inner.a.a;
        return o;
      };
      const plain = (s: unknown): string => JSON.stringify(flat(s)).replaceAll('"v":"1.0"', '"v":"1"');
      if (!q.ok || plain(q.stmt) !== plain(p.stmt)) bad.push(`${line}   ->   ${tex}   ${q.ok ? "" : q.code + " " + q.detail}`);
    }
  }
  assert.ok(n > 1500);
  assert.deepEqual(bad.slice(0, 40), [], `${bad.length} of ${n}`);
});

test("what the visual editor writes is read", () => {
  const same = (a: string, b: string): void => { const p = parseLine(a), q = parseLine(b); assert.ok(p.ok, `${a}: ${p.ok ? "" : p.code}`); assert.ok(q.ok); assert.deepEqual(p.stmt, q.stmt, a); };
  same("\\int_0^1\\!x^2\\, \\mathrm{d}x", "int_0^1 x^2 dx");
  same("\\int x\\exponentialE^{2x}\\differentialD x", "int x e^(2x) dx");
  same("\\left(x+1\\right)^2", "(x+1)^2");
  same("\\mleft(x+1\\mright)^2", "(x+1)^2");
  same("x=2\\text{ veya }x=3", "x = 2 veya x = 3");
  same("\\sqrt{x+1}=\\frac12", "sqrt(x+1) = 1/2");
  same("\\left|x-1\\right|=3", "|x-1| = 3");
  assert.equal((parseLine("x+\\placeholder{}") as { code: string }).code, "missing_operand");
});
