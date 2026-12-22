// The solutions that are corrected on the first screen. tests/unit/demo.test.ts checks them against the engine.
import type { Lang } from "./kinds.ts";
import type { Verdict } from "./messages.ts";
import type { Course } from "./math/ast.ts";

export type Demo = { course: Course; name: Record<Lang, string>; lines: string[]; wrong: number; verdict: Verdict; note: Record<Lang, string> };
export const DEMOS: Demo[] = [
  {
    course: "space", name: { tr: "Analiz III", en: "Analysis III" },
    lines: ["r(t) = (cos t, sin t, t)", "r'(t) = (-sin t, cos t, 1)", "|r'(t)| = 1", "T(t) = (-sin t, cos t, 1)"],
    wrong: 2,
    verdict: { status: "wrong", code: "differs", kind: "norm_component", segment: 0, fix: { t: "fn", n: "sqrt", a: [{ t: "num", v: "2" }] } },
    note: { tr: "Üçüncü bileşen de sayılır: hız kök 2.", en: "The third component counts too: the speed is root 2." },
  },
  {
    course: "group", name: { tr: "Modern Cebir", en: "Modern Algebra" },
    lines: ["f: Z_12 -> Z_4, f(x) = x mod 4", "ker f = {0, 4, 8}", "|Z_12/ker f| = 12/3 = 4", "Z_12/ker f ≅ Z_2 × Z_2"],
    wrong: 3,
    verdict: { status: "wrong", code: "claim", kind: "iso_order" },
    note: { tr: "1 + ker f in mertebesi 4. Bu grup devirli!", en: "1 + ker f has order 4. This group is cyclic!" },
  },
];
