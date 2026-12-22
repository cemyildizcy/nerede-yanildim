import { LIMITS, ParseError } from "./ast.ts";

export type Tok = {
  /** num, id, fn, dvar, word or the operator itself */
  k: string;
  v: string;
  p: number;
  /** white space before the token */
  s: boolean;
};

const WORDS: Record<string, [string, string]> = {
  arcsin: ["fn", "arcsin"], arccos: ["fn", "arccos"], arctan: ["fn", "arctan"], arccot: ["fn", "arccot"],
  arctg: ["fn", "arctan"], arcctg: ["fn", "arccot"],
  sinh: ["fn", "sinh"], cosh: ["fn", "cosh"], tanh: ["fn", "tanh"],
  cosec: ["fn", "csc"], cotg: ["fn", "cot"], ctg: ["fn", "cot"],
  sin: ["fn", "sin"], cos: ["fn", "cos"], tan: ["fn", "tan"], tg: ["fn", "tan"],
  cot: ["fn", "cot"], sec: ["fn", "sec"], csc: ["fn", "csc"],
  ln: ["fn", "ln"], log: ["fn", "log"], exp: ["fn", "exp"],
  sqrt: ["fn", "sqrt"], cbrt: ["fn", "cbrt"], abs: ["fn", "abs"], det: ["fn", "det"],
  lim: ["lim", "lim"], sum: ["sum", "sum"], int: ["int", "int"], inf: ["const", "inf"], infty: ["const", "inf"], pi: ["const", "pi"],
  alpha: ["id", "alpha"], beta: ["id", "beta"], gamma: ["id", "gamma"], theta: ["id", "theta"],
  kappa: ["id", "kappa"], tau: ["id", "tau"], sigma: ["id", "sigma"], rho: ["id", "rho"],
  lambda: ["id", "lambda"], omega: ["id", "omega"], phi: ["id", "phi"], delta: ["id", "Delta"], Delta: ["id", "Delta"],
};
const WORD_KEYS = Object.keys(WORDS).sort((a, b) => b.length - a.length);

const WHOLE: Record<string, [string, string]> = {
  max: ["id", "max"], maks: ["id", "max"], maksimum: ["id", "max"], maximum: ["id", "max"], min: ["id", "min"], minimum: ["id", "min"],
  veya: ["or", "or"], or: ["or", "or"],
  ve: ["and", "and"], and: ["and", "and"], oo: ["const", "inf"],
  ise: ["=>", "=>"], iken: ["=>", "=>"], icin: ["=>", "=>"], olunca: ["=>", "=>"], ken: ["=>", "=>"], when: ["=>", "=>"],
};

const COMMANDS: Record<string, [string, string] | null> = {
  frac: ["frac", ""], dfrac: ["frac", ""], tfrac: ["frac", ""], cfrac: ["frac", ""],
  partial: ["partial", "∂"], nabla: ["nabla", "∇"], langle: ["(", "("], rangle: [")", ")"], Vert: ["|", "|"], lVert: ["|", "|"], rVert: ["|", "|"], ell: ["id", "l"],
  vec: null, overrightarrow: null, hat: null, boldsymbol: null, bm: null, overline: null, max: ["id", "max"], min: ["id", "min"],
  cdot: ["*", "*"], times: ["*", "×"], ast: ["*", "*"], div: ["/", "/"],
  to: ["->", "->"], rightarrow: ["->", "->"], longrightarrow: ["->", "->"], leftrightarrow: ["<->", "<->"],
  Rightarrow: ["=>", "=>"], implies: ["=>", "=>"], iff: ["=>", "=>"], Leftrightarrow: ["=>", "=>"], therefore: ["=>", "=>"],
  Longrightarrow: ["=>", "=>"], Longleftrightarrow: ["=>", "=>"],
  pm: ["pm", "+"], mp: ["pm", "-"],
  le: ["<=", "<="], leq: ["<=", "<="], ge: [">=", ">="], geq: [">=", ">="], ne: ["!=", "!="], neq: ["!=", "!="],
  lt: ["<", "<"], gt: [">", ">"],
  mid: ["|", "|"], vert: ["|", "|"], lvert: ["|", "|"], rvert: ["|", "|"],
  in: ["in", "in"], emptyset: ["empty", ""], varnothing: ["empty", ""],
  prime: ["'", "'"], lor: ["or", "or"], vee: ["or", "or"], land: ["and", "and"], wedge: ["and", "and"],
  cup: ["or", "or"], sim: ["~", "~"], approx: ["=", "="], simeq: ["=", "="], degree: ["deg", "°"], circ: ["deg", "°"], backslash: null, displaystyle: null, textstyle: null, limits: null, nolimits: null,
  quad: null, qquad: null, big: null, Big: null, bigg: null, Bigg: null, bigl: null, bigr: null, Bigl: null, Bigr: null,
  biggl: null, biggr: null, Biggl: null, Biggr: null, middle: null,
  // what the visual editor writes
  exponentialE: ["const", "e"], imaginaryI: ["const", "i"], lbrack: ["[", "["], rbrack: ["]", "]"], lparen: ["(", "("], rparen: [")", ")"],
  colon: [":", ":"], enspace: null, enskip: null, thinspace: null, mathstrut: null, longleftrightarrow: ["<->", "<->"],
  lbrace: ["{s", "{"], rbrace: ["}s", "}"], arcsin: ["fn", "arcsin"], varphi: ["id", "phi"],
};

const CHARS: Record<string, string> = {
  "−": "-", "–": "-", "—": "-", "·": "*", "∙": "*", "⋅": "*", "÷": "/", "∕": "/", "⁄": "/",
  "’": "'", "′": "'", "‘": "'", "`": "'", "″": "''", "（": "(", "）": ")", "\u00a0": " ", "\u2009": " ", "\u202f": " ",
  "\u200b": "", "≈": "=", "≅": "=", "⟹": "⇒", "⟶": "→", "•": "*", "\u2061": "", "，": ",", "∣": "|", "ı": "i",
};
const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const SUB = "₀₁₂₃₄₅₆₇₈₉";
const GREEK: Record<string, [string, string]> = {
  "π": ["const", "pi"], "∞": ["const", "inf"], "θ": ["id", "theta"], "α": ["id", "alpha"], "β": ["id", "beta"],
  "γ": ["id", "gamma"], "λ": ["id", "lambda"], "ω": ["id", "omega"], "φ": ["id", "phi"], "Δ": ["id", "Delta"], "∆": ["id", "Delta"],
  "×": ["*", "×"], "⨯": ["*", "×"], "∂": ["partial", "∂"], "∇": ["nabla", "∇"], "κ": ["id", "kappa"], "τ": ["id", "tau"], "σ": ["id", "sigma"], "ρ": ["id", "rho"], "⟨": ["(", "("], "⟩": [")", ")"], "〈": ["(", "("], "〉": [")", ")"], "‖": ["|", "|"], "∥": ["|", "|"], "ℓ": ["id", "l"],
  "√": ["fn", "sqrt"], "∛": ["fn", "cbrt"], "∫": ["int", "int"], "∑": ["sum", "sum"], "Σ": ["sum", "sum"], "∪": ["or", "or"], "±": ["pm", "+"], "∓": ["pm", "-"],
  "≤": ["<=", "<="], "≥": [">=", ">="], "≠": ["!=", "!="], "→": ["->", "->"], "⇒": ["=>", "=>"], "⇔": ["=>", "=>"], "∴": ["=>", "=>"],
  "↔": ["<->", "<->"], "∅": ["empty", ""], "∈": ["in", "in"], "∨": ["or", "or"], "∧": ["and", "and"], "∼": ["~", "~"], "≡": ["=", "="],
};
const DVARS = "xyztuvwrsp";

export function normalise(text: string): string {
  let out = "";
  text = text.replace(/\^\s*\{\s*((?:\\prime\s*|'\s*|\\doubleprime\s*)+)\}|\^\s*\\prime(?![a-z])/g, (all) => "'".repeat((all.match(/\\prime|'/g) ?? []).length + 2 * (all.match(/\\doubleprime/g) ?? []).length));
  for (const ch of text) {
    if (Object.hasOwn(CHARS, ch)) { out += CHARS[ch]; continue; }
    const sup = SUPER.indexOf(ch);
    if (sup >= 0) { out += "\u0001" + sup; continue; }
    if (ch === "⁻") { out += "\u0001-"; continue; }
    if (ch === "ⁿ") { out += "\u0001n"; continue; }
    const sub = SUB.indexOf(ch);
    if (sub >= 0) { out += "_" + sub; continue; }
    out += ch;
  }
  // a run of superscript characters is one exponent
  return out.replace(/(?:\u0001[-\dn])+/g, (run) => "^(" + run.replace(/\u0001/g, "") + ")");
}

function splitRun(run: string, p: number, s: boolean, out: Tok[]): void {
  const whole = WHOLE[run.toLowerCase().replace("ç", "c").replace("i̇", "i")];
  if (whole) { out.push({ k: whole[0], v: whole[1], p, s }); return; }
  let i = 0;
  let space = s;
  const push = (k: string, v: string, n: number) => {
    out.push({ k, v, p: p + i, s: space });
    space = false;
    i += n;
  };
  outer: while (i < run.length) {
    for (const w of WORD_KEYS) {
      const piece = run.substr(i, w.length);
      if (piece === w || (i === 0 && run.length === w.length && piece.toLowerCase() === w)) {
        push(WORDS[w][0], WORDS[w][1], w.length);
        continue outer;
      }
    }
    const c = run[i];
    if (!/[A-Za-z]/.test(c)) throw new ParseError("unknown_word", p, run);
    if (c === "d" && i + 1 < run.length && DVARS.includes(run[i + 1])) {
      push("dvar", run[i + 1], 2);
      continue;
    }
    if (c === "e") push("const", "e", 1);
    else if (c === "i") push("const", "i", 1);
    else push("id", c, 1);
  }
}

/** Turns one line of text into tokens. `commaIsList` reads 2,3 as two values instead of a decimal. */
export function tokenize(raw: string, commaIsList: boolean, tuples = false): Tok[] {
  if (raw.length > LIMITS.lineLength) throw new ParseError("too_long", LIMITS.lineLength);
  const src = normalise(raw.replace(/\\operatorname\*?\s*\{\s*\\(?:mathrm|mathit|text)\s*\{([^{}]*)\}\s*\}/g, "\\operatorname{$1}"));
  const out: Tok[] = [];
  const envs: string[] = [];
  let i = 0;
  let space = false;
  let square = 0;
  let curly = 0;
  const push = (k: string, v: string, p: number) => { out.push({ k, v, p, s: space }); space = false; };

  while (i < src.length) {
    if (out.length > LIMITS.tokens) throw new ParseError("too_long", i);
    const c = src[i];
    if (/\s/.test(c) || c === "$") { space = true; i++; continue; }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      // \frac12 is 1/2
      const p1 = out[out.length - 1], p2 = out[out.length - 2];
      if (p1?.k === "frac" || (p2?.k === "frac" && p1.k === "num" && p1.v.length === 1)) { push("num", c, i); i++; continue; }
      let j = i;
      while (/[0-9]/.test(src[j] ?? "")) j++;
      const point = src[j] === "." || (src[j] === "," && !(tuples ? inTuple(src, i, out) : commaIsList) && square === 0 && curly === 0 && envs.length === 0);
      if (point && /[0-9]/.test(src[j + 1] ?? "")) {
        j++;
        while (/[0-9]/.test(src[j] ?? "")) j++;
      }
      const v = src.slice(i, j).replace(",", ".");
      if (v.replace(".", "").length > LIMITS.digits) throw new ParseError("bad_number", i, v.slice(0, 20));
      push("num", v.startsWith(".") ? "0" + v : v, i);
      i = j;
      continue;
    }
    if (c === "\\") {
      const m = /^\\([A-Za-z]+)\*?/.exec(src.slice(i, i + 40));
      if (!m) {
        const n = src[i + 1] ?? "";
        if (n === "\\") { push("row", "\\\\", i); i += 2; continue; }
        if (n === "{") { push("{s", "{", i); i += 2; curly++; continue; }
        if (n === "}") { push("}s", "}", i); i += 2; curly--; continue; }
        if (n === "|") { push("|", "|", i); i += 2; continue; }
        if (",;:! ".includes(n)) { space = true; i += 2; continue; }
        throw new ParseError("unknown_symbol", i, "\\" + n);
      }
      const name = m[1];
      const at = i;
      i += m[0].length;
      if (name === "placeholder") {
        const e = /^\s*(?:\[[^\]]*\])?\{([^{}]*)\}/.exec(src.slice(i, i + 60));
        if (e) i += e[0].length;
        throw new ParseError("missing_operand", at, "");
      }
      if (name === "differentialD") {
        const v = /^\s*(?:\{\s*)?(\\theta|[a-z])(?:\s*\})?/.exec(src.slice(i, i + 20));
        if (v && (v[1] === "\\theta" || DVARS.includes(v[1]))) { push("dvar", v[1].replace("\\", ""), at); i += v[0].length; }
        else push("id", "d", at);
        continue;
      }
      if (name === "mleft" || name === "mright" || name === "left" || name === "right") {
        while (src[i] === " ") i++;
        if (name.endsWith("left") && src[i] === ".") { push("(", "(", at); i++; continue; }
        if (name.endsWith("right") && src[i] === "|" && /^\|\s*[_^]/.test(src.slice(i))) {
          // \left. F \right|_a^b : close the group that \left. opened
          let open = 0;
          for (const t of out) if (t.k === "(") open++; else if (t.k === ")") open--;
          if (open > 0) push(")", ")", at);
          continue;
        }
        if (src[i] === ".") i++;
        continue;
      }
      if (name === "begin" || name === "end") {
        const e = /^\s*\{([a-zA-Z]+)\*?\}(?:\{[clr| ]*\})?/.exec(src.slice(i, i + 40));
        if (!e) throw new ParseError("unexpected", at, "\\" + name);
        const bar = e[0].indexOf("|");
        const cols = bar >= 0 ? e[0].slice(e[0].lastIndexOf("{") + 1, bar).replace(/[^clr]/g, "").length : 0;
        push(name === "begin" ? "begin" : "end", e[1] + (cols ? ":" + cols : ""), at);
        if (name === "begin") envs.push(e[1]); else envs.pop();
        i += e[0].length;
        continue;
      }
      if (name === "text" || name === "mathrm" || name === "operatorname" || name === "textbf" || name === "mathbf" || name === "mathit") {
        const e = /^\s*\{([^{}]*)\}/.exec(src.slice(i, i + 80));
        if (!e) throw new ParseError("unexpected", at, "\\" + name);
        const inner = e[1].trim();
        i += e[0].length;
        if (name === "mathrm" && inner === "d") {
          const v = /^\s*([a-z])/.exec(src.slice(i));
          if (v && DVARS.includes(v[1])) { push("dvar", v[1], at); i += v[0].length; }
          else push("id", "d", at);
          continue;
        }
        for (const w of inner.split(/\s+/)) if (w) { splitRun(w, at, true, out); }
        space = true;
        continue;
      }
      if (Object.hasOwn(COMMANDS, name)) {
        const cmd = COMMANDS[name];
        if (cmd) push(cmd[0], cmd[1], at); else space = true;
        continue;
      }
      const d = out[out.length - 1];
      if (name === "theta" && !space && d?.k === "id" && d.v === "d") { d.k = "dvar"; d.v = "theta"; continue; }
      if (Object.hasOwn(WORDS, name)) { push(WORDS[name][0], WORDS[name][1], at); continue; }
      throw new ParseError("unknown_symbol", at, "\\" + name);
    }
    if (c === "°") { push("deg", "°", i); i++; continue; }
    if (Object.hasOwn(GREEK, c)) {
      const last = out[out.length - 1];
      if (GREEK[c][0] === "id" && !space && last?.k === "id" && last.v === "d") { last.k = "dvar"; last.v = GREEK[c][1]; }
      else push(GREEK[c][0], GREEK[c][1], i);
      i++;
      continue;
    }
    if (/\p{L}/u.test(c)) {
      let j = i;
      while (j < src.length && /\p{L}/u.test(src[j]) && !(Object.hasOwn(GREEK, src[j]))) j++;
      const n = out.length;
      splitRun(src.slice(i, j), i, space, out);
      if (out.length > n) space = false;
      i = j;
      continue;
    }
    if (tuples && src.startsWith("||", i)) { push("|", "|", i); i += 2; continue; }
    const three = src.substr(i, 3);
    if (three === "<->" || three === "<=>") { push(three === "<->" ? "<->" : "=>", three, i); i += 3; continue; }
    const two = src.substr(i, 2);
    if (two === "**") { push("^", "^", i); i += 2; continue; }
    if (three === "+/-") { push("pm", "+", i); i += 3; continue; }
    if (two === "+-" && (out.length === 0 || out[out.length - 1].k === "=")) { push("pm", "+", i); i += 2; continue; }
    if (["->", "=>", "<=", ">=", "!=", "=="].includes(two)) { push(two === "==" ? "=" : two, two, i); i += 2; continue; }
    if (c === "!") { push("!", "!", i); i++; continue; }
    if ("+-*/^_=<>()[]{}|,;:~&'".includes(c)) {
      if (c === "[") square++;
      if (c === "]") square--;
      if (c === "{") curly++;
      if (c === "}") curly--;
      push(c === "&" ? "cell" : c, c, i);
      i++;
      continue;
    }
    throw new ParseError("unknown_symbol", i, c);
  }
  return out;
}

/** Is the comma at this place between coordinates, as in (1,2,3)? A function argument and (1,5; 2) keep decimal commas. */
function inTuple(src: string, i: number, out: Tok[]): boolean {
  let d = 0;
  for (let k = out.length - 1; k >= 0; k--) {
    if (")]}".includes(out[k].k)) d++;
    else if ("([{".includes(out[k].k) && d-- === 0) {
      if (out[k].k !== "(" || out[k - 1]?.k === "fn" || out[k - 1]?.k === "^") return false;
      let e = 0;
      for (let j = i; j < src.length; j++) {
        if ("([{⟨".includes(src[j])) e++;
        if (")]}⟩".includes(src[j]) && e-- === 0) return true;
        if (src[j] === ";" && e === 0 && src[j - 1] !== "\\") return false;
      }
      return true;
    }
  }
  return false;
}
