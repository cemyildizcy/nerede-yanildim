// The time limit covers the calculation, not the download.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { Engine } from "../../lib/engine.ts";

test("a slow download does not use up the time limit", async () => {
  let worker: { onmessage?: (e: { data: unknown }) => void; terminated: boolean } | null = null;
  Object.assign(globalThis, {
    window: globalThis,
    Worker: class { terminated = false; constructor() { worker = this; } postMessage(): void {} terminate(): void { this.terminated = true; } },
  });
  mock.timers.enable({ apis: ["setTimeout"] });
  const engine = new Engine(() => {});
  const answer = engine.check([]);
  mock.timers.tick(600_000); // ten minutes of downloading
  assert.equal(worker!.terminated, false);
  worker!.onmessage!({ data: { type: "ready" } });
  mock.timers.tick(59_000);
  assert.equal(worker!.terminated, false);
  mock.timers.tick(2_000);
  assert.equal(await answer, null);
  assert.equal(engine.timedOut, true);
  mock.timers.reset();
});
