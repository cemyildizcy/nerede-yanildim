import assert from "node:assert/strict";
import { test } from "node:test";
import katex from "katex";
import { PROOFS, ready } from "../../lib/proofs.ts";

const print = (s: string): void => s.split("$").forEach((p, i) => { if (i % 2) katex.renderToString(p, { throwOnError: true, strict: false }); });

test("every proof can be finished in every order the graph allows, and never earlier", () => {
  for (const p of PROOFS) {
    const ids = p.steps.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, p.id);
    let orders = 0;
    const walk = (done: string[]): void => {
      const next = ready(p, done);
      if (done.length < ids.length) assert.ok(next.length, `${p.id} stuck after ${done.join(" ")}`);
      else { orders++; assert.equal(done.at(-1), ids.at(-1), `${p.id}: the conclusion has to come last`); }
      for (const s of next) walk([...done, s.id]);
    };
    walk([]);
    assert.ok(orders >= 1, p.id);
    // the order in the file is one of them
    for (const [i, s] of p.steps.entries()) assert.ok(s.needs.every((n) => ids.indexOf(n) >= 0 && ids.indexOf(n) < i), `${p.id} ${s.id}`);
    assert.ok(p.flawed.bad < p.flawed.lines.length);
  }
});

test("every sentence exists in both languages and its maths can be printed", () => {
  for (const p of PROOFS) for (const lang of ["tr", "en"] as const) {
    for (const s of [p.name, p.claim, p.stray.text, p.stray.no, p.flawed.claim, p.flawed.why, ...p.flawed.lines, ...p.steps.map((q) => q.text)]) { assert.ok(s[lang].length > 2); print(s[lang]); }
    for (const q of p.steps) if (q.why) { assert.equal(new Set(q.why[lang]).size, 3); q.why[lang].forEach(print); }
  }
});
