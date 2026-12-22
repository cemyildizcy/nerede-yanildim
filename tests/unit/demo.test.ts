import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMOS } from "../../lib/demo.ts";
import { solve } from "./engine.ts";

test("the first screen shows what the engine really says", async () => {
  for (const d of DEMOS) {
    const out = await solve(...d.lines);
    assert.equal(out.findIndex((v) => v.status === "wrong"), d.wrong, d.lines[0]);
    assert.ok(out.slice(0, d.wrong).every((v) => v.status === "right" || v.status === "given"));
    assert.equal(out[d.wrong].kind, d.verdict.kind);
    assert.deepEqual(out[d.wrong].fix, d.verdict.fix);
  }
});
