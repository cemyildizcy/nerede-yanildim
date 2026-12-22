// Page side of the worker: start it once, ask it, stop it when it takes too long.
import type { Verdict } from "./messages.ts";
import type { Call } from "./courses.ts";
import type { ParsedLine } from "./math/ast.ts";

export type EngineState = "idle" | "loading" | "ready" | "failed";
const LIMIT_MS = 60_000;

export class Engine {
  private worker: Worker | null = null;
  private pending: { id: number; done: (v: Verdict[] | null) => void; timer: number } | null = null;
  private next = 1;
  state: EngineState = "idle";
  private onState: (s: EngineState) => void;
  constructor(onState: (s: EngineState) => void) { this.onState = onState; }

  private set(s: EngineState): void { this.state = s; this.onState(s); }

  warm(): void {
    if (this.worker) return;
    this.set("loading");
    const w = new Worker("/check-worker.js", { type: "module" });
    this.worker = w;
    w.onmessage = ({ data }) => {
      if (w !== this.worker) return;
      if (data.type === "ready") this.set("ready");
      else if (data.type === "failed") this.fail();
      else if (this.pending && data.id === this.pending.id) {
        this.set("ready");
        this.finish(Array.isArray(data.out) ? data.out : null);
      }
    };
    w.onerror = () => { if (w === this.worker) this.fail(); };
    w.postMessage({ type: "warm" });
  }

  /** null when it was stopped or could not run */
  check(lines: ParsedLine[] | Call): Promise<Verdict[] | null> {
    this.finish(null);
    this.warm();
    return new Promise((done) => {
      const id = this.next++;
      this.pending = { id, done, timer: window.setTimeout(() => this.stop(), LIMIT_MS) };
      this.worker!.postMessage({ type: "check", id, lines: JSON.stringify(lines) });
    });
  }

  stop(): void {
    this.worker?.terminate();
    this.worker = null;
    this.set("idle");
    this.finish(null);
  }

  private fail(): void {
    this.worker?.terminate();
    this.worker = null;
    this.set("failed");
    this.finish(null);
  }

  private finish(v: Verdict[] | null): void {
    const p = this.pending;
    this.pending = null;
    if (p) { window.clearTimeout(p.timer); p.done(v); }
  }
}
