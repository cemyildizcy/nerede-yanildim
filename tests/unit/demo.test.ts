import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO } from "../../lib/demo.ts";
import { solve } from "./engine.ts";

test("the first screen shows what the engine really says", async () => {
  const out = await solve(...DEMO.lines);
  const k = out.findIndex((v) => v.status === "wrong");
  assert.equal(k, DEMO.wrong);
  assert.equal(out[k].kind, DEMO.verdict.kind);
  assert.deepEqual(out[k].fix, DEMO.verdict.fix);
});
