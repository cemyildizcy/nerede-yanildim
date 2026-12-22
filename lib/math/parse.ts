// Recursive descent parser for one line of a worked solution.
// A closed list of functions, hard limits on size, and no evaluation of anything.

import { LIMITS, ParseError } from "./ast.ts";
import type { FnName, Node, ParsedLine, Rel, RelOp, RowOp, Statement } from "./ast.ts";
import { tokenize } from "./tokenize.ts";
import type { Tok } from "./tokenize.ts";
import { statementToLatex } from "./latex.ts";

/** Places where people read the same characters differently. The first reading is the usual one. */
type Reading = { fracTight?: boolean; expTight?: boolean; fnWide?: boolean; commaIsList?: boolean; barWide?: boolean };

const RELS: Record<string, RelOp> = { "=": "=", "!=": "!=", "<": "<", ">": ">", "<=": "<=", ">=": ">=" };
const FUNCTION_LETTERS = new Set(["f", "g", "h", "F", "G", "H"]);
const num = (v: string | number): Node => ({ t: "num", v: String(v) });

class Parser {
  toks: Tok[];
  i = 0;
  depth = 0;
  absDepth = 0;
  /** the argument of a function: a bar with bounds after it belongs to the whole term */
  inArgument = false;
  end: number;
  r: Reading;
  constructor(toks: Tok[], r: Reading, end: number) {
    this.toks = toks;
    this.r = r;
    this.end = end;
  }
  get tok(): Tok | undefined { return this.toks[this.i]; }
  is(k: string, off = 0): boolean { return this.toks[this.i + off]?.k === k; }
  take(): Tok { return this.toks[this.i++]; }
  pos(): number { return this.tok?.p ?? this.end; }
  expect(k: string): Tok {
    if (!this.is(k)) throw new ParseError(this.tok ? "unexpected" : "unclosed", this.pos(), this.tok?.v ?? k);
    return this.take();
  }
  enter(): void { if (++this.depth > LIMITS.depth) throw new ParseError("too_deep", this.pos()); }
  leave(): void { this.depth--; }

  // ---- sums and products -------------------------------------------------

  expr(): Node {
    this.enter();
    const parts: Node[] = [];
    let pm: { s: 1 | -1 } | null = null;
    if (this.is("pm")) {
      const s = this.take().v === "+" ? 1 : -1;
      parts.push({ t: "pm", a: null, b: this.term(), s });
    } else parts.push(this.term());
    while (this.is("+") || this.is("-") || this.is("pm")) {
      const op = this.take();
      const t = this.term();
      if (op.k === "pm") {
        pm = { s: op.v === "+" ? 1 : -1 };
        const left: Node = parts.length === 1 ? parts[0] : { t: "add", a: [...parts] };
        parts.length = 0;
        parts.push({ t: "pm", a: left, b: t, s: pm.s });
      } else if (t.t === "bar" && this.toks[this.i - 1].k !== "]" && this.wide(t, parts)) {
        // x^2/2 + x |_0^1 : the bounds are meant for everything before the bar
        const sum: Node = { t: "add", a: [...parts, op.k === "-" ? { t: "neg", a: t.a } : t.a] };
        parts.length = 0;
        parts.push({ ...t, a: sum });
      } else parts.push(op.k === "-" ? { t: "neg", a: t } : t);
    }
    this.leave();
    return parts.length === 1 ? parts[0] : { t: "add", a: parts };
  }

  /** In x^2/2 + x |_0^1 the bounds are for the whole sum when the other terms have the same letter. */
  wide(bar: Extract<Node, { t: "bar" }>, parts: Node[]): boolean {
    const letters = ["x", "u", "t", "y", "z", "v", "s", "theta"].filter((n) => mentions(bar.a, n));
    const usual = parts.some((p) => p.t !== "bar" && letters.some((n) => mentions(p, n)));
    return this.r.barWide ? !usual : usual;
  }

  startsAtom(): boolean {
    const t = this.tok;
    if (!t) return false;
    if (["id", "const", "fn", "frac", "int", "lim", "sum", "dvar", "(", "{", "[", "begin", "num"].includes(t.k)) return true;
    return t.k === "|" && this.absDepth === 0 && !this.is("_", 1) && !this.is("^", 1);
  }

  term(): Node {
    this.enter();
    let left = this.unary();
    let factors: Node[] = [left];
    const flush = (): Node => (factors.length === 1 ? factors[0] : { t: "mul", a: factors });
    for (;;) {
      if (this.is("*")) {
        this.take();
        factors.push(this.unary());
      } else if (this.is("/")) {
        this.take();
        let den = this.unary();
        if (this.r.fracTight) {
          const more: Node[] = [den];
          while (this.startsAtom() && !this.tok!.s && !this.is("dvar")) more.push(this.power());
          if (more.length > 1) den = { t: "mul", a: more };
        }
        left = { t: "div", a: flush(), b: den };
        factors = [left];
      } else if (this.is("|") && this.is("_", 1)) {
        this.take();
        left = this.bounds(flush());
        factors = [left];
      } else if (this.startsAtom()) {
        const prev = this.toks[this.i - 1];
        if (this.is("num") && prev.k === "num") throw new ParseError("missing_operand", this.pos(), this.tok!.v);
        factors.push(this.power());
      } else break;
    }
    this.leave();
    return flush();
  }

  unary(): Node {
    if (this.is("-")) {
      this.take();
      this.enter();
      const n: Node = { t: "neg", a: this.unary() };
      this.leave();
      return n;
    }
    if (this.is("+")) { this.take(); this.enter(); const n = this.unary(); this.leave(); return n; }
    return this.power();
  }

  power(): Node {
    this.enter();
    const base = this.postfix();
    let out = base;
    if (this.is("^")) {
      const e = this.exponent();
      if (e === "T") out = { t: "fn", n: "transpose", a: [base] };
      else out = { t: "pow", a: base, b: e };
      out = this.primes(out);
    }
    this.leave();
    return out;
  }

  exponent(): Node | "T" {
    this.expect("^");
    if (this.is("id") && this.tok!.v === "T") { this.take(); return "T"; }
    if (this.is("{") && this.is("id", 1) && this.toks[this.i + 1].v === "T" && this.is("}", 2)) { this.i += 3; return "T"; }
    let neg = false;
    while (this.is("-") || this.is("+")) if (this.take().k === "-") neg = !neg;
    let e = this.power();
    if (this.r.expTight) {
      const more: Node[] = [e];
      while (this.startsAtom() && !this.tok!.s && !this.is("(") && !this.is("dvar") && !this.is("fn")) more.push(this.power());
      if (more.length > 1) e = { t: "mul", a: more };
    }
    return neg ? { t: "neg", a: e } : e;
  }

  countPrimes(): number { let k = 0; while (this.is("'")) { this.take(); k++; } return k; }

  primes(n: Node): Node {
    const k = this.countPrimes();
    return k ? { t: "diff", a: n, x: null, k } : n;
  }

  postfix(): Node {
    let a = this.primes(this.atom());
    if (this.is("!")) { this.take(); a = { t: "fn", n: "fact", a: [a] }; }
    if (this.is("deg") || (this.is("^") && (this.is("deg", 1) || (this.is("{", 1) && this.is("deg", 2) && this.is("}", 3))))) {
      this.i += this.is("deg") ? 1 : this.is("deg", 1) ? 2 : 4;
      return { t: "div", a: { t: "mul", a: [a, { t: "const", n: "pi" }] }, b: num(180) };
    }
    return a;
  }

  // ---- atoms ---------------------------------------------------------------

  atom(): Node {
    const t = this.tok;
    if (!t) throw new ParseError("missing_operand", this.end);
    switch (t.k) {
      case "num": this.take(); return num(t.v);
      case "const": this.take(); return { t: "const", n: t.v as "pi" | "e" | "inf" | "i" };
      case "id": return this.name();
      case "dvar": return this.differential();
      case "fn": return this.fn();
      case "frac": return this.frac();
      case "int": return this.integral();
      case "lim": return this.limit();
      case "sum": return this.sum();
      case "begin": return this.environment();
      case "[": return this.bracket();
      case "|": return this.absolute();
      case "(": case "{": {
        this.take();
        this.enter();
        const keep = this.absDepth, arg = this.inArgument;
        this.absDepth = 0;
        this.inArgument = false;
        const e = this.expr();
        this.inArgument = arg;
        this.expect(t.k === "(" ? ")" : "}");
        this.absDepth = keep;
        this.leave();
        if (t.k === "(" && !this.inArgument && (this.is("_") || (this.is("|") && this.is("_", 1)))) {
          if (this.is("|")) this.take();
          return this.bounds(e);
        }
        return e;
      }
      default: throw new ParseError("missing_operand", t.p, t.v);
    }
  }

  subscript(): string {
    if (this.is("num") && !this.tok!.s && /^\d$/.test(this.tok!.v)) return "_" + this.take().v;
    if (!this.is("_")) return "";
    this.take();
    if (this.is("{")) {
      this.take();
      let s = "";
      while (!this.is("}")) {
        const t = this.take();
        if (!t || !["num", "id", ",", "const"].includes(t.k)) throw new ParseError("unexpected", t?.p ?? this.end, t?.v ?? "_");
        if (t.k !== ",") s += t.v;
      }
      this.take();
      return "_" + s.slice(0, 6);
    }
    const t = this.take();
    if (!t || !["num", "id"].includes(t.k)) throw new ParseError("unexpected", t?.p ?? this.end, t?.v ?? "_");
    return "_" + t.v.slice(0, 6);
  }

  name(): Node {
    const t = this.take();
    if (t.v === "d" && (this.is("/") || this.is("^"))) {
      const d = this.operator();
      if (d) return d;
    }
    const n = t.v + this.subscript();
    const letter = t.v;
    // f^{-1}(x) and the like are left to fail as a power of an unknown name
    const k = this.countPrimes();
    if (k > 0) return this.afterPrime(n, k, null);
    if (FUNCTION_LETTERS.has(letter) && this.is("(")) {
      this.take();
      this.enter();
      const at = this.expr();
      this.expect(")");
      this.leave();
      return { t: "call", n, at };
    }
    if ("yuvw".includes(letter) && this.is("(") && this.is("id", 1) && "xt".includes(this.toks[this.i + 1].v) && this.is(")", 2)) {
      this.i += 3; // y(x) is just y
    }
    if ("yuvw".includes(letter) && this.is("(") && this.is("num", 1) && this.is(")", 2) && !this.toks[this.i + 3]) {
      this.take();
      const at = num(this.take().v);
      this.take();
      return { t: "call", n, at }; // u(2) = 4
    }
    if (/^[CP]$/.test(letter) && this.is("(") && this.is("num", 1) && (this.is(",", 2) || (this.is(")", 2) && /\./.test(this.toks[this.i + 1].v)))) throw new ParseError("unsupported", t.p, `${letter}(n, k)`);
    return { t: "sym", n };
  }

  afterPrime(n: string, k: number, x: string | null): Node {
    if (this.is("(") && this.toks[this.i + 1]) {
      const save = this.i;
      this.take();
      const at = this.expr();
      if (this.is(")")) {
        this.take();
        // y'(x + 1) with y a variable is a product; f'(...) is always the derivative at a point
        if (FUNCTION_LETTERS.has(n[0]) || at.t === "sym" || at.t === "num") return { t: "prime", n, k, x, at };
      }
      this.i = save;
    }
    return { t: "prime", n, k, x, at: null };
  }

  /** d/dx ... or d^2/dx^2 ..., the `d` has been read */
  operator(): Node | null {
    const save = this.i;
    let k = 1;
    if (this.is("^")) { this.take(); if (this.is("num")) k = Number(this.take().v); else { this.i = save; return null; } }
    if (this.is("/") && this.is("dvar", 1)) {
      this.take();
      const x = this.take().v;
      if (this.is("^")) { this.take(); this.expect("num"); }
      return this.operand(x, k);
    }
    this.i = save;
    return null;
  }

  operand(x: string, k: number): Node {
    if (!Number.isInteger(k) || k < 1 || k > 4) throw new ParseError("too_big", this.pos(), String(k));
    if (this.is("(") || this.is("[")) {
      const close = this.is("(") ? ")" : "]";
      this.take();
      this.enter();
      const a = this.expr();
      this.expect(close);
      this.leave();
      return { t: "diff", a, x, k };
    }
    const parts: Node[] = [];
    while (this.startsAtom()) parts.push(this.power());
    if (!parts.length) throw new ParseError("missing_operand", this.pos());
    return { t: "diff", a: parts.length === 1 ? parts[0] : { t: "mul", a: parts }, x, k };
  }

  /** dx, or dy/dx */
  differential(): Node {
    const t = this.take();
    if (this.is("/") && this.is("dvar", 1) && this.toks[this.i + 1].v !== t.v) {
      this.take();
      const x = this.take().v;
      return { t: "prime", n: t.v, k: 1, x, at: null };
    }
    return { t: "dvar", n: t.v };
  }

  group(): Node {
    if (!this.is("{")) return this.power();
    this.take();
    this.enter();
    const e = this.expr();
    this.expect("}");
    this.leave();
    return e;
  }

  frac(): Node {
    this.take();
    const at = this.i;
    // \frac{d}{dx}, \frac{dy}{dx}, \frac{d^2 y}{dx^2}
    const text = this.toks.slice(at, at + 14).map((t) => (t.k === "dvar" ? "D" : t.k === "id" && t.v === "d" ? "d" : t.k === "id" ? "a" : t.k === "num" ? "1" : t.k)).join("");
    const m = /^\{(?:(D)|d(a)?|d\^(?:1|\{1\})(a)?)\}\{D(?:\^(?:1|\{1\}))?\}/.exec(text);
    if (m) {
      const slice = this.toks.slice(at, at + m[0].length);
      const dvars = slice.filter((t) => t.k === "dvar");
      const order = slice.find((t) => t.k === "num");
      const k = order ? Number(order.v) : 1;
      const x = dvars[dvars.length - 1].v;
      this.i = at + m[0].length;
      if (!Number.isInteger(k) || k < 1 || k > 4) throw new ParseError("too_big", this.pos(), String(k));
      const named = m[1] ? dvars[0].v : slice.find((t) => t.k === "id" && t.v !== "d")?.v;
      if (named && named !== x) return this.afterPrime(named, k, x);
      if (!m[1]) return this.operand(x, k);
      this.i = at;
    }
    const a = this.group();
    const b = this.group();
    return { t: "div", a, b };
  }

  absolute(): Node {
    const t = this.take();
    this.enter();
    // |1, 2; 3, 4| is a determinant
    let d = 0;
    for (let j = this.i; j < this.toks.length; j++) {
      const k = this.toks[j].k;
      if ("([{".includes(k)) d++;
      if (")]}".includes(k)) d--;
      if (d < 0) break;
      if (k === "|" && d === 0) {
        if (this.toks.slice(this.i, j).some((q) => q.k === ";")) {
          const inner = this.toks.slice(this.i, j);
          this.i = j + 1;
          this.leave();
          return { t: "fn", n: "det", a: [this.matrix(inner, t.p)] };
        }
        break;
      }
    }
    this.absDepth++;
    const e = this.expr();
    this.expect("|");
    this.absDepth--;
    this.leave();
    return { t: "fn", n: "abs", a: [e] };
  }

  // ---- functions -------------------------------------------------------------

  fn(): Node {
    const t = this.take();
    let name = t.v;
    let index: Node | null = null;
    if (name === "sqrt" && this.is("[")) {
      this.take();
      index = this.expr();
      this.expect("]");
    }
    if (name === "cbrt") { index = num(3); name = "sqrt"; }
    if (name === "log" && this.is("_")) {
      this.take();
      index = this.is("{") ? this.group() : this.atom();
    }
    if (name === "sqrt") {
      if (this.is("{")) {
        const a = this.group();
        return this.root(a, index);
      }
      const a = this.atom();
      return this.root(a, index);
    }
    let power: Node | "T" | null = null;
    if (this.is("^")) power = this.exponent();
    const arg = this.argument();
    let out: Node;
    const inverse = power !== null && power !== "T" && power.t === "neg" && power.a.t === "num" && power.a.v === "1";
    if (inverse && ["sin", "cos", "tan", "cot"].includes(name)) {
      out = { t: "fn", n: ("arc" + name) as FnName, a: [arg] };
      power = null;
    } else out = { t: "fn", n: name as FnName, a: index ? [arg, index] : [arg] };
    if (power === "T") throw new ParseError("unexpected", t.p, "T");
    return power ? { t: "pow", a: out, b: power } : out;
  }

  root(a: Node, index: Node | null): Node {
    if (!index || (index.t === "num" && index.v === "2")) return { t: "fn", n: "sqrt", a: [a] };
    if (index.t !== "num" || !/^\d+$/.test(index.v) || Number(index.v) < 2 || Number(index.v) > 12) throw new ParseError("unsupported", this.pos(), "root");
    return { t: "fn", n: "root", a: [a, index] };
  }

  argument(): Node {
    if (this.is("(") || this.is("{") || this.is("|")) {
      this.inArgument = true;
      try { return this.atom(); } finally { this.inArgument = false; }
    }
    let neg = false;
    if (this.is("-")) { this.take(); neg = true; }
    if (!this.startsAtom()) throw new ParseError("missing_operand", this.pos(), this.tok?.v ?? "");
    const parts: Node[] = [this.power()];
    let constant = parts[0].t === "num" || (parts[0].t === "const" && parts[0].n === "pi");
    if (parts[0].t !== "mat" && !["fn", "int", "lim"].includes(this.toks[this.i - 1]?.k)) {
      while (this.startsAtom() && ["id", "const", "frac", "num"].includes(this.tok!.k)) {
        const n = this.tok!;
        if (n.k === "num") break;
        if (!constant && (n.s || (n.k === "const" && n.v === "e"))) break;
        const p = this.power();
        constant = constant && (p.t === "num" || (p.t === "const" && p.n === "pi"));
        parts.push(p);
      }
    }
    let a: Node = parts.length === 1 ? parts[0] : { t: "mul", a: parts };
    if (this.r.fnWide && this.is("/")) {
      this.take();
      a = { t: "div", a, b: this.power() };
    }
    return neg ? { t: "neg", a } : a;
  }

  // ---- integrals, limits, bounds ------------------------------------------------

  bound(): Node {
    if (this.is("{") || this.is("(")) {
      const close = this.is("{") ? "}" : ")";
      this.take();
      if (this.is("id") && this.is("=", 1)) this.i += 2; // _{x=0}
      const e = this.expr();
      this.expect(close);
      return e;
    }
    let neg = false;
    while (this.is("-") || this.is("+")) if (this.take().k === "-") neg = !neg;
    const a = this.is("fn") || this.is("frac") ? this.atom() : this.boundAtom();
    return neg ? { t: "neg", a } : a;
  }

  boundAtom(): Node {
    const t = this.tok;
    if (!t) throw new ParseError("missing_operand", this.end);
    if (t.k === "num") { this.take(); return num(t.v); }
    if (t.k === "const") { this.take(); return { t: "const", n: t.v as "pi" }; }
    if (t.k === "id") { this.take(); return { t: "sym", n: t.v }; }
    throw new ParseError("missing_operand", t.p, t.v);
  }

  bounds(a: Node): Node {
    let lo: Node | null = null;
    let hi: Node | null = null;
    let x: string | null = null;
    for (let k = 0; k < 2; k++) {
      const named = this.is("{", 1) && this.is("id", 2) && this.is("=", 3) ? this.toks[this.i + 2].v : null;
      if (this.is("_") && !lo) { this.take(); lo = this.bound(); x = named ?? x; }
      else if (this.is("^") && !hi) { this.take(); hi = this.bound(); }
    }
    if (!lo || !hi) throw new ParseError("missing_operand", this.pos(), "_ ^");
    return { t: "bar", a, x, lo, hi };
  }

  integral(): Node {
    const t = this.take();
    this.enter();
    if (this.is("int")) throw new ParseError("unsupported", t.p, "∫∫");
    let lo: Node | null = null;
    let hi: Node | null = null;
    for (let k = 0; k < 2; k++) {
      if (this.is("_") && !lo) { this.take(); lo = this.bound(); }
      else if (this.is("^") && !hi) { this.take(); hi = this.bound(); }
    }
    if (!!lo !== !!hi) throw new ParseError("missing_operand", this.pos(), "_ ^");
    // everything up to the first differential at this level belongs to the integrand
    let d = 0;
    let stop = -1;
    for (let j = this.i; j < this.toks.length; j++) {
      const k = this.toks[j].k;
      if ("([{".includes(k)) d++;
      if (")]}".includes(k)) { d--; if (d < 0) break; }
      if (["=", "or", "and", ";"].includes(k)) break;
      if (k === "int" && d === 0) break;
      if (k === "dvar" && !(this.toks[j + 1]?.k === "/" && this.toks[j + 2]?.k === "dvar") && !(this.toks[j - 1]?.k === "/" && ["dvar", "id"].includes(this.toks[j - 2]?.k) && (this.toks[j - 2].k === "dvar" || this.toks[j - 2].v === "d"))) { stop = j; break; }
    }
    if (stop < 0) throw new ParseError("missing_dx", this.pos());
    const x = this.toks[stop].v;
    let body: Node;
    if (d === 0) {
      const inner = this.toks.slice(this.i, stop);
      if (inner.length === 0) body = num(1);
      else if (inner[inner.length - 1].k === "*" ) body = this.sub(inner.slice(0, -1), stop);
      else body = this.sub(inner, stop);
      this.i = stop + 1;
      if (this.is("/")) {
        this.take();
        body = { t: "div", a: body, b: this.power() };
      }
    } else {
      // the differential sits inside a fraction: \frac{dx}{x}, (x dx)/(1 + x)
      const one = this.toks[stop];
      this.toks = [...this.toks.slice(0, stop), { ...one, k: "num", v: "1", s: true }, ...this.toks.slice(stop + 1)];
      const before = this.toks[stop - 1];
      if (before && !["(", "{", "+", "-", "*", "/"].includes(before.k)) {
        this.toks.splice(stop, 0, { k: "*", v: "*", p: one.p, s: false });
      }
      const after = this.toks.findIndex((q, j) => j > stop - 1 && q.k === "num" && q.p === one.p) + 1;
      if (this.toks[after] && ["id", "(", "fn", "const", "num", "frac"].includes(this.toks[after].k)) {
        this.toks.splice(after, 0, { k: "*", v: "*", p: one.p, s: false });
      }
      const parts: Node[] = [this.unary()];
      while (this.is("/")) { this.take(); parts[0] = { t: "div", a: parts[0], b: this.power() }; }
      body = parts[0];
      if (this.is("dvar")) throw new ParseError("unsupported", this.pos(), "∫∫");
    }
    this.leave();
    return { t: "int", a: body, x, lo, hi };
  }

  sub(toks: Tok[], end: number): Node {
    const p = new Parser(toks, this.r, this.toks[end]?.p ?? this.end);
    p.depth = this.depth;
    const e = p.expr();
    if (p.tok) throw new ParseError("unexpected", p.pos(), p.tok.v);
    return e;
  }

  limit(): Node {
    this.take();
    this.enter();
    let close: string | null = null;
    if (this.is("_")) {
      this.take();
      if (this.is("(") || this.is("{")) close = this.take().k === "(" ? ")" : "}";
    } else if (this.is("(") && this.is("->", 2)) { this.take(); close = ")"; }
    if (this.is("(") && close === "}") { this.take(); }
    const v = this.expect("id");
    const x = v.v + (this.is("_") ? this.subscript() : "");
    this.expect("->");
    let dir: 1 | -1 | 0 = 0;
    let neg = false;
    while (this.is("-") || this.is("+")) if (this.take().k === "-") neg = !neg;
    let to: Node;
    if (close) {
      // stop before a trailing + or - : x -> 0+, x -> 0^-
      const start = this.i;
      let d = 0;
      let j = start;
      for (; j < this.toks.length; j++) {
        const k = this.toks[j].k;
        if (d === 0 && k === close) break;
        if ("([{".includes(k)) d++;
        if (")]}".includes(k)) d--;
      }
      if (j >= this.toks.length) throw new ParseError("unclosed", this.pos(), close);
      let e = j;
      const last = this.toks[e - 1];
      if (e - start >= 2 && (last.k === "+" || last.k === "-")) {
        dir = last.k === "+" ? 1 : -1;
        e--;
        if (this.toks[e - 1]?.k === "^") e--;
      } else if (e - start >= 4 && last.k === "}" && ["+", "-"].includes(this.toks[e - 2].k) && this.toks[e - 3].k === "{" && this.toks[e - 4].k === "^") {
        dir = this.toks[e - 2].k === "+" ? 1 : -1;
        e -= 4;
      }
      to = this.sub(this.toks.slice(start, e), e);
      this.i = j + 1;
    } else {
      to = this.is("fn") || this.is("frac") || this.is("(") ? this.atom() : this.boundAtom();
      if (this.is("^") && (this.is("+", 1) || this.is("-", 1)) ) { this.take(); dir = this.take().k === "+" ? 1 : -1; }
      else if ((this.is("+") || this.is("-")) && !this.tok!.s && this.toks[this.i + 1]?.s) dir = this.take().k === "+" ? 1 : -1;
    }
    if (neg) to = { t: "neg", a: to };
    // later terms that still contain the variable must be inside the limit
    const parts: Node[] = [this.term()];
    while (this.is("+") || this.is("-")) {
      const save = this.i;
      const op = this.take();
      const t = this.term();
      const inside = this.toks.slice(save, this.i).some((q) => q.k === "id" && q.v === v.v) && !this.toks.slice(save, this.i).some((q) => q.k === "lim");
      if (!inside) { this.i = save; break; }
      parts.push(op.k === "-" ? { t: "neg", a: t } : t);
    }
    this.leave();
    return { t: "lim", a: parts.length === 1 ? parts[0] : { t: "add", a: parts }, x, to, dir };
  }

  /** sum_(n=1)^inf 1/n^2 */
  sum(): Node {
    this.take();
    this.enter();
    this.expect("_");
    const close = this.is("(") ? ")" : "}";
    if (!this.is("(") && !this.is("{")) throw new ParseError("missing_operand", this.pos(), "_");
    this.take();
    const v = this.expect("id").v;
    this.expect("=");
    const lo = this.expr();
    this.expect(close);
    this.expect("^");
    const hi = this.bound();
    const a = this.term();
    this.leave();
    return { t: "sum", a, x: v, lo, hi };
  }

  // ---- brackets, matrices, sets ----------------------------------------------------

  bracket(): Node {
    const t = this.take();
    let d = 0;
    let j = this.i;
    for (; j < this.toks.length; j++) {
      const k = this.toks[j].k;
      if (d === 0 && k === "]") break;
      if ("([{".includes(k) || k === "begin") d++;
      if (")]}".includes(k) || k === "end") d--;
      if (d < 0) throw new ParseError("unexpected", this.toks[j].p, this.toks[j].v);
    }
    if (j >= this.toks.length) throw new ParseError("unclosed", t.p, "]");
    const inner = this.toks.slice(this.i, j);
    let level = 0;
    let isMatrix = false;
    inner.forEach((q, n) => {
      if (level === 0 && (q.k === ";" || q.k === ",")) isMatrix = true;
      if (level === 0 && n > 0 && q.k === "num" && inner[n - 1].k === "num") isMatrix = true;
      if ("([{".includes(q.k)) level++;
      if (")]}".includes(q.k)) level--;
    });
    if (inner[0]?.k === "[" && inner[inner.length - 1]?.k === "]") isMatrix = true;
    this.i = j + 1;
    this.enter();
    let out: Node;
    if (isMatrix && !(this.is("_") || (this.is("|") && this.is("_", 1)))) out = this.matrix(inner, t.p);
    else {
      out = this.sub(inner, j);
      if (this.is("|") && this.is("_", 1)) this.take();
      if (this.is("_") || (this.is("^") && this.findUnder())) out = this.bounds(out);
    }
    this.leave();
    return out;
  }

  /** [F]^b_a : bounds in the other order */
  findUnder(): boolean {
    for (let j = this.i + 1; j < Math.min(this.toks.length, this.i + 12); j++) {
      const k = this.toks[j].k;
      if (k === "_") return true;
      if (["+", "=", "*", "/"].includes(k)) return false;
    }
    return false;
  }

  matrix(inner: Tok[], p: number): Node {
    let rows: Tok[][] = [];
    if (inner[0]?.k === "[") {
      // [[1, 2], [3, 4]]
      let d = 0;
      let cur: Tok[] = [];
      for (const q of inner) {
        if (q.k === "[") { d++; if (d === 1) { cur = []; continue; } }
        if (q.k === "]") { d--; if (d === 0) { rows.push(cur); continue; } }
        if (d > 0) cur.push(q);
        else if (q.k !== "," && q.k !== ";") throw new ParseError("bad_matrix", q.p, q.v);
      }
    } else rows = splitTop(inner, [";", "row"]);
    if (rows.length && rows[rows.length - 1].length === 0) rows.pop();
    return this.rowsToMatrix(rows, p, ",");
  }

  rowsToMatrix(rows: Tok[][], p: number, sep: string, augFromEnv = 0): Node {
    if (rows.length === 0 || rows.length > LIMITS.matrix) throw new ParseError("bad_matrix", p);
    let aug: number | null = augFromEnv || null;
    const out: Node[][] = rows.map((row) => {
      const halves = splitTop(row, ["|"]);
      if (halves.length > 2) throw new ParseError("bad_matrix", p, "|");
      const cells: Node[] = [];
      halves.forEach((h, n) => {
        const parts = splitTop(h, [sep]).length > 1 || sep === "cell" ? splitTop(h, [sep]) : splitSpaces(h);
        const clean = parts.filter((c) => c.length > 0);
        if (clean.length !== parts.length && !(parts.length === clean.length + 1)) throw new ParseError("bad_matrix", p);
        for (const c of clean) cells.push(this.sub(c, this.toks.length));
        if (n === 0 && halves.length === 2) {
          if (aug !== null && aug !== cells.length) throw new ParseError("bad_matrix", p, "|");
          aug = cells.length;
        }
      });
      return cells;
    });
    const w = out[0].length;
    if (w === 0 || w > LIMITS.matrix + 1 || out.some((r) => r.length !== w)) throw new ParseError("bad_matrix", p);
    if (out.some((r) => r.some((c) => c.t === "mat"))) throw new ParseError("bad_matrix", p);
    return { t: "mat", r: out, aug };
  }

  environment(): Node {
    const t = this.take();
    const [name, bar] = t.v.split(":");
    let d = 1;
    let j = this.i;
    for (; j < this.toks.length; j++) {
      if (this.toks[j].k === "begin") d++;
      if (this.toks[j].k === "end" && --d === 0) break;
    }
    if (j >= this.toks.length) throw new ParseError("unclosed", t.p, name);
    const inner = this.toks.slice(this.i, j);
    this.i = j + 1;
    if (!["pmatrix", "bmatrix", "matrix", "vmatrix", "array", "smallmatrix", "Bmatrix"].includes(name)) throw new ParseError("unsupported", t.p, name);
    const rows = splitTop(inner, ["row"]);
    if (rows.length && rows[rows.length - 1].length === 0) rows.pop();
    this.enter();
    const m = this.rowsToMatrix(rows, t.p, "cell", bar ? Number(bar) : 0);
    this.leave();
    return name === "vmatrix" ? { t: "fn", n: "det", a: [m] } : m;
  }
}

function splitTop(toks: Tok[], seps: string[]): Tok[][] {
  const out: Tok[][] = [[]];
  let d = 0;
  for (const q of toks) {
    if (d === 0 && seps.includes(q.k)) { out.push([]); continue; }
    if ("([{".includes(q.k) || q.k === "begin" || q.k === "{s") d++;
    if (")]}".includes(q.k) || q.k === "end" || q.k === "}s") d--;
    out[out.length - 1].push(q);
  }
  return out;
}

/** [1 2; 3 -4] : cells separated by spaces only */
function splitSpaces(toks: Tok[]): Tok[][] {
  const out: Tok[][] = [[]];
  let d = 0;
  toks.forEach((q, i) => {
    const prev = toks[i - 1];
    const starts = !["+", "*", "/", "^", ")", "]", "}", "_", "'"].includes(q.k);
    const joined = prev && ["+", "-", "*", "/", "^", "fn", "_", "frac"].includes(prev.k);
    const minus = q.k === "-" && toks[i + 1]?.s;
    if (d === 0 && i > 0 && q.s && starts && !joined && !minus) out.push([]);
    if ("([{".includes(q.k)) d++;
    if (")]}".includes(q.k)) d--;
    out[out.length - 1].push(q);
  });
  return out;
}

// ---- size limits -------------------------------------------------------------

/** Rough numeric value of a constant subtree, or null. Used only to refuse towers. */
function constant(n: Node): number | null {
  switch (n.t) {
    case "num": return Number(n.v);
    case "const": return n.n === "pi" ? Math.PI : n.n === "e" ? Math.E : null;
    case "neg": { const a = constant(n.a); return a === null ? null : -a; }
    case "add": { let s = 0; for (const c of n.a) { const v = constant(c); if (v === null) return null; s += v; } return s; }
    case "mul": { let s = 1; for (const c of n.a) { const v = constant(c); if (v === null) return null; s *= v; } return s; }
    case "div": { const a = constant(n.a), b = constant(n.b); return a === null || b === null ? null : a / b; }
    case "pow": { const a = constant(n.a), b = constant(n.b); return a === null || b === null ? null : Math.pow(a, b); }
    case "fn": {
      const a = constant(n.a[0]);
      if (a === null) return null;
      const f = { sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, sinh: Math.sinh, cosh: Math.cosh, tan: Math.tan, cot: (v: number) => 1 / Math.tan(v), sec: (v: number) => 1 / Math.cos(v), csc: (v: number) => 1 / Math.sin(v) }[n.n as "sqrt"];
      return f ? f(a) : n.n === "root" ? Math.abs(a) : ["sin", "cos", "arcsin", "arccos", "arctan", "tanh"].includes(n.n) ? 1 : null;
    }
    default: return null;
  }
}

export function children(n: Node): Node[] {
  switch (n.t) {
    case "add": case "mul": case "fn": case "set": return n.a;
    case "neg": case "diff": return [n.a];
    case "div": case "pow": return [n.a, n.b];
    case "pm": return n.a ? [n.a, n.b] : [n.b];
    case "prime": return n.at ? [n.at] : [];
    case "call": return [n.at];
    case "int": return [n.a, ...(n.lo ? [n.lo] : []), ...(n.hi ? [n.hi] : [])];
    case "bar": return [n.a, n.lo, n.hi];
    case "lim": return [n.a, n.to];
    case "sum": return [n.a, n.lo, n.hi];
    case "mat": return n.r.flat();
    default: return [];
  }
}

export function guard(root: Node): void {
  let nodes = 0;
  const degree = (n: Node): number => {
    if (++nodes > LIMITS.nodes) throw new ParseError("too_big", 0, "nodes");
    if (n.t === "num") {
      if (n.v.replace(".", "").length > LIMITS.digits) throw new ParseError("bad_number", 0, n.v.slice(0, 20));
      return 0;
    }
    if (n.t === "sym") return 1;
    if (n.t === "pow") {
      const e = constant(n.b);
      const base = degree(n.a);
      const eb = degree(n.b);
      if (e !== null) {
        if (!Number.isFinite(e) || Math.abs(e) > LIMITS.exponent) throw new ParseError("too_big", 0, "^");
        const b = constant(n.a);
        if (b !== null && b !== 0 && Math.abs(e * Math.log10(Math.abs(b))) > 60) throw new ParseError("too_big", 0, "^");
        const d = Math.max(1, Math.abs(e)) * base;
        if (d > LIMITS.degree) throw new ParseError("too_big", 0, "^");
        return d;
      }
      return Math.max(base, 1) + eb;
    }
    const kids = children(n).map(degree);
    const d = n.t === "mul" || n.t === "div" ? kids.reduce((a, b) => a + b, 0) : Math.max(0, ...kids);
    if (d > LIMITS.degree) throw new ParseError("too_big", 0, "degree");
    const v = constant(n);
    if (v !== null && (Number.isNaN(v) ? false : Math.abs(v) > 1e60)) throw new ParseError("too_big", 0, "number");
    return d;
  };
  degree(root);
}

// ---- lines -------------------------------------------------------------------------

const NO_SOLUTION = /(?:(?:reel|gerçek|gercel|gerçel)\s+)?(?:çözüm|cozum|kök|kok|çözümü|kökü|cozumu)\s*(?:yoktur|yok)|no\s+(?:real\s+)?(?:solutions?|roots?)|boş\s*küme|bos\s*kume|empty\s+set/iu;
const DIVERGES = /(?:limit(?:i)?\s*)?(?:yoktur|yok\b|mevcut\s+değil(?:dir)?|ıraksak(?:tır)?|iraksak|ıraksar|DNE\b|does\s+not\s+exist|diverges|divergent)/iu;
const CONVERGES = /(?:seri\s+|series\s+)?(?:yakınsak(?:tır)?|yakinsak|yakınsar|converges|convergent)/iu;
const EMPTY_SET = /^(?:(?:x\s*(?:=|∈|\\in)|Ç\s*\.?\s*K?\s*\.?\s*[=:])\s*)?(?:∅|\\emptyset|\\varnothing|\{\s*\})$/u;
const SOLUTION_SET = /^\s*(?:Ç\s*\.?\s*K\s*\.?|Ç|S\.?\s*S\.?|S|x\s*(?:=|∈|\\in))\s*[=:]?\s*\\?\{(.*?)\\?\}\s*$/u;
const ROW_NAME = "[RrSs]_?\\{?([1-6])\\}?";

function readRowOps(prefix: string): RowOp[] | null {
  const ops: RowOp[] = [];
  const parts = prefix.replace(/\\(?:quad|,|;)/g, " ").split(/[,;]|\bve\b|\band\b/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length || parts.length > 6) return null;
  const single = new RegExp("^" + ROW_NAME + "$");
  for (const part of parts) {
    const swap = part.split(/<->|<=>|↔|\\leftrightarrow/);
    if (swap.length === 2) {
      const a = single.exec(swap[0].trim());
      const b = single.exec(swap[1].trim());
      if (!a || !b) return null;
      ops.push({ k: "swap", i: Number(a[1]), j: Number(b[1]) });
      continue;
    }
    const sides = part.split(/->|→|\\to|\\rightarrow|:=|=/).map((s) => s.trim());
    if (sides.length !== 2) return null;
    const l = single.exec(sides[0]);
    const r = single.exec(sides[1]);
    const target = l ?? r;
    if (!target) return null;
    const body = (l ? sides[1] : sides[0]).replace(new RegExp(ROW_NAME, "g"), "R_$1 ");
    let e: Node;
    try { e = parseTokens(tokenize(body, true), {}, body.length); } catch { return null; }
    ops.push({ k: "set", i: Number(target[1]), e });
  }
  return ops;
}

function parseTokens(toks: Tok[], r: Reading, end: number): Node {
  if (!toks.length) throw new ParseError("missing_operand", end);
  const p = new Parser(toks, r, end);
  const e = p.expr();
  if (p.tok) throw new ParseError("unexpected", p.pos(), p.tok.v);
  guard(e);
  return e;
}

function parseRelation(toks: Tok[], r: Reading, end: number): Rel {
  const e: Node[] = [];
  const o: RelOp[] = [];
  let cur: Tok[] = [];
  let d = 0;
  for (const t of toks) {
    if ("([{".includes(t.k) || t.k === "begin") d++;
    if (")]}".includes(t.k) || t.k === "end") d--;
    if (d === 0 && t.k in RELS) {
      e.push(parseTokens(cur, r, t.p));
      o.push(RELS[t.k]);
      cur = [];
    } else cur.push(t);
  }
  e.push(parseTokens(cur, r, end));
  if (e.length > 8) throw new ParseError("too_big", end, "=");
  return { e, o };
}

function hasPm(n: Node): boolean { return n.t === "pm" || children(n).some(hasPm); }

function fixPm(n: Node, sign: 1 | -1): Node {
  const f = (m: Node): Node => fixPm(m, sign);
  switch (n.t) {
    case "pm": {
      const b = f(n.b);
      const signed: Node = n.s * sign > 0 ? b : { t: "neg", a: b };
      return n.a ? { t: "add", a: [f(n.a), signed] } : signed;
    }
    case "add": case "mul": return { ...n, a: n.a.map(f) };
    case "fn": return { ...n, a: n.a.map(f) };
    case "neg": return { ...n, a: f(n.a) };
    case "div": case "pow": return { ...n, a: f(n.a), b: f(n.b) };
    default: return n;
  }
}

function balanced(s: string): boolean {
  let d = 0;
  for (const c of s) { if (c === "(") d++; if (c === ")" && --d < 0) return false; }
  return d === 0;
}

const FILLER = /^(?:diyelim\s+ki|buradan(?:\s+da)?|yani|o\s+halde|öyleyse|demek\s+ki|sonuç\s+olarak|sonuç|cevap|çözüm(?!ü?\s*yok)|dolayısıyla|böylece|toplarsak|çıkarırsak|let|so|then|hence|therefore|thus|answer)\s*[:,]?\s+(?=\S)/iu;
const TAIL = /\s+(?:olsun|dersek|diyelim|alalım|olur|bulunur|olarak\s+bulunur|elde\s+ederiz|elde\s+edilir)$/iu;

/** Wrappers and filler words around the maths. */
function tidy(line: string): string {
  let s = line.replace(/^\\\[|\\\]$|^\\\(|\\\)$/g, " ").replace(/\\(?:over|under)set\s*\{[^{}]*\}\s*\{\s*=\s*\}/g, "=").replace(/^\s*&\s*/, "").replace(/&\s*=/g, "=").replace(/\\\\\s*$/, "").trim();
  s = s.replace(/^\\xrightarrow\s*(?:\[[^\]]*\])?\{((?:[^{}]|\{[^{}]*\})*)\}\s*/, (_, ops: string) => `${ops} : `);
  for (let k = 0; k < 3; k++) s = s.replace(FILLER, "").replace(TAIL, "");
  // x = 2 / x = -2 and x = 2 | x = -2 mean "or"
  s = s.replace(/^\s*([a-z])\s*=\s*([^=/|]+?)\s*[/|]\s*\1\s*=\s*([^=/|]+)$/, "$1 = $2 veya $1 = $3").replace(/^(\s*([a-z])\s*=\s*[^=]+?)\s+v\s+(\2\s*=\s*[^=]+)$/, "$1 veya $3");
  return s.replace(/[.;,]\s*$/, "").trim();
}

/** x ∈ (-∞, 2) ∪ [3, 5) and Ç = (1, ∞) as inequalities for x */
function intervals(text: string, r: Reading): Statement | null {
  const m = /^\s*(?:x\s*(?:∈|\\in)|Ç\s*\.?\s*K?\s*\.?\s*[=:]|S\s*=)\s*(.+)$/u.exec(text.replace(/\\(?:m?left|m?right)\s*(?=[()[\]])/g, ""));
  if (!m) return null;
  const parts = m[1].split(/∪|\\cup|\bU\b|\bveya\b/u).map((p) => p.trim());
  const or: Rel[][] = [];
  const x: Node = { t: "sym", n: "x" };
  for (const p of parts) {
    const q = /^([([])\s*(.+?)\s*[,;]\s*(.+?)\s*([)\]])$/.exec(p);
    if (!q) return null;
    const ends = [q[2], q[3]].map((e) => parseTokens(tokenize(e, true), r, e.length));
    const far = (e: Node): boolean => (e.t === "const" && e.n === "inf") || (e.t === "neg" && e.a.t === "const" && e.a.n === "inf");
    const rels: Rel[] = [];
    if (!far(ends[0])) rels.push({ e: [x, ends[0]], o: [q[1] === "[" ? ">=" : ">"] });
    if (!far(ends[1])) rels.push({ e: [x, ends[1]], o: [q[4] === "]" ? "<=" : "<"] });
    if (!rels.length) return null;
    or.push(rels);
  }
  return { lead: null, or, empty: false, ops: [] };
}

function parseStatement(raw: string, r: Reading): Statement {
  let text = raw.replace(/\/\/.*$/, "").replace(/\\text\s*\{([^{}]*)\}/g, " $1 ").replace(/\bya\s+da\b/giu, " veya ").trim();
  text = tidy(text);
  if (!text) throw new ParseError("empty", 0);
  if (text.length > LIMITS.lineLength) throw new ParseError("too_long", LIMITS.lineLength);

  if (new RegExp("^(?:=>|⇒|∴)?\\s*(?:" + NO_SOLUTION.source + ")$", "iu").test(text) || EMPTY_SET.test(text)) {
    return { lead: null, or: [], empty: true, ops: [] };
  }
  const set = SOLUTION_SET.exec(text.replace(/\\(?:m?left|m?right)\s*(?=\\?[{}])/g, ""));
  if (set) {
    if (!set[1].trim()) return { lead: null, or: [], empty: true, ops: [] };
    const x = /^\s*x/.test(text) ? "x" : "x";
    const cells = splitTop(tokenize(set[1], true), [",", ";"]);
    const or = cells.map((c): Rel[] => [{ e: [{ t: "sym", n: x }, parseTokens(c, r, text.length)], o: ["="] }]);
    return { lead: null, or, empty: false, ops: [] };
  }
  const conv = new RegExp("^(=?)\\s*(?:" + CONVERGES.source + ")$", "iu").exec(text);
  if (conv) return { lead: "=", or: [[{ e: [{ t: "conv" }], o: [] }]], empty: false, ops: [] };
  const span = intervals(text, r);
  if (span) return span;
  if (DIVERGES.test(text)) {
    const only = new RegExp("^(=?)\\s*(?:" + DIVERGES.source + ")$", "iu").exec(text);
    if (only) return { lead: "=", or: [[{ e: [{ t: "dne" }], o: [] }]], empty: false, ops: [] };
    const tail = new RegExp("^(.*)=\\s*(?:" + DIVERGES.source + ")$", "iu").exec(text);
    if (tail) {
      const s = parseStatement(tail[1], r);
      if (s.or.length === 1 && s.or[0].length === 1) {
        s.or[0][0].e.push({ t: "dne" });
        s.or[0][0].o.push("=");
        return s;
      }
    }
  }

  // |1, 2; 3, 4| is a determinant; its semicolons must not split the line
  text = text.replace(/\|([^|=\[\]]*;[^|=\[\]]*)\|/g, (whole, inner: string, at: number) => {
    const before = text.slice(0, at);
    return before.split("[").length === before.split("]").length ? ` det([${inner}]) ` : whole;
  });

  let ops: RowOp[] = [];
  let lead: Statement["lead"] = null;
  const named = /^(.*?[RrSs]_?\{?[1-6].*?)\s*:(?!=)\s*(.+)$/.exec(text);
  if (named) {
    const head = named[1].trim().replace(/^~\s*/, "");
    const got = readRowOps(/^\(.*\)$/.test(head) && balanced(head.slice(1, -1)) ? head.slice(1, -1) : head);
    if (got) { ops = got; text = named[2]; lead = "~"; }
  } else {
    const after = /^(.*\])\s*[,(]?\s*([^\]]*[RrSs]_?\{?[1-6][^\])]*)\)?\s*$/.exec(text);
    if (after) {
      const got = readRowOps(after[2]);
      if (got) { ops = got; text = after[1]; lead = "~"; }
    }
  }

  // a condition in brackets at the end: (x+1)(x-1)/(x-1)  (x != 1)
  let condition: string | null = null;
  const cond = /^(.+?)[,;]?\s*\(([^()]*(?:≠|!=|<|>|≤|≥|\\neq?\b)[^()]*)\)$/.exec(text);
  if (cond) { text = cond[1]; condition = cond[2]; }

  let toks = tokenize(text, !!r.commaIsList);
  while (toks.length && ["=>", "->"].includes(toks[0].k)) toks = toks.slice(1);
  if (toks[0]?.k === "=") { lead = "="; toks = toks.slice(1); }
  else if (toks[0]?.k === "~") { lead = "~"; toks = toks.slice(1); }
  if (!toks.length) throw new ParseError("empty", 0);
  if (toks[0].k === "empty" && toks.length === 1) return { lead: null, or: [], empty: true, ops };

  // \begin{cases} a \\ b \end{cases}
  if (toks[0].k === "begin" && /^(cases|aligned|align|array)/.test(toks[0].v) && toks[toks.length - 1].k === "end" && toks.some((t) => t.k in RELS)) {
    toks = toks.slice(1, -1).filter((t) => t.k !== "cell").map((t) => (t.k === "row" ? { ...t, k: ";" } : t));
    if (toks[toks.length - 1]?.k === ";") toks.pop();
  }

  const end = text.length;
  const or: Rel[][] = [];
  for (const alt of splitTop(toks, ["or"])) {
    if (!alt.length) throw new ParseError("missing_operand", end);
    const rels: Rel[] = [];
    const commas: string[] = [];
    let part: Tok[] = [];
    let d = 0;
    const flush = (sep: string): void => {
      if (!part.length) throw new ParseError("missing_operand", end);
      rels.push(parseRelation(part, r, end));
      commas.push(sep);
      part = [];
    };
    for (const t of alt) {
      if ("([{".includes(t.k) || t.k === "begin") d++;
      if (")]}".includes(t.k) || t.k === "end") d--;
      if (d === 0 && [",", ";", "and", "=>", "->", "cell"].includes(t.k)) flush(t.k); else part.push(t);
    }
    flush("");
    // "x = 2, x = 3" and "x = 2, 3" list alternatives of one unknown; "x = 2, y = 3" holds together
    const isValue = (q: Rel): q is Rel => q.o.length === 1 && q.o[0] === "=" && q.e[0].t === "sym" && !mentions(q.e[1], (q.e[0] as { n: string }).n);
    const base = (q: Rel): string => (q.e[0] as { n: string }).n.replace(/_.*$/, "");
    const filled = rels.map((q, n): Rel => (n > 0 && q.o.length === 0 && isValue(rels[0]) ? { e: [rels[0].e[0], q.e[0]], o: ["="] } : q));
    // y = x^2; y = x + 2 is a system: the right sides still contain unknowns
    const settled = filled.every((q) => q.e.slice(1).every((n) => !["x", "y", "z", "t"].some((u) => mentions(n, u))));
    if (filled.length > 1 && settled && filled.every((q) => isValue(q)) && new Set(filled.map(base)).size === 1 && !commas.includes("and")) {
      for (const q of filled) or.push([q]);
    } else or.push(filled);
  }
  if (condition) {
    const c = parseRelation(tokenize(condition, true), r, end);
    for (const alt of or) alt.push(c);
  }
  // x = 1 ± sqrt(2) stands for two alternatives
  const spread: Rel[][] = [];
  for (const alt of or) {
    if (alt.some((q) => q.e.some(hasPm))) {
      for (const s of [1, -1] as const) spread.push(alt.map((q) => ({ e: q.e.map((n) => fixPm(n, s)), o: q.o })));
    } else spread.push(alt);
  }
  if (spread.length > 12) throw new ParseError("too_big", end, "veya");
  return { lead, or: spread, empty: false, ops };
}

export function mentions(n: Node, name: string): boolean {
  return (n.t === "sym" && n.n === name) || children(n).some((c) => mentions(c, name));
}

const READINGS: Reading[] = [{}, { barWide: true }, { fracTight: true }, { expTight: true }, { fnWide: true }, { commaIsList: true }, { fracTight: true, fnWide: true }];

export function parseLine(raw: string): ParsedLine {
  try {
    const stmt = parseStatement(raw, {});
    const seen = new Set([JSON.stringify(stmt)]);
    const alts: Statement[] = [];
    for (const r of READINGS.slice(1)) {
      try {
        const other = parseStatement(raw, r);
        const key = JSON.stringify(other);
        if (!seen.has(key)) { seen.add(key); alts.push(other); }
      } catch { /* that reading does not exist */ }
    }
    return { ok: true, stmt, alts, latex: statementToLatex(raw, stmt) };
  } catch (e) {
    if (e instanceof ParseError) return { ok: false, code: e.code, pos: e.pos, detail: e.detail.slice(0, 24) };
    if (e instanceof RangeError) return { ok: false, code: "too_deep", pos: 0, detail: "" };
    throw e;
  }
}
