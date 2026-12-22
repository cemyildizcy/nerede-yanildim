import assert from "node:assert/strict";
import { test } from "node:test";
import { BANK, TOPICS } from "../../lib/bank.ts";
import { solve } from "./engine.ts";

test("at least 60 questions, every model solution is right line by line", async () => {
  assert.ok(BANK.length >= 60, String(BANK.length));
  assert.equal(new Set(BANK.map((q) => q.ask)).size, BANK.length);
  for (const t of Object.keys(TOPICS)) assert.ok(BANK.filter((q) => q.topic === t).length >= 10, t);
  const bad: string[] = [];
  for (const q of BANK) {
    const out = await solve(q.ask, ...q.solution);
    out.forEach((v, i) => { if (!["right", "given"].includes(v.status)) bad.push(`${q.id} line ${i}: ${[q.ask, ...q.solution][i]} -> ${v.status}/${v.code}`); });
  }
  assert.deepEqual(bad, []);
});
