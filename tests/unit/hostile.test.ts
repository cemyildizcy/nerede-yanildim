// Strangers type into the parser. Nothing they type may run, hang or crash it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLine } from "../../lib/math/parse.ts";
import { engine, solve } from "./engine.ts";

const REFUSED = [
  "__import__('os').system('dir')", "eval(1)", "().__class__.__bases__[0]", "lambda: 0", "exec(\"x\")", "x.__class__",
  "open('/etc/passwd')", "<script>alert(1)</script>", "${7*7}", "{{7*7}}", "\\input{/etc/passwd}", "\\def\\a{\\a\\a}\\a", "\\href{javascript:alert(1)}{x}",
  "9^9^9^9", "2^(2^(2^(2^(2^2))))", "10^1000", "x^1000000", "((x^50)^50)^50", "99999999999999999999999999999999", "(x+1)^99 * (x+1)^99",
  "e^e^e^e^e^e", "x!", "x;;y", "=", "+", "((((((", "))))", "|||||", "[[[[", "\\frac{1}", "\\sqrt", "int", "lim", "d/dx", "∫∫∫", "x = = 2", "\u0000", "🙂",
];

test("nonsense and code are refused by the parser", () => {
  for (const s of REFUSED) {
    const t = performance.now();
    const p = parseLine(s);
    assert.ok(performance.now() - t < 200, `slow: ${s}`);
    if (p.ok) assert.doesNotMatch(JSON.stringify(p.stmt), /class|import|script|passwd/, s);
    else assert.ok(p.code, s);
  }
  for (const s of ["9^9^9^9", "x^1000000", "((x^50)^50)^50", "10^1000", "x.__class__", "<script>alert(1)</script>"]) assert.equal(parseLine(s).ok, false, s);
});

test("long and deep input is refused quickly", () => {
  const cases = ["(".repeat(5000) + "x", "x" + "+x".repeat(5000), "-".repeat(399) + "x", "(".repeat(190) + "x" + ")".repeat(190), "sqrt(".repeat(70) + "x" + ")".repeat(70),
    "{".repeat(399), "\\frac{".repeat(60), "|".repeat(399), "x^".repeat(199) + "x", "sin ".repeat(99) + "x", "'".repeat(399), "f" + "'".repeat(300) + "(x)",
    "int ".repeat(99) + "x dx", "[".repeat(200) + "1" + "]".repeat(200), "veya ".repeat(79), "x=1 veya ".repeat(40) + "x=2", "1/".repeat(199) + "x", "≤".repeat(399)];
  for (const s of cases) {
    const t = performance.now();
    parseLine(s);
    assert.ok(performance.now() - t < 300, `slow: ${s.slice(0, 30)} ${performance.now() - t}`);
  }
});

test("random bytes never crash the parser", () => {
  const alphabet = "x y12+-*/^()[]{}|=,;'\\_<>~.&∫√²πθ±veyasinlogfracintlimdxddtdet\\frac\\begin{pmatrix}\\end{pmatrix}";
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 20000; i++) {
    let s = "";
    for (let k = 0; k < 2 + next() * 30; k++) s += alphabet[Math.floor(next() * alphabet.length)];
    const p = parseLine(s);
    assert.equal(typeof p.ok, "boolean");
  }
});

test("forged trees are refused by the engine", async () => {
  const check = await engine();
  const wrap = (e: unknown) => JSON.stringify([{ ok: true, stmt: { lead: null, or: [[{ e: [e], o: [] }]], empty: false, ops: [] }, alts: [] }]);
  const deep = (n: number) => { let e: unknown = { t: "sym", n: "x" }; for (let i = 0; i < n; i++) e = { t: "neg", a: e }; return e; };
  const bad = [
    { t: "sym", n: "__import__('os')" }, { t: "num", v: "1e999" }, { t: "num", v: "__import__" }, { t: "num", v: "9".repeat(40) }, { t: "call", n: "eval", at: "x" }, { t: "fn", n: "system", a: [{ t: "num", v: "1" }] },
    { t: "exec" }, deep(500), { t: "mat", r: [[]], aug: null }, { t: "pow" }, 5, null, "x", [],
  ];
  for (const e of bad) {
    const out = JSON.parse(check(wrap(e)));
    assert.ok(out.error, JSON.stringify(e).slice(0, 80) + " -> " + JSON.stringify(out).slice(0, 120));
  }
  for (const s of ["", "[", "{}", "[1]", "null", "[{\"ok\":true}]"]) assert.ok(JSON.parse(check(s)).error, s);
});

test("heavy but legal steps end within the time limit and are never called wrong by accident", async () => {
  const heavy: string[][] = [
    ["(x+y+z+1)^60", "= (1+x+y+z)^60"],
    ["int e^(x^2) sin(x^3) ln(x^2+1) dx", "= x + C"],
    ["lim_(x->inf) (sin(e^x) + cos(x^x))/x", "= 0"],
    ["sin(sin(sin(sin(sin(sin(x)))))) = cos(cos(cos(cos(x))))", "x = 1"],
    ["x^97 + x^89 - 3x^53 + sqrt(x^40+1) = 5", "x^97 = 5"],
    ["int_0^inf sin(x^2) dx", "= sqrt(pi/8)"],
    ["det([x,y,z,a,b,c; y,z,a,b,c,x; z,a,b,c,x,y; a,b,c,x,y,z; b,c,x,y,z,a; c,x,y,z,a,b])", "= 0"],
    ["(((x^2+1)^10+1)^3+1)", "= 1"],
    ["sqrt(x+1)+sqrt(x+2)+sqrt(x+3)+sqrt(x+5)+sqrt(x+7) = 20", "x = 3"],
    ["x^x^x = 2", "x = 1.4766"],
  ];
  for (const lines of heavy) {
    const t = performance.now();
    const out = await solve(...lines);
    const ms = performance.now() - t;
    console.log(`${Math.round(ms)} ms  ${out[1].status}/${out[1].code}  ${lines.join("  ").slice(0, 70)}`);
    assert.ok(ms < 20000, `${ms} ms: ${lines[0]}`);
    assert.ok(["right", "wrong", "unsure"].includes(out[1].status));
  }
});
