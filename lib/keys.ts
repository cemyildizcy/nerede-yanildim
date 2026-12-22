// The maths keyboard on the page. #@ takes what is selected or stands before, #? is an empty box.
import type { Lang } from "./kinds.ts";

export type Key = { show: string; put?: string; /** at the start of an empty line */ start?: string; /** a function: its argument starts as the usual letter */ fill?: boolean; run?: string; say?: Record<Lang, string>; tex?: boolean; tone?: "digit" | "act" };
export type Pane = { id: string; name: Record<Lang, string>; rows: Key[][] };

const d = (n: string): Key => ({ show: n, put: n, tone: "digit" });
const m = (show: string, put: string, tr: string, en: string): Key => ({ show, put, tex: true, say: { tr, en } });
const fn = (show: string, name: string, tr: string, en: string): Key => ({ ...m(show, `${name}\\left(#0\\right)`, tr, en), fill: true });
/** most lines begin with what they work out, so the equals sign comes along */
const says = (k: Key, start = `${k.put}=`): Key => ({ ...k, start });
const plain = (show: string, put = show): Key => ({ show, put, tex: true, say: { tr: show, en: show } });

const LEFT: Key = { show: "←", run: "moveToPreviousChar", say: { tr: "sola git", en: "move left" }, tone: "act" };
const RIGHT: Key = { show: "→", run: "jump", say: { tr: "sağa git", en: "move right" }, tone: "act" };

export const PANES: Pane[] = [
  { id: "temel", name: { tr: "Sayılar", en: "123" }, rows: [
    [plain("x"), plain("y"), d("7"), d("8"), d("9"), m("\\frac{a}{b}", "\\frac{#@}{#?}", "kesir", "fraction"), m("(\\,)", "\\left(#0\\right)", "parantez", "brackets")],
    [m("x^2", "#@^2", "kare", "squared"), m("x^{n}", "#@^{#?}", "kuvvet", "power"), d("4"), d("5"), d("6"), m("\\times", "\\cdot", "çarpı", "times"), m("|x|", "\\left|#0\\right|", "mutlak değer", "absolute value")],
    [m("\\sqrt{x}", "\\sqrt{#0}", "karekök", "square root"), m("e^{x}", "e^{#?}", "e üzeri", "e to the power"), d("1"), d("2"), d("3"), m("-", "-", "eksi", "minus"), m("=", "=", "eşittir", "equals")],
    [m("\\pi", "\\pi", "pi", "pi"), m("\\pm", "\\pm", "artı eksi", "plus minus"), d("0"), { show: ",", put: ".", say: { tr: "ondalık nokta", en: "decimal point" }, tone: "digit" }, m("+", "+", "artı", "plus"), LEFT, RIGHT],
  ] },
  { id: "analiz", name: { tr: "Analiz", en: "Calculus" }, rows: [
    [m("\\int", "\\int #?\\,dx", "integral", "integral"), m("\\int_a^b", "\\int_{#?}^{#?}#?\\,dx", "belirli integral", "definite integral"), m("[\\,]_a^b", "\\left[#?\\right]_{#?}^{#?}", "sınırları yaz", "put in the bounds"), m("\\frac{d}{dx}", "\\frac{d}{dx}\\left(#0\\right)", "türev", "derivative"), m("f'(x)", "f'(x)", "f üssü x", "f prime of x"), m("\\lim", "\\lim_{x\\to #?}#?", "limit", "limit"), m("\\infty", "\\infty", "sonsuz", "infinity")],
    [fn("\\sin", "\\sin", "sinüs", "sine"), fn("\\cos", "\\cos", "kosinüs", "cosine"), fn("\\tan", "\\tan", "tanjant", "tangent"), fn("\\cot", "\\cot", "kotanjant", "cotangent"), fn("\\ln", "\\ln", "ln", "ln"), m("\\log_a", "\\log_{#?}\\left(#?\\right)", "logaritma", "logarithm"), m("+C", "+C", "artı C", "plus C")],
    [fn("\\footnotesize\\arcsin", "\\arcsin", "arksinüs", "arcsine"), fn("\\footnotesize\\arccos", "\\arccos", "arkkosinüs", "arccosine"), fn("\\footnotesize\\arctan", "\\arctan", "arktanjant", "arctangent"), plain("u"), plain("v"), plain("t"), plain("y'")],
    [plain("dx", "\\,dx"), plain("du", "\\,du"), plain("dv", "\\,dv"), plain("dt", "\\,dt"), m(",", ",", "virgül", "comma"), LEFT, RIGHT],
  ] },
  { id: "vektor", name: { tr: "Vektör", en: "Vectors" }, rows: [
    [plain("t"), m("\\scriptsize(a,b,c)", "\\left(#?,#?,#?\\right)", "üç bileşenli vektör", "vector with three components"), says(m("|v|", "\\left|#0\\right|", "boy", "length"), "\\left|#?\\right|=#?"), m("\\cdot", "\\cdot", "iç çarpım", "dot product"), m("\\times", "\\times", "vektörel çarpım", "cross product"), m("r(t)", "r(t)", "r t", "r of t"), says(m("r'(t)", "r'(t)", "r’nin türevi", "derivative of r"))],
    [says(plain("T(t)")), says(plain("N(t)")), says(plain("B(t)")), says(m("\\kappa(t)", "\\kappa(t)", "eğrilik", "curvature")), fn("\\sin", "\\sin", "sinüs", "sine"), fn("\\cos", "\\cos", "kosinüs", "cosine"), m("\\sqrt{x}", "\\sqrt{#0}", "karekök", "square root")],
    [plain("x"), plain("y"), plain("z"), m("\\lambda", "\\lambda", "lambda", "lambda"), m("\\nabla f", "\\nabla f", "gradyan", "gradient"), m("f_x", "f_x", "x’e göre kısmi türev", "partial derivative by x"), m("f_y", "f_y", "y’ye göre kısmi türev", "partial derivative by y")],
    [m("-", "-", "eksi", "minus"), m("+", "+", "artı", "plus"), m("=", "=", "eşittir", "equals"), m("\\frac{a}{b}", "\\frac{#@}{#?}", "kesir", "fraction"), m("x^{n}", "#@^{#?}", "kuvvet", "power"), plain("s"), m("\\pi", "\\pi", "pi", "pi")],
    [d("1"), d("2"), plain("f"), { show: "max", put: "\\max", say: { tr: "en büyük değer", en: "largest value" } }, { show: "min", put: "\\min", say: { tr: "en küçük değer", en: "smallest value" } }, LEFT, RIGHT],
  ] },
  { id: "grup", name: { tr: "Grup", en: "Groups" }, rows: [
    [d("1"), d("2"), d("3"), d("4"), d("5"), d("6"), d("7")],
    [d("8"), d("9"), d("0"), m(",", ",", "virgül", "comma"), m("=", "=", "eşittir", "equals"), m("(\\,)", "\\left(#0\\right)", "parantez, döngü", "brackets, cycle"), m("\\{\\,\\}", "\\left\\{#0\\right\\}", "küme", "set")],
    [m("\\mathbb{Z}_n", "\\mathbb{Z}_{#?}", "Z n", "Z n"), m("\\langle a\\rangle", "\\left\\langle #?\\right\\rangle", "üretilen alt grup", "generated subgroup"), says({ show: "ord", put: "\\operatorname{ord}\\left(#?\\right)", say: { tr: "mertebe", en: "order" } }, "\\operatorname{ord}\\left(#?\\right)=#?"), { show: "ebob", put: "\\operatorname{ebob}\\left(#?,#?\\right)", say: { tr: "en büyük ortak bölen", en: "greatest common divisor" } }, { show: "ekok", put: "\\operatorname{ekok}\\left(#?,#?\\right)", say: { tr: "en küçük ortak kat", en: "least common multiple" } }, says(m("\\varphi", "\\varphi\\left(#?\\right)", "Euler fi", "Euler phi"), "\\varphi\\left(#?\\right)=#?"), says(m("|G|", "\\left|#0\\right|", "eleman sayısı", "number of elements"), "\\left|#?\\right|=#?")],
    [m("a^n", "#@^{#?}", "kuvvet", "power"), says(m("\\ker f", "\\ker f", "çekirdek", "kernel")), says(m("\\scriptsize[G\\!:\\!H]", "[#?:#?]", "indeks", "index"), "[#?:#?]=#?"), m("\\cong", "\\cong ", "izomorf", "isomorphic"), m("\\trianglelefteq", "\\trianglelefteq ", "normal alt grup", "normal subgroup"), m("\\equiv", "\\equiv #?\\pmod{#?}", "mod n denk", "congruent modulo n"), m("\\sigma", "\\sigma ", "sigma", "sigma")],
    [plain("e"), plain("a"), plain("H"), { show: "devirli", put: "\\text{ devirli}", say: { tr: "devirli", en: "cyclic" } }, { show: "değil", put: "\\text{ değil}", say: { tr: "değil", en: "not" } }, LEFT, RIGHT],
  ] },
  { id: "seri", name: { tr: "Seri", en: "Series" }, rows: [
    [m("\\sum", "\\sum_{n=#?}^{\\infty}#?", "seri", "series"), plain("n"), m("n!", "#@!", "faktöriyel", "factorial"), m("(-1)^n", "\\left(-1\\right)^{n}", "işaret değiştiren çarpan", "alternating sign"), m("\\infty", "\\infty", "sonsuz", "infinity"), { show: "yakınsak", put: "\\text{yakınsak}", say: { tr: "yakınsak", en: "converges" } }, { show: "ıraksak", put: "\\text{ıraksak}", say: { tr: "ıraksak", en: "diverges" } }],
    [m("<", "<", "küçük", "less than"), m(">", ">", "büyük", "greater than"), m("\\le", "\\le ", "küçük eşit", "at most"), m("\\ge", "\\ge ", "büyük eşit", "at least"), { show: "veya", put: "\\text{ veya }", say: { tr: "veya", en: "or" } }, LEFT, RIGHT],
  ] },
  { id: "matris", name: { tr: "Matris", en: "Matrix" }, rows: [
    [m("2\\times2", "\\begin{pmatrix}#? & #?\\\\ #? & #?\\end{pmatrix}", "ikiye iki matris", "two by two matrix"), m("3\\times3", "\\begin{pmatrix}#? & #? & #?\\\\ #? & #? & #?\\\\ #? & #? & #?\\end{pmatrix}", "üçe üç matris", "three by three matrix"), m("2\\times3", "\\begin{pmatrix}#? & #? & #?\\\\ #? & #? & #?\\end{pmatrix}", "ikiye üç matris", "two by three matrix"), m("2\\times1", "\\begin{pmatrix}#?\\\\ #?\\end{pmatrix}", "sütun", "column"), m("\\det", "\\det\\left(#0\\right)", "determinant", "determinant"), m("A^T", "#@^T", "devrik", "transpose"), m("A^{-1}", "#@^{-1}", "ters", "inverse")],
    [m("R_1", "R_1", "birinci satır", "row one"), m("R_2", "R_2", "ikinci satır", "row two"), m("R_3", "R_3", "üçüncü satır", "row three"), m("\\to", "\\to ", "ok", "arrow"), m("\\leftrightarrow", "\\leftrightarrow ", "yer değiştir", "swap"), m("\\sim", "\\sim ", "satırca denk", "row equivalent"), m(":", ":", "iki nokta", "colon")],
    [{ show: "veya", put: "\\text{ veya }", say: { tr: "veya", en: "or" } }, m(";", ";", "ve, sistemde", "and, in a system"), { show: "yok", put: "\\text{çözüm yok}", say: { tr: "çözüm yok", en: "no solution" } }, m("\\neq", "\\neq", "eşit değil", "not equal"), m("<", "<", "küçük", "less than"), m(">", ">", "büyük", "greater than"), m("\\lambda", "\\lambda", "lambda", "lambda")],
    [plain("a"), plain("b"), plain("c"), plain("k"), plain("z"), LEFT, RIGHT],
  ] },
];

/** The panes for a course come first; on a blank page all of them are there. */
export function panesFor(course?: "space" | "group"): Pane[] {
  const order = course === "space" ? ["vektor", "temel", "analiz"] : course === "group" ? ["grup", "temel"] : ["temel", "analiz", "vektor", "grup", "matris", "seri"];
  return order.map((id) => PANES.find((p) => p.id === id)!);
}
