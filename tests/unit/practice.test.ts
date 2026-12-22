import assert from "node:assert/strict";
import { test } from "node:test";
import { KINDS } from "../../lib/kinds.ts";
import { practice, PRACTISED } from "../../lib/practice.ts";
import { solve } from "./engine.ts";

test("generated questions are solvable and their solutions are right", async () => {
  const bad: string[] = [];
  let n = 0;
  for (const kind of new Set(PRACTISED)) {
    assert.ok(KINDS[kind], `unknown kind ${kind}`);
    for (const seed of [11, 502]) for (const p of practice(kind, [], seed, 3)) {
      n++;
      const out = await solve(p.ask, ...p.solution);
      if (out.some((v) => !["right", "given"].includes(v.status))) bad.push(`${kind}: ${[p.ask, ...p.solution].join(" ;; ")} -> ${out.map((v) => v.status + "/" + v.code).join(" ")}`);
    }
  }
  assert.ok(n > 200);
  assert.deepEqual(bad, []);
});
