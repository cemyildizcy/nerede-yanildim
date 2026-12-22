import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLine } from "../../lib/math/parse.ts";

const tex = (s: string): string => { const p = parseLine(s); assert.ok(p.ok, `${s}: ${p.ok ? "" : p.code}`); return p.latex; };
const same = (a: string, b: string): void => {
  const p = parseLine(a), q = parseLine(b);
  assert.ok(p.ok && q.ok, `${a} | ${b}`);
  assert.deepEqual(p.stmt, q.stmt);
};

test("plain text and LaTeX give the same tree", () => {
  same("(x+1)/(x-1)", "\\frac{x+1}{x-1}");
  same("int_0^1 x^2 dx", "\\int_{0}^{1} x^{2} \\, dx");
  same("lim_(x->0) sin(x)/x", "\\lim_{x \\to 0} \\frac{\\sin(x)}{x}");
  same("[1, 2; 3, 4]", "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}");
  same("x + y = 3; x - y = 1", "\\begin{cases} x + y = 3 \\\\ x - y = 1 \\end{cases}");
  same("sqrt(x) >= 2", "\\sqrt{x} \\ge 2");
  same("x²+1", "x^2+1".replace("^2", "^(2)"));
  same("d/dx (x^2)", "\\frac{d}{dx}\\left(x^2\\right)");
});

test("usual reading of ambiguous writing, with the other reading kept", () => {
  assert.equal(tex("1/2x"), "\\frac{1}{2}x");
  assert.equal(tex("sin 2x cos x"), "\\sin 2x \\, \\cos x");
  assert.equal(tex("-x^2"), "-x^{2}");
  assert.equal(tex("2^3^2"), "2^{3^{2}}");
  for (const s of ["1/2x", "e^2x", "sin x/2", "x = 1,5"]) { const p = parseLine(s); assert.ok(p.ok && p.alts.length > 0, s); }
  for (const s of ["1/2 x", "x^2 + 1", "sin(x)/2"]) { const p = parseLine(s); assert.ok(p.ok && p.alts.length === 0, s); }
});

test("alternatives, systems, solution sets, empty set", () => {
  for (const s of ["x = 2 veya x = 3", "x = 2 or x = 3", "x = 2, x = 3", "x = 2, 3", "Ç = {2, 3}", "x_1 = 2 ya da x_1 = 3"]) { const p = parseLine(s); assert.ok(p.ok && p.stmt.or.length === 2, s); }
  for (const s of ["x + y = 3; x - y = 1", "x = 2, y = 3", "y = x^2; y = x + 2"]) { const p = parseLine(s); assert.ok(p.ok && p.stmt.or.length === 1 && p.stmt.or[0].length === 2, s); }
  for (const s of ["çözüm yok", "Çözüm yoktur", "no solution", "∅", "Ç = {}"]) { const p = parseLine(s); assert.ok(p.ok && p.stmt.empty, s); }
  const pm = parseLine("x = 1 ± sqrt(2)");
  assert.ok(pm.ok && pm.stmt.or.length === 2);
});

test("row operations are read with the matrix", () => {
  for (const s of ["R2 -> R2 - 3R1 : [1, 2; 0, -2]", "R2 - 3R1 -> R2 : [1, 2; 0, -2]", "R_2 \\to R_2 - 3R_1 : [1, 2; 0, -2]", "S2 -> S2 - 3S1 : [1, 2; 0, -2]", "[1, 2; 0, -2] (R2 -> R2 - 3R1)"]) {
    const p = parseLine(s);
    assert.ok(p.ok && p.stmt.ops.length === 1 && p.stmt.ops[0].k === "set" && p.stmt.ops[0].i === 2, s);
  }
});

test("errors say what is missing", () => {
  const code = (s: string): string => { const p = parseLine(s); return p.ok ? "ok" : p.code; };
  assert.equal(code("int x^2"), "missing_dx");
  assert.equal(code("(x + 1"), "unclosed");
  assert.equal(code("x +"), "missing_operand");
  assert.equal(code("[1, 2; 3]"), "bad_matrix");
  assert.equal(code("x^500"), "too_big");
  assert.equal(code("x = ş"), "unknown_word");
});
