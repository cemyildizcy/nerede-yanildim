// The solution that is corrected on the first screen. tests/unit/demo.test.ts checks it against the engine.
import type { Lang } from "./kinds.ts";
import type { Verdict } from "./messages.ts";

export const DEMO = {
  lines: ["int_0^2 x e^(x^2) dx", "u = x^2, du = 2x dx", "= 1/2 int_0^2 e^u du", "= (e^2 - 1)/2"],
  wrong: 2,
  verdict: {
    status: "wrong", code: "differs", kind: "bounds_kept", segment: 0,
    fix: { t: "mul", a: [{ t: "div", a: { t: "num", v: "1" }, b: { t: "num", v: "2" } }, { t: "int", a: { t: "pow", a: { t: "const", n: "e" }, b: { t: "sym", n: "u" } }, x: "u", lo: { t: "num", v: "0" }, hi: { t: "num", v: "4" } }] },
  } as Verdict,
  note: { tr: "x 2 olunca u 4 olur. Sınırlar da değişmeli!", en: "When x is 2, u is 4. The bounds must change too!" } satisfies Record<Lang, string>,
};
