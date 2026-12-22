// What the student reads: verdict, proof, name of the mistake and correction, in both languages.
import assert from "node:assert/strict";
import { test } from "node:test";
import katex from "katex";
import { KINDS } from "../../lib/kinds.ts";
import { fixLatex, kindText, noteText, proofSentences, unsureText } from "../../lib/messages.ts";
import type { Verdict } from "../../lib/messages.ts";
import { solve } from "./engine.ts";

async function last(...lines: string[]): Promise<Verdict> {
  const out = (await solve(...lines)) as unknown as Verdict[];
  return out.find((v) => v.status === "wrong") ?? out[out.length - 1];
}
function readable(v: Verdict): void {
  for (const lang of ["tr", "en"] as const) {
    const all = [...proofSentences(v, 1, lang), ...(kindText(v, lang) ? Object.values(kindText(v, lang)!) : []), ...noteText(v, lang)];
    for (const s of all) {
      assert.doesNotMatch(s, /\bundefined\$|= *undefined|\bnull\b|NaN|\[object/, s);
      s.split("$").forEach((p, i) => { if (i % 2) katex.renderToString(p, { throwOnError: true, strict: false }); });
      assert.equal(s.split("$").length % 2, 1, s);
    }
    const f = fixLatex(v, null, lang);
    if (f) katex.renderToString(f, { throwOnError: true, strict: false });
  }
}

const CASES: [lines: string[], kind: string, proof: string][] = [
  [["(x+1)^2", "= x^2 + 1"], "square_of_sum", "values"],
  [["3(x-2) - 2(x-5)", "= 3x - 6 - 2x - 10"], "minus_bracket", "values"],
  [["sqrt(x^2)", "= x"], "root_of_square", "values"],
  [["ln(x^2)", "= 2 ln x"], "log_domain", "domain"],
  [["d/dx (sin(3x))", "= cos(3x)"], "chain_rule", "values"],
  [["int 1/x dx", "= ln x + C"], "absolute_value", "domain"],
  [["int x^2 dx", "= x^3/3"], "constant", "constant"],
  [["int e^(2x) dx", "= e^(2x) + C"], "inner_factor", "derivative"],
  [["x^2 = 3x", "x = 3"], "divided_by_zero", "lost"],
  [["sqrt(x+2) = x", "x + 2 = x^2", "x = 2 veya x = -1"], "false_root", "added"],
  [["x/(x-1) = 1/(x-1)", "x = 1"], "undefined_root", "added"],
  [["2x + 3 = 7", "2x = 10"], "moved_sign", "lost"],
  [["int_(-1)^1 1/x^2 dx", "= -2"], "improper", "values"],
  [["lim_(x->0) |x|/x", "= 1"], "sides_differ", "values"],
  [["lim_(x->0) (x+1)/(x+2)", "= lim_(x->0) 1/1"], "lhopital", "values"],
  [["[1, 2; 3, 4] * [5, 6; 7, 8]", "= [5, 12; 21, 32]"], "matrix_entrywise", "entry"],
  [["det([1, 2; 3, 4])", "= 1*4 + 2*3"], "det_sign", "values"],
  [["[1, 2 | 5; 3, 4 | 11]", "R2 -> R2 - 3R1 : [1, 2 | 5; 0, -2 | 4]"], "row_slip", "row"],
  [["[1, 2 | 5; 3, 4 | 11]", "~ [1, 2 | 5; 0, -2 | 4]"], "row_slip", "row_vector"],
  [["x^2 + x - 1 = 0", "Δ = 1 - 4 = -3"], "discriminant", "discriminant"],
];

test("named mistakes come with a readable proof", async () => {
  for (const [lines, kind, proof] of CASES) {
    const v = await last(...lines);
    assert.equal(v.status, "wrong", lines.join(" / "));
    assert.equal(v.kind, kind, lines.join(" / "));
    assert.equal(v.proof?.type, proof, lines.join(" / "));
    assert.ok(proofSentences(v, 1, "tr").length > 0);
    readable(v);
  }
});

test("no name is given when it can't be established", async () => {
  const v = await last("d/dx int_0^(x^2) cos t dt", "= cos(x^2)");
  assert.equal(v.status, "wrong");
  assert.equal(v.kind, undefined);
});

test("doubt has a reason", async () => {
  for (const [lines, code] of [[["1/2x", "= 1/(2x)"], "ambiguous"], [["sin 30", "= 1/2"], "degrees"], [["d/dx (log x)", "= 1/x"], "log_base"], [["1/3", "= 0.33"], "rounded"], [["x + y = 3", "x - y = 1"], "system_lines"]] as const) {
    const v = await last(...lines);
    assert.equal(v.status, "unsure");
    assert.equal(v.code, code);
    assert.ok(unsureText(v, "tr").length > 20 && unsureText(v, "en").length > 20);
  }
});

test("every name and hint exists in both languages and its maths can be printed", () => {
  for (const [k, e] of Object.entries(KINDS)) for (const lang of ["tr", "en"] as const) for (const s of e[lang]) {
    assert.ok(s.length > 5, k);
    s.split("$").forEach((p, i) => { if (i % 2) katex.renderToString(p, { throwOnError: true, strict: false }); });
  }
});
