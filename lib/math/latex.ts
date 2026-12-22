// Tree back to LaTeX, for the live preview and for the proof lines.

import { groupLatex, GROUP_WORDS } from "./group.ts";
import type { Label, Node, Rel, RowOp, Statement } from "./ast.ts";

const GREEK = new Set(["alpha", "beta", "gamma", "theta", "lambda", "omega", "phi", "Delta", "kappa", "tau", "sigma", "rho"]);
const REL: Record<string, string> = { "=": "=", "!=": "\\neq", "<": "<", ">": ">", "<=": "\\le", ">=": "\\ge" };

export function symbol(n: string): string {
  const [head, ...rest] = n.split("_");
  if (n === "max" || n === "min") return `\\text{${n}}`;
  const h = GREEK.has(head) ? "\\" + head : head;
  return rest.length ? `${h}_{${rest.join(",")}}` : h;
}

export const LABEL_WORDS: Record<Label, [string, string]> = {
  tangent_line: ["teğet doğru", "tangent line"], normal_line: ["normal doğru", "normal line"], tangent_plane: ["teğet düzlem", "tangent plane"],
  normal_plane: ["normal düzlem", "normal plane"], osculating_plane: ["oskülatör düzlem", "osculating plane"], extrema: ["en büyük ve en küçük", "max and min"],
  critical: ["kritik noktalar", "critical points"], length: ["yay uzunluğu", "arc length"], intersection: ["arakesit eğrisi", "curve of intersection"],
  saddle: ["eyer noktası", "saddle point"], local_min: ["yerel minimum", "local minimum"], local_max: ["yerel maksimum", "local maximum"],
};

// precedence: 1 sum, 2 product, 3 unary minus, 4 power, 5 atom
function level(n: Node): number {
  switch (n.t) {
    case "add": case "pm": return 1;
    case "neg": return 1;
    case "mul": case "int": case "lim": case "sum": case "diff": case "lim2": return 2;
    case "cross": return 1.5;
    case "g": return n.k === "times" ? 2 : n.k === "mod" ? 1 : 5;
    case "div": return 4;
    case "pow": return 4;
    case "fn": return n.n === "abs" || n.n === "sqrt" || n.n === "root" || n.n === "fact" ? 5 : 3;
    case "num": return n.v.startsWith("-") ? 1 : 5;
    default: return 5;
  }
}
const wrap = (s: string): string => `\\left(${s}\\right)`;
const at = (n: Node, min: number): string => (level(n) < min ? wrap(toLatex(n)) : toLatex(n));

const startsWithDigit = (s: string): boolean => /^[\d.]/.test(s) || /^\\frac/.test(s);

let marked: Set<Node> | null = null;
let gapAfter: Node | null = null;

export function toLatex(n: Node): string {
  const s = print(n);
  if (marked?.has(n)) return `\\htmlClass{pen-part}{${s}}`;
  if (gapAfter === n) return `${s}\\htmlClass{pen-gap}{\\,}`;
  return s;
}

function print(n: Node): string {
  switch (n.t) {
    case "num": return n.v;
    case "sym": return symbol(n.n);
    case "const": return { pi: "\\pi", e: "e", inf: "\\infty", i: "i" }[n.n];
    case "add": return n.a.map((c, i) => (c.t === "add" ? (i ? "+" : "") + wrap(toLatex(c)) : i === 0 ? toLatex(c) : c.t === "neg" ? "-" + at(c.a, 2) : (toLatex(c).startsWith("-") ? "+" + wrap(toLatex(c)) : "+" + toLatex(c)))).join("");
    case "neg": return "-" + at(n.a, 2);
    case "pm": return (n.a ? toLatex(n.a) : "") + (n.s > 0 ? "\\pm " : "\\mp ") + at(n.b, 2);
    case "mul": {
      if (n.dot) return n.a.map((c) => (level(c) < 2 || c.t === "int" || c.t === "lim" ? wrap(toLatex(c)) : toLatex(c))).join(" \\cdot ");
      let out = "";
      n.a.forEach((c, i) => {
        const last = i === n.a.length - 1;
        const s = level(c) < 2 || (!last && (c.t === "int" || c.t === "lim")) || (i > 0 && c.t === "neg") ? wrap(toLatex(c)) : toLatex(c);
        if (i === 0) out = s;
        else if (/\\[A-Za-z]+$/.test(out) && /^[A-Za-z]/.test(s)) out += " " + s; // \pi k, not \pik
        else out += (startsWithDigit(s) || c.t === "mat" ? " \\cdot " : tight(n.a[i - 1], c) ? "" : " \\, ") + s;
      });
      return out;
    }
    case "div":
      if (n.b.t === "num" && n.b.v === "180" && n.a.t === "mul" && n.a.a.length === 2 && n.a.a[0].t === "num" && n.a.a[1].t === "const" && n.a.a[1].n === "pi") return `${n.a.a[0].v}^{\\circ}`;
      return `\\frac{${toLatex(n.a)}}{${toLatex(n.b)}}`;
    case "pow": {
      if (n.a.t === "fn" && !["abs", "sqrt", "root", "det", "transpose", "exp", "fact"].includes(n.a.n) && n.a.a.length === 1 && n.b.t === "num") {
        return `\\${opName(n.a.n)}^{${toLatex(n.b)}}${arg(n.a.a[0])}`;
      }
      const base = level(n.a) < 5 ? wrap(toLatex(n.a)) : toLatex(n.a);
      return `${base}^{${toLatex(n.b)}}`;
    }
    case "fn": {
      if (n.n === "sqrt") return `\\sqrt{${toLatex(n.a[0])}}`;
      if (n.n === "root") return `\\sqrt[${toLatex(n.a[1])}]{${toLatex(n.a[0])}}`;
      if (n.n === "abs") return `\\left|${toLatex(n.a[0])}\\right|`;
      if (n.n === "fact") return `${at(n.a[0], 5)}!`;
      if (n.n === "exp") return `e^{${toLatex(n.a[0])}}`;
      if (n.n === "transpose") return `${at(n.a[0], 5)}^{T}`;
      if (n.n === "det") return n.a[0].t === "mat" ? matrix(n.a[0], "vmatrix") : `\\det${wrap(toLatex(n.a[0]))}`;
      if (n.n === "log" && n.a.length === 2) return `\\log_{${toLatex(n.a[1])}}${arg(n.a[0])}`;
      return `\\${opName(n.n)}${arg(n.a[0])}`;
    }
    case "diff": {
      if (n.x === null) return `${wrap(toLatex(n.a))}${"'".repeat(n.k)}`;
      const k = n.k > 1 ? `^{${n.k}}` : "";
      return `\\frac{d${k}}{d${symbol(n.x)}${k}}${wrap(toLatex(n.a))}`;
    }
    case "prime": {
      const a = n.at ? wrap(toLatex(n.at)) : "";
      if (n.x) { const k = n.k > 1 ? `^{${n.k}}` : ""; return `\\frac{d${k}${symbol(n.n)}}{d${symbol(n.x)}${k}}${a}`; }
      return `${symbol(n.n)}${"'".repeat(n.k)}${a}`;
    }
    case "call": return `${symbol(n.n)}${n.at.t === "vec" ? toLatex(n.at) : wrap(toLatex(n.at))}`;
    case "dvar": return `d${symbol(n.n)}`;
    case "int": {
      const b = n.lo && n.hi ? `_{${toLatex(n.lo)}}^{${toLatex(n.hi)}}` : "";
      const one = n.a.t === "num" && n.a.v === "1";
      return `\\int${b} ${one ? "" : at(n.a, 2)} \\, d${symbol(n.x)}`;
    }
    case "bar": return `\\left[${toLatex(n.a)}\\right]_{${toLatex(n.lo)}}^{${toLatex(n.hi)}}`;
    case "lim": return `\\lim_{${symbol(n.x)} \\to ${toLatex(n.to)}${n.dir ? `^{${n.dir > 0 ? "+" : "-"}}` : ""}} ${at(n.a, 2)}`;
    case "mat": return matrix(n, "pmatrix");
    case "set": return `\\{${n.a.map(toLatex).join(", ")}\\}`;
    case "sum": return `\\sum_{${symbol(n.x)}=${toLatex(n.lo)}}^{${toLatex(n.hi)}} ${at(n.a, 2)}`;
    case "g": return groupLatex(n, toLatex, (c) => at(c, 3));
    case "vec": return wrap(n.a.map(toLatex).join(",\\; "));
    case "cross": return `${at(n.a, 2)} \\times ${at(n.b, 3)}`;
    case "partial": {
      const where = n.at ? (n.at.t === "vec" ? toLatex(n.at) : wrap(toLatex(n.at))) : "";
      if (n.n) return `${symbol(n.n)}_{${n.xs.map(symbol).join("")}}${where}`;
      const k = n.xs.length > 1 ? `^{${n.xs.length}}` : "";
      return `\\frac{\\partial${k}}{${n.xs.map((x) => `\\partial ${symbol(x)}`).join(" ")}}${wrap(toLatex(n.a!))}`;
    }
    case "grad": return `\\nabla ${n.a.t === "sym" ? toLatex(n.a) : wrap(toLatex(n.a))}${n.at ? (n.at.t === "vec" ? toLatex(n.at) : wrap(toLatex(n.at))) : ""}`;
    case "ddir": return `D_{${toLatex(n.u)}} ${toLatex(n.a)}${n.at ? toLatex(n.at) : ""}`;
    case "lim2": return `\\lim_{(${n.xs.map(symbol).join(",")}) \\to (${n.to.map(toLatex).join(",")})} ${at(n.a, 2)}`;
    case "conv": return "\\text{yakınsak}";
    case "dne": return "\\text{yok}";
  }
}

/** 2x and 3(x+1) need no extra space; x sin x does */
function tight(a: Node, b: Node): boolean {
  const plain = (n: Node): boolean => ["num", "sym", "const", "add", "pow", "div"].includes(n.t) && !(n.t === "pow" && n.a.t === "fn");
  return plain(a) && plain(b);
}

function opName(n: string): string { return n === "arccot" ? "operatorname{arccot}" : n; }
function arg(n: Node): string {
  const s = toLatex(n);
  if (n.t === "fn" && n.n === "abs") return s;
  if (n.t === "sym" || n.t === "num" || n.t === "const" || (n.t === "mul" && n.a.every((c) => c.t === "sym" || c.t === "num" || c.t === "const"))) return " " + s;
  return wrap(s);
}
function matrix(m: Extract<Node, { t: "mat" }>, env: string): string {
  const rows = m.r.map((r) => r.map(toLatex).join(" & ")).join(" \\\\ ");
  if (m.aug) return `\\left(\\begin{array}{${"c".repeat(m.aug)}|${"c".repeat(m.r[0].length - m.aug)}}${rows}\\end{array}\\right)`;
  return `\\begin{${env}}${rows}\\end{${env}}`;
}

export function relToLatex(r: Rel): string {
  return r.e.map((e, i) => (i ? ` ${REL[r.o[i - 1]]} ` : "") + toLatex(e)).join("");
}

function rowOp(o: RowOp): string {
  if (o.k === "swap") return `R_{${o.i}} \\leftrightarrow R_{${o.j}}`;
  return `R_{${o.i}} \\to ${toLatex(o.e)}`;
}

/** The line with the parts for the red pen wrapped in a class of ours. */
export function markedLatex(s: Statement, marks: { parts: Set<Node>; gap: { after: Node | null } | null }, words: { or: string; none: string }): string {
  marked = marks.parts;
  gapAfter = marks.gap?.after ?? null;
  try { return statementToLatex("", s, words); } finally { marked = null; gapAfter = null; }
}

/** LaTeX that our own parser reads back to the same tree; what the visual editor opens a line with. */
export function editLatex(s: Statement, words: { or: string; none: string }): string {
  GROUP_WORDS.en = words.or === "or";
  if (s.empty) return `\\text{${words.none}}`;
  const ops = s.ops.map((o) => (o.k === "swap" ? `R_{${o.i}}\\leftrightarrow R_{${o.j}}` : `R_{${o.i}}\\to ${toLatex(o.e)}`)).join(",\\;");
  // "x = 2 ve x = 3" stays with its "ve", a system gets semicolons
  const values = (alt: Rel[]): boolean => alt.length > 1 && alt.every((r) => r.e[0].t === "sym" && r.e[0].n.split("_")[0] === (alt[0].e[0] as { n: string }).n.split("_")[0]);
  const body = s.or.map((alt) => alt.map(relToLatex).join(values(alt) ? "\\text{ ve }" : ";\\;")).join(`\\text{ ${words.or} }`);
  if (s.labels) return s.or.map((alt, i) => `${alt.map(relToLatex).join(",")}\\text{ ${LABEL_WORDS[s.labels![i]][words.or === "or" ? 1 : 0]}}`).join(",");
  const label = s.label ? `\\text{${LABEL_WORDS[s.label][words.or === "or" ? 1 : 0]}: }` : "", ask = (s.asks ?? (s.ask ? [s.ask] : [])).map((q) => `,\\;\\text{${LABEL_WORDS[q][words.or === "or" ? 1 : 0]}?}`).join("");
  return label + (ops ? `${ops}:\\;` : s.lead === "~" ? "\\sim " : s.lead === "=" ? "=" : "") + body + ask;
}

export function statementToLatex(_raw: string, s: Statement, words: { or: string; none: string } = { or: "veya", none: "çözüm yok" }): string {
  GROUP_WORDS.en = words.or === "or";
  if (s.empty) return `\\text{${words.none}}`;
  const body = s.or.map((alt) => (alt.length > 1 && alt.every((r) => r.o.length) ? `\\left\\{\\begin{aligned}${alt.map((r) => relToLatex(r).replace(" = ", " &= ")).join("\\\\ ")}\\end{aligned}\\right.` : alt.map(relToLatex).join(",\\; "))).join(` \\;\\text{${words.or}}\\; `);
  const w = words.or === "or" ? 1 : 0;
  if (s.labels) return s.or.map((alt, i) => `${alt.map(relToLatex).join(",\\; ")}\\text{ ${LABEL_WORDS[s.labels![i]][w]}}`).join(",\\;");
  const label = s.label ? `\\text{${LABEL_WORDS[s.label][w]}: }` : "";
  const ask = (s.asks ?? (s.ask ? [s.ask] : [])).map((q) => `\\quad\\text{${LABEL_WORDS[q][words.or === "or" ? 1 : 0]}?}`).join("");
  const lead = s.lead === "=" ? "= " : s.lead === "~" ? (s.ops.length ? `\\xrightarrow{${s.ops.map(rowOp).join(",\\, ")}} ` : "\\sim ") : "";
  return label + lead + body + ask;
}
