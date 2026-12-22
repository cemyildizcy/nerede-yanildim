// Parser for lines about finite groups: Z_12, <3> = {0, 3, 6, 9}, ord(8) = 12/ebob(12, 8), (1 2 3)(2 4), 1 + <3>, ker f, S_3/A_3.
// It only builds a tree. What (1, 2) means (a cycle or a pair) is decided by the engine, which knows the group.

import { LIMITS, ParseError } from "./ast.ts";
import type { Node, Rel, RelOp, Statement } from "./ast.ts";

type Tok = { k: "num" | "id" | "word" | "op" | "row"; v: string; p: number; s: boolean };
type G = Extract<Node, { t: "g" }>;
const g = (k: G["k"], a: Node[] = [], v?: string): Node => (v === undefined ? { t: "g", k, a } : { t: "g", k, a, v });

const FUNCTIONS: Record<string, G["k"]> = {
  ord: "ord", o: "ord", mertebe: "ord", order: "ord", phi: "phi", varphi: "phi", ebob: "gcd", obeb: "gcd", gcd: "gcd", ekok: "lcm", okek: "lcm", lcm: "lcm",
  sgn: "sgn", sign: "sgn", isaret: "sgn", ker: "ker", cek: "ker", im: "im", "gör": "im", gor: "im",
};
const LATEX: Record<string, string> = {
  langle: "⟨", rangle: "⟩", lbrace: "{", rbrace: "}", "{": "{", "}": "}", cdot: "·", times: "×", circ: "∘", ast: "·", cong: "≅", ncong: "≇", simeq: "≅", equiv: "≡", triangleleft: "⊲", trianglelefteq: "⊲", unlhd: "⊲", lhd: "⊲",
  le: "≤", leq: "≤", in: "∈", notin: "∉", subset: "⊂", subseteq: "⊂", ne: "≠", neq: "≠", to: "→", rightarrow: "→", longrightarrow: "→", mapsto: "→", mid: "|", vert: "|", lvert: "|", rvert: "|", colon: ":",
  varepsilon: "ε", epsilon: "ε", Rightarrow: "⇒", implies: "⇒", Leftrightarrow: "⇒", oplus: "×", lbrack: "[", rbrack: "]", lparen: "(", rparen: ")", div: "/", exponentialE: "e", imaginaryI: "i", infty: "∞",
};
const GREEK = ["alpha", "beta", "gamma", "sigma", "tau", "rho", "pi", "theta", "lambda", "mu", "psi"];
const GREEK_SIGN: Record<string, string> = { α: "alpha", β: "beta", γ: "gamma", σ: "sigma", τ: "tau", ρ: "rho", π: "pi", θ: "theta", λ: "lambda", μ: "mu", ψ: "psi" };
const SUB = "₀₁₂₃₄₅₆₇₈₉", SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** LaTeX and typed signs brought to one alphabet; \\text{...} stays as words. */
function plain(raw: string): string {
  let s = raw.replace(/\\[,;:!]/g, " ").replace(/\\(?:left|right|mleft|mright|big|Big|bigl|bigr|displaystyle|limits|quad|qquad|enspace|thinspace)(?![a-zA-Z])/g, " ");
  // the visual editor nests them: \\operatorname{\\mathrm{ord}}
  for (let k = 0; k < 2; k++) s = s.replace(/\\(?:mathbb|mathbf|mathrm|operatorname|overline|bar|widetilde|mathcal|boldsymbol)\s*\*?\s*\{([^{}]*)\}/g, " $1 ").replace(/\\(?:mathbb|overline|bar)\s*([A-Za-z0-9])/g, " $1 ").replace(/\\text(?:rm|bf|it)?\s*\{([^{}]*)\}/g, " $1 ");
  s = s.replace(/\\pmod\s*\{([^{}]*)\}/g, " (mod $1)").replace(/\\pmod\s*(\d+)/g, " (mod $1)").replace(/\\bmod|\\mod/g, " mod ");
  for (let k = 0; k < 4; k++) s = s.replace(/\\[dt]?frac\s*(\{(?:[^{}]|\{[^{}]*\})*\})\s*(\{(?:[^{}]|\{[^{}]*\})*\})/g, "{$1/$2}").replace(/\\[dt]?frac\s*(\d)\s*(\d)/g, "{$1/$2}");
  s = s.replace(/\\begin\s*\{[pb]matrix\}([\s\S]*?)\\end\s*\{[pb]matrix\}/g, (_, m: string) => `⟦${m.replace(/&/g, " ").replace(/\\\\/g, ";")}⟧`);
  s = s.replace(/\\([{}])/g, (_, c: string) => (c === "{" ? "❴" : "❵"));
  s = s.replace(/\\[ ,;:!]/g, " ").replace(/\\([A-Za-z]+)/g, (all, name: string) => (name === "lbrace" ? "❴" : name === "rbrace" ? "❵" : Object.hasOwn(LATEX, name) ? ` ${LATEX[name]} ` : ` ${name} `));
  s = s.replace(/ℤ/g, "Z").replace(/[−–]/g, "-").replace(/[⋅∙*•]/g, "·").replace(/[⊴◁]/g, "⊲").replace(/⊆/g, "⊂").replace(/[〈⟪]/g, "⟨").replace(/[〉⟫]/g, "⟩").replace(/->/g, "→").replace(/=>/g, "⇒").replace(/!=/g, "≠").replace(/<=/g, "≤").replace(/~=/g, "≅").replace(/φ|ϕ|varphi/g, " phi ").replace(/[ₙ]/g, "_n").replace(/\*(?=\s*$)/, "·");
  s = s.replace(/[₀-₉]+/g, (r) => "_" + [...r].map((c) => SUB.indexOf(c)).join("")).replace(/(⁻?)([⁰¹²³⁴-⁹]+)/g, (_, m: string, r: string) => `^{${m ? "-" : ""}${[...r].map((c) => SUP.indexOf(c)).join("")}}`);
  return s.replace(/[αβγστρπθλμψ]/g, (c) => ` ${GREEK_SIGN[c]} `);
}

function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0, s = false;
  const push = (k: Tok["k"], v: string, n: number): void => { out.push({ k, v, p: i, s }); s = false; i += n; };
  while (i < src.length) {
    if (out.length > LIMITS.tokens) throw new ParseError("too_long", i);
    const c = src[i];
    if (/[\s$]/.test(c)) { s = true; i++; continue; }
    const n = /^\d+/.exec(src.slice(i));
    if (n) {
      if (n[0].length > LIMITS.digits) throw new ParseError("bad_number", i, n[0].slice(0, 20));
      push("num", n[0], n[0].length);
      continue;
    }
    const w = /^\p{L}+/u.exec(src.slice(i));
    if (w) {
      const v = w[0];
      if (Object.hasOwn(FUNCTIONS, v.toLowerCase()) && !(v.length === 1 && !/^\s*[({]/.test(src.slice(i + 1)))) push("word", FUNCTIONS[v.toLowerCase()], v.length);
      else if (v === "mod" || GREEK.includes(v)) push(v === "mod" ? "word" : "id", v, v.length);
      else if (/^[A-Za-zε]+$/.test(v) && v.length <= 4) { for (const q of v) push("id", q === "ε" ? "e" : q, 1); }
      else throw new ParseError("unknown_word", i, v);
      continue;
    }
    if ("+-·×∘/^_=≠≅≇≡⊲≤∈∉⊂→⇒()[]{}❴❵⟨⟩<>⟦⟧|,;:'".includes(c)) { push("op", c, 1); continue; }
    throw new ParseError("unknown_symbol", i, c);
  }
  return out;
}

class Parser {
  toks: Tok[];
  i = 0;
  depth = 0;
  bars = 0;
  end: number;
  /** typed by hand: { } are the brackets of a set; in LaTeX they only group */
  typed: boolean;
  constructor(toks: Tok[], end: number, typed: boolean) { this.toks = toks; this.end = end; this.typed = typed; }
  get tok(): Tok | undefined { return this.toks[this.i]; }
  is(v: string, off = 0): boolean { const t = this.toks[this.i + off]; return t !== undefined && t.k !== "num" && t.v === v; }
  pos(): number { return this.tok?.p ?? this.end; }
  take(): Tok { return this.toks[this.i++]; }
  expect(v: string): void { if (!this.is(v)) throw new ParseError(this.tok ? "unexpected" : "unclosed", this.pos(), this.tok?.v ?? v); this.i++; }

  expr(): Node {
    if (++this.depth > LIMITS.depth) throw new ParseError("too_deep", this.pos());
    const parts: Node[] = [];
    let neg = false;
    if (this.is("-")) { this.take(); neg = true; }
    const first = this.term();
    parts.push(neg ? { t: "neg", a: first } : first);
    while (this.is("+") || this.is("-")) {
      const op = this.take().v, t = this.term();
      parts.push(op === "-" ? { t: "neg", a: t } : t);
    }
    this.depth--;
    let out: Node = parts.length === 1 ? parts[0] : { t: "add", a: parts };
    if (this.is("mod")) { this.take(); out = g("mod", [out, this.factor()]); }
    return out;
  }

  starts(): boolean {
    const t = this.tok;
    if (!t) return false;
    if (t.k === "num" || t.k === "id") return true;
    if (t.k === "word") return t.v !== "mod";
    return "([❴⟨<⟦".includes(t.v) || (t.v === "|" && this.bars === 0);
  }

  term(): Node {
    let left = this.factor();
    for (;;) {
      if (this.is("·") || this.is("∘")) { this.take(); left = product(left, this.factor()); }
      else if (this.is("×")) { this.take(); left = g("times", left.t === "g" && left.k === "times" ? [...left.a, this.factor()] : [left, this.factor()]); }
      else if (this.is("/")) { this.take(); left = { t: "div", a: left, b: this.factor() }; }
      else if (this.starts() && !(this.tok!.k === "num" && this.toks[this.i - 1].k === "num")) left = product(left, this.factor());
      else break;
    }
    return left;
  }

  factor(): Node {
    let base = this.atom();
    while (this.is("^")) {
      this.take();
      if (this.is("·") || this.is("×")) { this.take(); base = g("units", [base]); continue; } // Z_12^*
      if (this.is("{") && (this.is("·", 1) || this.is("×", 1)) && this.is("}", 2)) { this.i += 3; base = g("units", [base]); continue; }
      let e: Node;
      if (this.is("{") || this.is("(")) { const close = this.take().v === "{" ? "}" : ")"; e = this.expr(); this.expect(close); }
      else { const neg = this.is("-"); if (neg) this.take(); e = this.atom(); if (neg) e = { t: "neg", a: e }; }
      base = { t: "pow", a: base, b: e };
    }
    return base;
  }

  list(close: string): Node[] {
    const out: Node[] = [];
    while (!this.is(close)) {
      out.push(this.expr());
      if (this.is(",") || this.is(";")) this.take(); else if (!this.is(close)) throw new ParseError(this.tok ? "unexpected" : "unclosed", this.pos(), this.tok?.v ?? close);
      if (out.length > 60) throw new ParseError("too_big", this.pos(), "{");
    }
    this.take();
    return out;
  }

  index(): Node | null {
    if (!this.is("_")) return null;
    this.take();
    if (this.is("{")) { this.take(); const e = this.expr(); this.expect("}"); return e; }
    const t = this.take();
    if (!t || (t.k !== "num" && t.k !== "id")) throw new ParseError("unexpected", t?.p ?? this.end, t?.v ?? "_");
    return t.k === "num" ? { t: "num", v: String(Number(t.v)) } : { t: "sym", n: t.v };
  }

  atom(): Node {
    const t = this.tok;
    if (!t) throw new ParseError("missing_operand", this.end);
    if (t.k === "num") { this.take(); return { t: "num", v: String(Number(t.v)) }; }
    if (t.k === "word") {
      if (t.v === "mod") throw new ParseError("missing_operand", t.p, "mod");
      this.take();
      const k = t.v as G["k"];
      if (k === "phi" && !this.is("(") && !this.is("{")) return { t: "sym", n: "phi" };
      if (k === "ker" || k === "im") {
        const open = this.is("(");
        if (open) this.take();
        const f = this.atom();
        if (open) this.expect(")");
        return g(k, [f]);
      }
      if (this.is("(") || this.is("{")) {
        const close = this.take().v === "(" ? ")" : "}";
        return g(k, this.list(close));
      }
      return g(k, [this.factor()]);
    }
    if (t.k === "id") {
      this.take();
      if ("ZSADCUQ".includes(t.v)) {
        const n = this.index();
        if (n) return g("group", [n], t.v);
        if (t.v === "U" && this.is("(")) { this.take(); const e = this.expr(); this.expect(")"); return g("group", [e], "U"); }
        if (t.v === "Z" && this.is("/")) {
          // Z/12Z
          const save = this.i;
          this.take();
          if (this.tok?.k === "num") { const m = this.take(); if (this.is("Z")) { this.take(); return g("group", [{ t: "num", v: m.v }], "Z"); } }
          this.i = save;
        }
        if (t.v === "Z") return g("group", [], "Z");
      }
      const sub = this.index();
      const n = t.v + (sub ? "_" + (sub.t === "num" ? sub.v : sub.t === "sym" ? sub.n : "0") : "");
      if (/^(?:[fgh]|phi|psi|theta|pi)$/.test(t.v) && this.is("(")) {
        this.take();
        const at = this.list(")");
        return { t: "call", n, at: at.length === 1 ? at[0] : g("paren", at, ",") };
      }
      return { t: "sym", n };
    }
    this.take();
    if (t.v === "{") { const e = this.list("}"); return this.typed || e.length !== 1 ? g("set", e) : g("round", e); }
    if (t.v === "❴") return g("set", this.list("❵"));
    if (t.v === "⟨") return g("gen", this.list("⟩"));
    if (t.v === "<") return g("gen", this.list(">"));
    if (t.v === "|") {
      this.bars++;
      const e = this.expr();
      this.expect("|");
      this.bars--;
      return g("size", [e]);
    }
    if (t.v === "[") { const a = this.expr(); this.expect(":"); const b = this.expr(); this.expect("]"); return g("index", [a, b]); }
    if (t.v === "⟦") {
      const rows: Node[] = [];
      let width = 0;
      while (!this.is("⟧")) {
        const n = this.take();
        if (!n) throw new ParseError("unclosed", this.end, "]");
        if (n.k === "num") rows.push({ t: "num", v: n.v });
        else if (n.v === ";" && !width) width = rows.length;
        else throw new ParseError("bad_matrix", n.p, n.v);
      }
      this.take();
      if (!width || rows.length !== 2 * width) throw new ParseError("bad_matrix", t.p);
      return g("tworow", rows);
    }
    if (t.v === "(") {
      // (1 2 3), (1, 2, 3), (123), (1): numbers only, the engine decides what they are
      let j = this.i;
      const nums: Node[] = [];
      let commas = false;
      while (this.toks[j] && (this.toks[j].k === "num" || this.toks[j].v === ",")) { if (this.toks[j].k === "num") nums.push({ t: "num", v: String(Number(this.toks[j].v)) }); else commas = true; j++; }
      if (nums.length && this.toks[j]?.k === "op" && this.toks[j].v === ")" && (nums.length === 1 || !commas || j - this.i === 2 * nums.length - 1)) {
        this.i = j + 1;
        return g("paren", nums, commas ? "," : " ");
      }
      const e = this.list(")");
      return e.length === 1 ? g("round", e) : g("paren", e, ",");
    }
    throw new ParseError("missing_operand", t.p, t.v);
  }
}

function product(a: Node, b: Node): Node { return { t: "mul", a: a.t === "mul" ? [...a.a, b] : [a, b] }; }

/** Brackets that only group are dropped once the tree is built. */
function strip(n: Node): Node {
  const f = strip;
  switch (n.t) {
    case "g": return n.k === "round" ? f(n.a[0]) : { ...n, a: n.a.map(f) };
    case "add": case "mul": return { ...n, a: n.a.map(f) };
    case "neg": return { ...n, a: f(n.a) };
    case "div": case "pow": return { ...n, a: f(n.a), b: f(n.b) };
    case "call": return { ...n, at: f(n.at) };
    default: return n;
  }
}

let typed = true;
const parse = (text: string): Node => {
  const toks = tokens(text);
  if (!toks.length) throw new ParseError("missing_operand", 0);
  const p = new Parser(toks, text.length, typed);
  const e = p.expr();
  if (p.tok) throw new ParseError("unexpected", p.pos(), p.tok.v);
  return strip(e);
};

const claim = (v: string, a: Node[]): Rel => ({ e: [g("claim", a, v)], o: [] });

/** Splits at the top level only. */
function split(s: string, seps: string): { part: string; sep: string }[] {
  const out: { part: string; sep: string }[] = [];
  let d = 0, from = 0, bar = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ("([{❴⟨⟦".includes(c) || (c === "<" && /^<[^=<>]*>/.test(s.slice(i)))) d++;
    else if (")]}❵⟩⟧".includes(c) || (c === ">" && d > 0)) d--;
    else if (c === "|") bar ^= 1;
    else if (d === 0 && seps.includes(c) && !(c === ":" && bar)) { out.push({ part: s.slice(from, i), sep: c }); from = i + 1; }
  }
  out.push({ part: s.slice(from), sep: "" });
  return out;
}

const WORDS: [string, RegExp][] = [
  ["isomorphism", /(?:bir\s+)?izomorfizma(?:dır|dir)?|(?:is\s+)?an?\s+isomorphism/iu], ["hom", /(?:bir\s+)?(?:grup\s+)?homomorfizma(?:sı)?(?:dır|dir)?|(?:is\s+)?a\s+homomorphism/iu],
  ["injective", /(?:bire\s*bir|1-1)(?:dir)?|(?:is\s+)?injective|(?:is\s+)?one-to-one/iu], ["surjective", /örten(?:dir)?|(?:is\s+)?surjective|(?:is\s+)?onto/iu],
  ["cyclic", /devirli(?:dir)?(?:\s+(?:grup|bir\s+grup)(?:tur)?)?|devirsel(?:dir)?|(?:is\s+)?cyclic/iu], ["abelian", /değişmeli(?:dir)?(?:\s+grup(?:tur)?)?|abel(?:yen|ian)?(?:dir)?|(?:is\s+)?abelian/iu],
  ["normal", /normal(?:dir)?(?:\s+alt\s*grup(?:tur|udur)?)?|(?:is\s+)?(?:a\s+)?normal(?:\s+subgroup)?/iu], ["subgroup", /(?:bir\s+)?alt\s*grup(?:tur|udur|u)?|(?:is\s+)?a\s+subgroup/iu],
  ["even", /çift(?:tir)?(?:\s+permütasyon(?:dur)?)?|(?:is\s+)?(?:an\s+)?even(?:\s+permutation)?/iu], ["odd", /tek(?:tir)?(?:\s+permütasyon(?:dur)?)?|(?:is\s+)?(?:an\s+)?odd(?:\s+permutation)?/iu],
];
const LISTS: [string, RegExp][] = [
  ["generators", /(?:üreteçler(?:i)?|üreticiler(?:i)?|generators)/iu], ["subgroups", /(?:alt\s*gruplar(?:ı)?|subgroups)/iu],
  ["left_cosets", /(?:(?:sol|left)\s+(?:kosetler(?:i)?|kalan\s+sınıflar(?:ı)?|yan\s+kümeler(?:i)?|cosets))/iu], ["right_cosets", /(?:(?:sağ|right)\s+(?:kosetler(?:i)?|kalan\s+sınıflar(?:ı)?|yan\s+kümeler(?:i)?|cosets))/iu],
  ["cosets", /(?:(?:kosetler(?:i)?|kalan\s+sınıflar(?:ı)?|yan\s+kümeler(?:i)?)|cosets)/iu], ["order_elements", /(?:elemanlar(?:ı)?|elements)/iu],
];
const NONE = "(?:\\s+değil(?:dir)?)";
const FILLER = /^(?:o\s+halde|buradan|yani|demek\s+ki|sonuç(?:\s+olarak)?|dolayısıyla|so|then|hence|thus|therefore)\s*[:,]?\s+/iu;
const LEFT_TO_RIGHT = /[,;]?\s*\(?\s*(?:(soldan\s+sağa|left\s+to\s+right)|(sağdan\s+sola|right\s+to\s+left))\s*\)?\s*$/iu;

function relations(text: string): Rel[] {
  const out: Rel[] = [];
  for (const { part } of split(text, ",;⇒")) {
    let s = part.trim();
    if (!s) throw new ParseError("missing_operand", 0);
    // f: Z_12 → Z_4
    const map = /^([fgh]|phi|psi|theta|pi|\s*(?:phi|psi|theta|pi)\s*)\s*:\s*(.+?)\s*→\s*(.+)$/u.exec(s);
    if (map) { out.push({ e: [g("map", [parse(map[2]), parse(map[3])], map[1].trim())], o: [] }); continue; }
    // f(x) = x (mod 5) takes a remainder, 2^6 = 12 (mod 13) compares remainders
    if (/^(?:[fgh]|phi|psi)\s*\(/.test(s) && !s.includes("≡")) s = s.replace(/\(\s*mod\s*([^()]+)\)/, " mod $1");
    const cong = /^(.*[≡=].*?)\s*(?:\(\s*mod\s*([^()]+)\)|(?<=≡.*)mod\s*(\S+))\s*$/u.exec(s);
    if (cong) {
      const sides = cong[1].split(/[≡=]/).map((q) => parse(q));
      out.push(claim("cong", [...sides, parse(cong[2] ?? cong[3])]));
      continue;
    }
    let done = false;
    for (const [name, re] of WORDS) {
      const m = new RegExp(`^(.+?)\\s+(?:${re.source})(${NONE})?$`, "iu").exec(s);
      const no = /\s+(?:is\s+)?not\s+(?:a\s+|an\s+)?/iu.exec(s);
      if (!m) continue;
      s = m[1].replace(/\s+(?:is\s+)?not$/iu, "").replace(/['’]\p{L}+$/u, "");
      const twice = /^(.+?),?\s+(?:de|da|in|içinde)\s+/iu.exec(s);
      out.push(claim((m[2] || no ? "not_" : "") + name, [parse(twice ? s.slice(twice[0].length) : s)]));
      done = true;
      break;
    }
    if (done) continue;
    const negated = new RegExp(`${NONE}$`, "iu").exec(s);
    if (negated) s = s.slice(0, negated.index);
    for (const [sign, name] of [["≇", "not_iso"], ["≅", "iso"], ["⊲", "normal"], ["≤", "subgroup"], ["∈", "in"], ["∉", "not_in"], ["⊂", "subset"]] as const) {
      const sides = split(s, sign);
      if (sides.length === 2) { out.push(claim(negated ? `not_${name}`.replace("not_not_", "") : name, sides.map((q) => parse(q.part)))); done = true; break; }
      if (sides.length > 2) { for (let k = 0; k + 1 < sides.length; k++) out.push(claim(name, [parse(sides[k].part), parse(sides[k + 1].part)])); done = true; break; }
    }
    if (done) continue;
    const e: Node[] = [], o: RelOp[] = [];
    for (const q of split(s, "=≠≡")) { e.push(parse(q.part)); if (q.sep) o.push(q.sep === "≠" ? "!=" : "="); }
    if (e.length > 10) throw new ParseError("too_big", 0, "=");
    out.push({ e, o });
  }
  return out;
}

/** x, x - 3, 2x : something with an unknown and nothing that only groups have */
const withLetter = (n: Node): boolean => (n.t === "sym" ? "xyz".includes(n.n) : n.t === "add" || n.t === "mul" ? n.a.some(withLetter) && !n.a.some((c) => c.t === "g") : n.t === "neg" && withLetter(n.a));

export function groupStatement(raw: string): Statement {
  typed = !/\\(?!text|to\b)[a-zA-Z{]/.test(raw);
  let text = plain(raw.replace(/\/\/.*$/, "")).replace(FILLER, "").replace(/[.;]\s*$/, "").replace(/\s+(?:olsun|dir|dır|bulunur|olur)\s*$/iu, "").trim();
  if (text.length > LIMITS.lineLength) throw new ParseError("too_long", LIMITS.lineLength);
  const way = LEFT_TO_RIGHT.exec(text);
  if (way) text = text.slice(0, way.index);
  const s: Statement = { lead: null, or: [], empty: false, ops: [] };
  if (/^=/.test(text)) { s.lead = "="; text = text.slice(1).trim(); }
  if (/^⇒/.test(text)) text = text.slice(1).trim();
  if (/^(?:çözüm\s+yok(?:tur)?|no\s+solutions?)$/iu.test(text)) return { ...s, empty: true };
  if (!text && !way) throw new ParseError("empty", 0);
  const some = /^(?:mertebesi\s+(\d+)\s+olan\s+elemanlar(?:ı)?|(\d+)\s*\.?\s*mertebeden\s+elemanlar(?:ı)?|elements\s+of\s+order\s+(\d+))\s*[:=]\s*(.+)$/iu.exec(text);
  if (some) {
    const items = split(some[4].replace(/^❴(.*)❵$/u, "$1"), ",;").map((q) => parse(q.part));
    s.or = [[claim("order_elements", [{ t: "num", v: some[1] ?? some[2] ?? some[3] }, ...items])]];
    return s;
  }
  for (const [name, re] of LISTS) {
    const m = new RegExp(`^(?:(.+?)(?:['’]?\\p{L}{0,4})?\\s+)??(?:${re.source})\\s*[:=]\\s*(.+)$`, "iu").exec(text);
    if (m) {
      const items = split(m[2].replace(/^❴(.*)❵$/u, "$1"), ",;").map((q) => parse(q.part));
      s.or = [[claim(name, [m[1] ? parse(m[1]) : g("none"), ...items])]];
      return s;
    }
  }
  const alts = text.split(/\s+(?:veya|or|ya\s+da)\s+/iu);
  let rels = alts.map((q) => relations(q));
  // x = 2, 5, 8, 11 lists the solutions
  if (rels.length === 1 && rels[0].length > 1 && rels[0][0].o.length === 1 && rels[0][0].o[0] === "=" && withLetter(rels[0][0].e[0])) {
    const x = rels[0][0].e[0]; // also x - 3 = 0, 5, 10
    const value = (r: Rel): boolean => r.o.length === 1 && JSON.stringify(r.e[0]) === JSON.stringify(x);
    if (rels[0].slice(1).every((r) => r.o.length === 0 && r.e[0].t !== "g" || value(r))) rels = rels[0].map((r) => [value(r) ? r : { e: [x, r.e[0]], o: ["="] }]);
  }
  s.or = rels;
  if (way) s.or[0] = [...(s.or[0] ?? []), claim(way[1] ? "left_to_right" : "right_to_left", [])];
  return s;
}

const SIGNS = [
  /(?:\bZ|ℤ|\\mathbb\s*\{?\s*Z\s*\}?|\bS|\bA|\bD|\bU|\bQ|\bC)\s*(?:_\s*\{?\s*\d|[₀-₉])/u, /\bU\s*\(\s*\d+\s*\)/, /\b(?:ord|ebob|obeb|ekok|sgn|ker)\b|\\ker|\bmertebe/iu, /(?:φ|ϕ|\\varphi|\\phi|\bphi)\s*(?:\\left)?\s*\(\s*\d/, /⟨|\\langle/,
  /\|\s*[GHKN]\s*\|/, /\[\s*[A-Z][^\]]*:\s*(?:[A-Z⟨<]|\\langle)/, /\((?:\d\s+)+\d\)/, /\bmod\s*\d|\\pmod/, /≅|\\cong|⊲|\\triangleleft|\\trianglelefteq/, /homomorfizma|izomorfizma|devirli|alt\s*grup|homomorphism|cyclic|subgroup/iu,
];
/** Is this solution about groups? */
export const aboutGroups = (lines: string[]): boolean => lines.some((l) => SIGNS.some((re) => re.test(l)));

// ---- printing ---------------------------------------------------------------------------

const CLAIM: Record<string, [string, string]> = {
  isomorphism: ["izomorfizma", "is an isomorphism"], hom: ["homomorfizma", "is a homomorphism"], injective: ["birebir", "is injective"], surjective: ["örten", "is surjective"], cyclic: ["devirli", "is cyclic"], abelian: ["değişmeli", "is abelian"],
  normal: ["normal", "is normal"], subgroup: ["alt grup", "is a subgroup"], even: ["çift", "is even"], odd: ["tek", "is odd"],
};
const LIST: Record<string, [string, string]> = { generators: ["üreteçler", "generators"], subgroups: ["alt gruplar", "subgroups"], cosets: ["kosetler", "cosets"], left_cosets: ["sol kosetler", "left cosets"], right_cosets: ["sağ kosetler", "right cosets"], order_elements: ["elemanlar", "elements"] };
export const GROUP_WORDS = { en: false };

export function groupLatex(n: G, f: (n: Node) => string, tight: (n: Node) => string): string {
  const w = GROUP_WORDS.en ? 1 : 0, all = n.a.map(f), list = all.join(",\\; ");
  switch (n.k) {
    case "group": return n.v === "U" ? `U(${all[0]})` : n.v === "Z" ? (all.length ? `\\mathbb{Z}_{${all[0]}}` : "\\mathbb{Z}") : `${n.v}_{${all[0]}}`;
    case "units": return `${tight(n.a[0])}^{\\times}`;
    case "gen": return `\\langle ${list}\\rangle `;
    case "set": return `\\{${list}\\}`;
    case "paren": return `\\left(${n.v === "," ? list : all.join("\\;\\, ")}\\right)`;
    case "round": return `\\left(${list}\\right)`;
    case "tworow": { const k = all.length / 2; return `\\begin{pmatrix}${all.slice(0, k).join(" & ")} \\\\ ${all.slice(k).join(" & ")}\\end{pmatrix}`; }
    case "ord": return `\\operatorname{ord}\\left(${list}\\right)`;
    case "phi": return `\\varphi\\left(${list}\\right)`;
    case "gcd": return `\\operatorname{${w ? "gcd" : "ebob"}}\\left(${list}\\right)`;
    case "lcm": return `\\operatorname{${w ? "lcm" : "ekok"}}\\left(${list}\\right)`;
    case "sgn": return `\\operatorname{sgn}\\left(${list}\\right)`;
    case "ker": return `\\ker ${all[0]}`;
    case "im": return `\\operatorname{im} ${all[0]}`;
    case "size": return `\\left|${all[0]}\\right|`;
    case "index": return `[${all[0]}:${all[1]}]`;
    case "times": return n.a.map(tight).join(" \\times ");
    case "mod": return `${all[0]} \\bmod ${tight(n.a[1])}`;
    case "map": return `${["f", "g", "h"].includes(n.v!) ? n.v : `\\${n.v}`}: ${all[0]} \\to ${all[1]}`;
    case "none": return "";
    case "claim": {
      const no = n.v!.startsWith("not_"), v = n.v!.replace(/^not_/, "");
      if (v === "left_to_right" || v === "right_to_left") return `\\text{${{ left_to_right: ["soldan sağa", "left to right"], right_to_left: ["sağdan sola", "right to left"] }[v][w]}}`;
      if (v === "cong") return `${all.slice(0, -1).join(" \\equiv ")} \\pmod{${all[all.length - 1]}}`;
      if (v === "order_elements") return w ? `\\text{elements of order }${all[0]}\\text{: }${all.slice(1).join(",\\; ")}` : `${all[0]}\\text{. mertebeden elemanlar: }${all.slice(1).join(",\\; ")}`;
      if (Object.hasOwn(LIST, v)) return `${n.a[0].t === "g" && n.a[0].k === "none" ? "" : `${all[0]}\\;`}\\text{${LIST[v][w]}: }${all.slice(1).join(",\\; ")}`;
      if (n.a.length === 2) return `${all[0]} ${{ iso: no ? "\\ncong" : "\\cong", normal: "\\trianglelefteq", subgroup: "\\le", in: no ? "\\notin" : "\\in", subset: "\\subseteq" }[v]} ${all[1]}`;
      return `${all[0]}\\text{ ${w && no ? CLAIM[v][1].replace("is ", "is not ") : CLAIM[v][w]}${!w && no ? " değil" : ""}}`;
    }
  }
}
