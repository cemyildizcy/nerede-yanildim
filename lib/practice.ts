// New questions that invite the same mistake again. The page shows one only after the engine has
// accepted its model solution line by line (components/desk/More.tsx).
import { BANK } from "./bank.ts";
import type { Topic } from "./bank.ts";

export type Practice = { ask: string; solution: string[] };
type Dice = { int: (a: number, b: number) => number; of: <X>(list: X[]) => X };

function dice(seed: number): Dice {
  let s = seed % 2147483647 || 1;
  const next = (): number => (s = (s * 48271) % 2147483647) / 2147483647;
  return { int: (a, b) => a + Math.floor(next() * (b - a + 1)), of: (list) => list[Math.floor(next() * list.length)] };
}
const S = (n: number): string => (n < 0 ? `- ${-n}` : `+ ${n}`);
/** a x + b without 1x, + -3 or + 0 */
const lin = (a: number, b: number, x = "x"): string => `${a === 1 ? "" : a === -1 ? "-" : a}${x}${b ? ` ${S(b)}` : ""}`;
const two = (d: Dice): [number, number] => { const a = d.int(1, 6); let b = d.int(-6, 6); while (b === 0 || b === a) b = d.int(-6, 6); return [a, b]; };

const square = (d: Dice): Practice => { const a = d.int(2, 7), b = d.int(1, 6); return { ask: `(x + ${a})^2 - (x - ${b})^2`, solution: [`= x^2 + ${2 * a}x + ${a * a} - (x^2 - ${2 * b}x + ${b * b})`, `= ${2 * a + 2 * b}x ${S(a * a - b * b)}`] }; };
const bracket = (d: Dice): Practice => { const a = d.int(4, 8), b = d.int(1, 5), c = d.int(2, 3), e = d.int(1, 6); return { ask: `${a}(x - ${b}) - ${c}(x - ${e})`, solution: [`= ${a}x - ${a * b} - ${c}x + ${c * e}`, `= ${lin(a - c, c * e - a * b)}`] }; };
const cancel = (d: Dice): Practice => { const a = d.int(2, 7), b = d.int(1, 6); return { ask: `(x^2 + ${a + b}x + ${a * b})/(x + ${a})`, solution: [`= (x + ${a})(x + ${b})/(x + ${a})`, `= x + ${b}`] }; };
const roots = (d: Dice): Practice => { const a = d.int(2, 9); return { ask: `sqrt(x^2 - ${2 * a}x + ${a * a})`, solution: [`= sqrt((x - ${a})^2)`, `= |x - ${a}|`] }; };
const logs = (d: Dice): Practice => { const a = d.int(2, 6), k = d.int(2, 5); return { ask: `ln(${a ** 2} * e^(${k}x))`, solution: [`= ln(${a ** 2}) + ln(e^(${k}x))`, `= 2 ln ${a} + ${k}x`] }; };
const powers = (d: Dice): Practice => { const a = d.int(2, 5), b = d.int(2, 4), c = d.int(2, 5); return { ask: `(x^${a})^${b} * x^${c}`, solution: [`= x^${a * b} * x^${c}`, `= x^${a * b + c}`] }; };
const move = (d: Dice): Practice => { const a = d.int(3, 7), b = d.int(1, 9), x = d.int(-6, 6) || 2, c = d.int(1, a - 1); return { ask: `${a}x + ${b} = ${c === 1 ? "" : c}x ${S(a * x + b - c * x)}`, solution: [`${a - c === 1 ? "" : a - c}x = ${(a - c) * x}`, `x = ${x}`] }; };
const lost = (d: Dice): Practice => {
  const a = d.int(2, 9);
  return d.of<Practice>([
    { ask: `x^2 = ${a}x`, solution: [`x(x - ${a}) = 0`, `x = 0 veya x = ${a}`] },
    { ask: `x^3 = ${a * a}x`, solution: [`x(x^2 - ${a * a}) = 0`, `x = 0, x = ${a}, x = -${a}`] },
    { ask: `(x - ${a})(x + 3) = 5(x - ${a})`, solution: [`(x - ${a})(x - 2) = 0`, a === 2 ? "x = 2" : `x = ${a} veya x = 2`] },
    { ask: `(x - ${a})^2 = 16`, solution: [`x - ${a} = 4 veya x - ${a} = -4`, `x = ${a + 4} veya x = ${a - 4}`] },
  ]);
};
const fake = (d: Dice): Practice => {
  const good = d.int(2, 7), bad = -d.int(1, good - 1); // x^2 - (good+bad)x + good*bad = 0
  const p = good + bad, q = -good * bad;
  return { ask: `sqrt(${lin(p, q)}) = x`, solution: [`${lin(p, q)} = x^2`, `(x - ${good})(x + ${-bad}) = 0`, `x = ${good}`] };
};
const chain = (d: Dice): Practice => {
  const a = d.int(2, 7), n = d.int(3, 6), b = d.int(1, 6);
  return d.of<Practice>([
    { ask: `f(x) = sin(${a}x)`, solution: [`f'(x) = ${a}cos(${a}x)`] },
    { ask: `f(x) = (${a}x + ${b})^${n}`, solution: [`f'(x) = ${n}(${a}x + ${b})^${n - 1} * ${a}`, `f'(x) = ${n * a}(${a}x + ${b})^${n - 1}`] },
    { ask: `f(x) = e^(${a}x^2)`, solution: [`f'(x) = ${2 * a}x e^(${a}x^2)`] },
    { ask: `f(x) = ln(x^2 + ${b})`, solution: [`f'(x) = 2x/(x^2 + ${b})`] },
  ]);
};
const product = (d: Dice): Practice => { const n = d.int(2, 5); const [f, g] = d.of([["sin x", "cos x"], ["e^x", "e^x"], ["ln x", "1/x"]]); return { ask: `f(x) = x^${n} ${f}`, solution: [`f'(x) = ${n}x^${n - 1} ${f} + x^${n} * ${g}`] }; };
const quotient = (d: Dice): Practice => { const [a, b] = two(d); return { ask: `f(x) = (${lin(a, b)})/(x + 7)`, solution: [`f'(x) = (${a === 1 ? "" : a}(x + 7) - (${lin(a, b)}))/(x + 7)^2`, `f'(x) = ${7 * a - b}/(x + 7)^2`] }; };
const anti = (d: Dice): Practice => {
  const a = d.int(2, 7), n = d.int(2, 5);
  return d.of<Practice>([
    { ask: `int e^(${a}x) dx`, solution: [`= 1/${a} e^(${a}x) + C`] },
    { ask: `int cos(${a}x) dx`, solution: [`= 1/${a} sin(${a}x) + C`] },
    { ask: `int sin(${a}x) dx`, solution: [`= -1/${a} cos(${a}x) + C`] },
    { ask: `int (x^${n} + ${a}) dx`, solution: [`= x^${n + 1}/${n + 1} + ${a}x + C`] },
  ]);
};
const absolute = (d: Dice): Practice => { const a = d.int(2, 9), k = d.int(2, 6); return { ask: `int ${k}/(x - ${a}) dx`, solution: [`= ${k} ln|x - ${a}| + C`] }; };
const bounds = (d: Dice): Practice => {
  const b = d.int(1, 3), c = d.int(1, 5);
  return d.of<Practice>([
    { ask: `int_0^${b} 2x e^(x^2) dx`, solution: ["u = x^2", "du = 2x dx", `= int_0^${b * b} e^u du`, `= e^${b * b} - 1`] },
    { ask: `int_0^${b} 2x (x^2 + ${c})^2 dx`, solution: [`u = x^2 + ${c}`, "du = 2x dx", `= int_${c}^(${b * b + c}) u^2 du`, `= [u^3/3]_${c}^(${b * b + c})`] },
    { ask: `int_1^${b + 1} 1/(${c + 1}x) dx`, solution: [`u = ${c + 1}x`, `du = ${c + 1} dx`, `= 1/${c + 1} int_${c + 1}^(${(c + 1) * (b + 1)}) 1/u du`, `= 1/${c + 1} ln(${b + 1})`] },
  ]);
};
const definite = (d: Dice): Practice => { const a = d.int(1, 3), b = d.int(4, 6); return { ask: `int_${a}^${b} 2x dx`, solution: [`= [x^2]_${a}^${b}`, `= ${b * b} - ${a * a}`, `= ${b * b - a * a}`] }; };
const improper = (d: Dice): Practice => { const a = d.int(1, 4); return d.of<Practice>([{ ask: `int_0^${2 * a} 1/(x - ${a})^2 dx`, solution: ["= inf"] }, { ask: `int_(-${a})^${a} 1/x^2 dx`, solution: ["= inf"] }, { ask: `int_1^inf ${a}/x^2 dx`, solution: [`= [-${a}/x]_1^inf`, `= ${a}`] }]); };
const hopital = (d: Dice): Practice => {
  const a = d.int(2, 7), b = d.int(2, 7);
  return d.of<Practice>([
    { ask: `lim_(x->0) (x + ${a})/(x + ${b})`, solution: [`= ${a}/${b}`] },
    { ask: `lim_(x->0) sin(${a}x)/(${b}x)`, solution: [`= lim_(x->0) ${a}cos(${a}x)/${b}`, `= ${a}/${b}`] },
    { ask: `lim_(x->${a}) (x^2 + ${b})/x`, solution: [`= ${a * a + b}/${a}`] },
  ]);
};
const matrix = (d: Dice): Practice => {
  const m = [0, 1, 2, 3].map(() => d.int(-3, 5)), n = [0, 1, 2, 3].map(() => d.int(-3, 5));
  const p = [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3]];
  const s = (v: number[]): string => `[${v[0]}, ${v[1]}; ${v[2]}, ${v[3]}]`;
  return { ask: `${s(m)} * ${s(n)}`, solution: [`= ${s(p)}`] };
};
const determinant = (d: Dice): Practice => { const [a, b, c, e] = [d.int(1, 6), d.int(1, 6), d.int(1, 6), d.int(1, 6)]; return { ask: `det([${a}, ${b}; ${c}, ${e}])`, solution: [`= ${a}*${e} - ${b}*${c}`, `= ${a * e - b * c}`] }; };
const rows = (d: Dice): Practice => {
  const x = d.int(-3, 4), y = d.int(-3, 4), b = d.int(1, 4), k = d.int(2, 4), e = d.int(1, 5) + k * b;
  const p = x + b * y, r = k * x + e * y;
  return { ask: `[1, ${b} | ${p}; ${k}, ${e} | ${r}]`, solution: [`R2 -> R2 - ${k}R1 : [1, ${b} | ${p}; 0, ${e - k * b} | ${r - k * p}]`, `x = ${x}, y = ${y}`] };
};

const MAKERS: Record<string, (d: Dice) => Practice> = {
  square_of_sum: square, root_of_sum: roots, root_of_square: roots, root_domain: roots, minus_bracket: bracket, distribution: bracket, cancel_terms: cancel, reciprocal_of_sum: cancel,
  log_rule: logs, log_domain: absolute, exponent_rule: powers, moved_sign: move, one_sign: lost, lost_root: lost, divided_by_zero: lost, root_signs: lost, not_a_root: fake, false_root: fake, undefined_root: fake,
  chain_rule: chain, power_rule_exponent: chain, power_rule_factor: chain, exp_as_power: chain, exp_base: chain, trig_sign: chain, root_half: chain, linear_function: chain, product_rule: product, quotient_rule: quotient,
  constant: anti, inner_factor: anti, inner_factor_du: bounds, derived: anti, power_rule_integral: anti, integral_of_product: anti, absolute_value: absolute, bounds_kept: bounds, bounds_order: definite, bounds_sign: definite, improper,
  lhopital: hopital, lhopital_quotient: hopital, sides_differ: hopital, matrix_entrywise: matrix, matrix_order: matrix, entry: matrix, shape: matrix, det_sign: determinant, cofactor_sign: determinant, row_slip: rows, row_other: rows, row_lost: rows, discriminant: lost,
};

function topicOf(lines: string[]): Topic {
  const all = lines.join(" ");
  return /lim/.test(all) ? "limit" : /int|∫/.test(all) ? "integral" : /'|d\/dx|\\frac\{d/.test(all) ? "derivative" : /\[|matrix|det/.test(all) ? "linear" : "equation";
}

/** Candidates, more than needed; the caller keeps the first ones that the engine accepts. */
export function practice(kind: string | undefined, lines: string[], seed: number, count = 6): Practice[] {
  const d = dice(seed);
  const maker = kind && Object.hasOwn(MAKERS, kind) ? MAKERS[kind] : undefined;
  const out: Practice[] = [];
  const seen = new Set([lines[0]]);
  for (let i = 0; i < 60 && out.length < count; i++) {
    const p = maker ? maker(d) : d.of(BANK.filter((q) => q.topic === topicOf(lines)).map((q) => ({ ask: q.ask, solution: q.solution })));
    if (!seen.has(p.ask)) { seen.add(p.ask); out.push(p); }
  }
  return out;
}
export const PRACTISED = Object.keys(MAKERS);
