// Ordinary floating point values of a tree, for drawing only. The engine decides, never this file.
import type { Node } from "./ast.ts";

type F = (x: number) => number;
const ONE: Record<string, (v: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (v) => 1 / Math.tan(v), sec: (v) => 1 / Math.cos(v), csc: (v) => 1 / Math.sin(v),
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, arccot: (v) => Math.PI / 2 - Math.atan(v),
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, ln: Math.log, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs,
};

/** f(x) for one free letter, or null when the tree has something that can't be drawn. NaN where undefined. */
export function compile(n: Node, x: string): F | null {
  const kids = (list: Node[]): F[] | null => { const out = list.map((c) => compile(c, x)); return out.every((f) => f) ? (out as F[]) : null; };
  switch (n.t) {
    case "num": { const v = Number(n.v); return () => v; }
    case "sym": return n.n === x ? (v) => v : null;
    case "const": { const v = { pi: Math.PI, e: Math.E, inf: NaN, i: NaN }[n.n]; return () => v; }
    case "neg": { const a = compile(n.a, x); return a && ((v) => -a(v)); }
    case "add": { const a = kids(n.a); return a && ((v) => a.reduce((s, f) => s + f(v), 0)); }
    case "mul": { const a = kids(n.a); return a && ((v) => a.reduce((s, f) => s * f(v), 1)); }
    case "div": { const a = kids([n.a, n.b]); return a && ((v) => { const d = a[1](v); return d === 0 ? NaN : a[0](v) / d; }); }
    case "pow": {
      const a = kids([n.a, n.b]);
      if (!a) return null;
      // (-8)^(1/3) is -2 for a student
      const odd = n.b.t === "div" && n.b.a.t === "num" && n.b.b.t === "num" && Number(n.b.b.v) % 2 === 1 ? Number(n.b.a.v) : null;
      return (v) => {
        const p = a[0](v), q = a[1](v);
        if (p < 0 && odd !== null) return (odd % 2 ? -1 : 1) * Math.pow(-p, q);
        if (p === 0 && q <= 0) return NaN;
        return Math.pow(p, q);
      };
    }
    case "fn": {
      const a = compile(n.a[0], x);
      if (!a) return null;
      if (n.n === "log") { const b = n.a[1] ? compile(n.a[1], x) : () => 10; return b && ((v) => Math.log(a(v)) / Math.log(b(v))); }
      if (n.n === "root") { const k = n.a[1].t === "num" ? Number(n.a[1].v) : 0; return k ? (v) => { const p = a(v); return p < 0 ? (k % 2 ? -Math.pow(-p, 1 / k) : NaN) : Math.pow(p, 1 / k); } : null; }
      const f = ONE[n.n];
      return f ? (v) => f(a(v)) : null;
    }
    default: return null;
  }
}
