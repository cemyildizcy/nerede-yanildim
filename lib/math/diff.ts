// Where does the student's line differ from the corrected one? Used to put the red pen on the exact part.
import type { Node, Statement } from "./ast.ts";
import { toLatex } from "./latex.ts";

export type Marks = {
  /** parts of the student's line to circle */
  parts: Set<Node>;
  /** something is missing after this part of the line (null: at the start) */
  gap: { after: Node | null; tex: string } | null;
};

export const key = (n: Node): string => {
  switch (n.t) {
    case "add": return "(" + n.a.map(key).sort().join("+") + ")";
    case "mul": return "(" + n.a.map(key).sort().join("*") + ")";
    case "neg": return n.a.t === "neg" ? key(n.a.a) : "-" + key(n.a);
    case "num": return String(Number(n.v));
    case "fn": return n.n === "exp" ? `(e^${key(n.a[0])})` : `${n.n}[${n.a.map(key).join(",")}]`;
    case "pow": return `(${key(n.a)}^${key(n.b)})`;
    case "div": return `(${key(n.a)}/${key(n.b)})`;
    default: return toLatex(n);
  }
};
const terms = (n: Node): Node[] => (n.t === "add" ? n.a : [n]);

function walk(a: Node, b: Node, out: Marks): void {
  if (key(a) === key(b)) return;
  if (a.t === "add" || b.t === "add") {
    const mine = terms(a), good = terms(b);
    const left = good.map(key);
    const odd = mine.filter((m) => { const i = left.indexOf(key(m)); if (i >= 0) { left.splice(i, 1); return false; } return true; });
    const missing = good.filter((g) => { const i = left.indexOf(key(g)); if (i >= 0) { left.splice(i, 1); return true; } return false; });
    if (odd.length === mine.length && mine.length > 1) { out.parts.add(a); return; }
    if (!odd.length && missing.length) {
      const g = missing.length === 1 ? missing[0] : ({ t: "add", a: missing } as Node);
      const tex = toLatex(g);
      out.gap = { after: mine[mine.length - 1], tex: tex.startsWith("-") ? tex : "+" + tex };
      return;
    }
    if (odd.length === 1 && missing.length === 1) { inner(odd[0], missing[0], out); return; }
    for (const m of odd) out.parts.add(m);
    return;
  }
  inner(a, b, out);
}

function inner(a: Node, b: Node, out: Marks): void {
  if ((a.t === "neg") !== (b.t === "neg")) { out.parts.add(a); return; }
  if (a.t === "neg" && b.t === "neg") { walk(a.a, b.a, out); return; }
  if (a.t === "mul" && b.t === "mul") {
    const left = b.a.map(key);
    const odd = a.a.filter((m) => { const i = left.indexOf(key(m)); if (i >= 0) { left.splice(i, 1); return false; } return true; });
    if (odd.length === 1 && left.length === 1) { walk(odd[0], b.a.find((q) => key(q) === left[0])!, out); return; }
    if (odd.length && odd.length < a.a.length) { for (const m of odd) out.parts.add(m); return; }
    out.parts.add(a);
    return;
  }
  if (a.t === "fn" && b.t === "fn" && a.n === b.n && a.a.length === b.a.length) {
    const d = a.a.findIndex((c, i) => key(c) !== key(b.a[i]));
    if (d >= 0) { walk(a.a[d], b.a[d], out); return; }
  }
  if ((a.t === "pow" && b.t === "pow") || (a.t === "div" && b.t === "div")) {
    const top = key(a.a) === key(b.a), low = key(a.b) === key(b.b);
    if (top && !low) { walk(a.b, b.b, out); return; }
    if (!top && low) { walk(a.a, b.a, out); return; }
  }
  if (a.t === "mat" && b.t === "mat" && a.r.length === b.r.length && a.r[0].length === b.r[0].length) {
    a.r.forEach((r, i) => r.forEach((c, j) => { if (key(c) !== key(b.r[i][j])) out.parts.add(c); }));
    return;
  }
  if (["int", "lim", "bar", "sum"].includes(a.t) && a.t === b.t) {
    const p = a as Extract<Node, { t: "int" }>, q = b as Extract<Node, { t: "int" }>;
    if (key(p.a) !== key(q.a)) { walk(p.a, q.a, out); return; }
    if (p.lo && q.lo && key(p.lo) !== key(q.lo)) out.parts.add(p.lo);
    if (p.hi && q.hi && key(p.hi) !== key(q.hi)) out.parts.add(p.hi);
    if (out.parts.size) return;
  }
  out.parts.add(a);
}

export function differ(mine: Node, good: Node): Marks {
  const out: Marks = { parts: new Set(), gap: null };
  walk(mine, good, out);
  return out;
}

/** The last expression of a chain, which is the one the engine corrected. */
export function lastExpression(s: Statement): Node | null {
  const r = s.or.length === 1 && s.or[0].length === 1 ? s.or[0][0] : null;
  return r ? r.e[r.e.length - 1] : null;
}

export function differStatement(mine: Statement, good: Statement): Marks {
  const out: Marks = { parts: new Set(), gap: null };
  const flat = (s: Statement) => s.or.flat();
  const a = flat(mine), b = flat(good);
  const text = (r: { e: Node[] }): string => r.e.map(key).join("=");
  if (a.length === 1 && b.length === 1 && a[0].e.length === b[0].e.length) {
    a[0].e.forEach((e, i) => walk(e, b[0].e[i], out));
    return out;
  }
  // lists of values: x = 2 veya x = -1
  const good_ = b.map(text);
  const odd = a.filter((r) => !good_.includes(text(r)));
  for (const r of odd) out.parts.add(r.e[r.e.length - 1]);
  if (!odd.length) {
    const have = a.map(text);
    const missing = b.filter((r) => !have.includes(text(r)));
    const last = a[a.length - 1];
    if (missing.length && last) out.gap = { after: last.e[last.e.length - 1], tex: missing.map((r) => r.e.map(toLatex).join("=")).join(",\\;") };
  }
  return out;
}
