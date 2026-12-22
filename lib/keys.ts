// The maths keyboard on the page. #@ takes what is selected or stands before, #? is an empty box.
import type { Lang } from "./kinds.ts";

export type Key = { show: string; put?: string; run?: string; say?: Record<Lang, string>; tex?: boolean; tone?: "digit" | "act" };
export type Pane = { id: string; name: Record<Lang, string>; rows: Key[][] };

const d = (n: string): Key => ({ show: n, put: n, tone: "digit" });
const m = (show: string, put: string, tr: string, en: string): Key => ({ show, put, tex: true, say: { tr, en } });
const plain = (show: string, put = show): Key => ({ show, put, tex: true, say: { tr: show, en: show } });

const LEFT: Key = { show: "←", run: "moveToPreviousChar", say: { tr: "sola git", en: "move left" }, tone: "act" };
const RIGHT: Key = { show: "→", run: "moveToNextChar", say: { tr: "sağa git", en: "move right" }, tone: "act" };

export const PANES: Pane[] = [
  { id: "temel", name: { tr: "Sayılar", en: "Numbers" }, rows: [
    [plain("x"), plain("y"), d("7"), d("8"), d("9"), m("\\frac{a}{b}", "\\frac{#@}{#?}", "kesir", "fraction"), m("(\\,)", "\\left(#0\\right)", "parantez", "brackets")],
    [m("x^2", "#@^2", "kare", "squared"), m("x^{n}", "#@^{#?}", "kuvvet", "power"), d("4"), d("5"), d("6"), m("\\times", "\\cdot", "çarpı", "times"), m("|x|", "\\left|#0\\right|", "mutlak değer", "absolute value")],
    [m("\\sqrt{x}", "\\sqrt{#0}", "karekök", "square root"), m("e^{x}", "e^{#?}", "e üzeri", "e to the power"), d("1"), d("2"), d("3"), m("-", "-", "eksi", "minus"), m("=", "=", "eşittir", "equals")],
    [m("\\pi", "\\pi", "pi", "pi"), m("\\pm", "\\pm", "artı eksi", "plus minus"), d("0"), { show: ",", put: ".", say: { tr: "ondalık nokta", en: "decimal point" }, tone: "digit" }, m("+", "+", "artı", "plus"), LEFT, RIGHT],
  ] },
  { id: "analiz", name: { tr: "Türev, integral", en: "Calculus" }, rows: [
    [m("\\int", "\\int #?\\,dx", "integral", "integral"), m("\\int_a^b", "\\int_{#?}^{#?}#?\\,dx", "belirli integral", "definite integral"), m("[\\,]_a^b", "\\left[#?\\right]_{#?}^{#?}", "sınırları yaz", "put in the bounds"), m("\\frac{d}{dx}", "\\frac{d}{dx}\\left(#0\\right)", "türev", "derivative"), m("f'(x)", "f'(x)", "f üssü x", "f prime of x"), m("\\lim", "\\lim_{x\\to #?}#?", "limit", "limit"), m("\\infty", "\\infty", "sonsuz", "infinity")],
    [m("\\sin", "\\sin\\left(#0\\right)", "sinüs", "sine"), m("\\cos", "\\cos\\left(#0\\right)", "kosinüs", "cosine"), m("\\tan", "\\tan\\left(#0\\right)", "tanjant", "tangent"), m("\\cot", "\\cot\\left(#0\\right)", "kotanjant", "cotangent"), m("\\ln", "\\ln\\left(#0\\right)", "ln", "ln"), m("\\log_a", "\\log_{#?}\\left(#?\\right)", "logaritma", "logarithm"), m("+C", "+C", "artı C", "plus C")],
    [m("\\footnotesize\\arcsin", "\\arcsin\\left(#0\\right)", "arksinüs", "arcsine"), m("\\footnotesize\\arccos", "\\arccos\\left(#0\\right)", "arkkosinüs", "arccosine"), m("\\footnotesize\\arctan", "\\arctan\\left(#0\\right)", "arktanjant", "arctangent"), plain("u"), plain("v"), plain("t"), plain("y'")],
    [plain("dx", "\\,dx"), plain("du", "\\,du"), plain("dv", "\\,dv"), plain("dt", "\\,dt"), m(",", ",", "virgül", "comma"), LEFT, RIGHT],
  ] },
  { id: "seri", name: { tr: "Seri, eşitsizlik", en: "Series" }, rows: [
    [m("\\sum", "\\sum_{n=#?}^{\\infty}#?", "seri", "series"), plain("n"), m("n!", "#@!", "faktöriyel", "factorial"), m("(-1)^n", "\\left(-1\\right)^{n}", "işaret değiştiren çarpan", "alternating sign"), m("\\infty", "\\infty", "sonsuz", "infinity"), { show: "yakınsak", put: "\\text{yakınsak}", say: { tr: "yakınsak", en: "converges" } }, { show: "ıraksak", put: "\\text{ıraksak}", say: { tr: "ıraksak", en: "diverges" } }],
    [m("<", "<", "küçük", "less than"), m(">", ">", "büyük", "greater than"), m("\\le", "\\le ", "küçük eşit", "at most"), m("\\ge", "\\ge ", "büyük eşit", "at least"), { show: "veya", put: "\\text{ veya }", say: { tr: "veya", en: "or" } }, LEFT, RIGHT],
  ] },
  { id: "matris", name: { tr: "Matris, sistem", en: "Matrices" }, rows: [
    [m("2\\times2", "\\begin{pmatrix}#? & #?\\\\ #? & #?\\end{pmatrix}", "ikiye iki matris", "two by two matrix"), m("3\\times3", "\\begin{pmatrix}#? & #? & #?\\\\ #? & #? & #?\\\\ #? & #? & #?\\end{pmatrix}", "üçe üç matris", "three by three matrix"), m("2\\times3", "\\begin{pmatrix}#? & #? & #?\\\\ #? & #? & #?\\end{pmatrix}", "ikiye üç matris", "two by three matrix"), m("2\\times1", "\\begin{pmatrix}#?\\\\ #?\\end{pmatrix}", "sütun", "column"), m("\\det", "\\det\\left(#0\\right)", "determinant", "determinant"), m("A^T", "#@^T", "devrik", "transpose"), m("A^{-1}", "#@^{-1}", "ters", "inverse")],
    [m("R_1", "R_1", "birinci satır", "row one"), m("R_2", "R_2", "ikinci satır", "row two"), m("R_3", "R_3", "üçüncü satır", "row three"), m("\\to", "\\to ", "ok", "arrow"), m("\\leftrightarrow", "\\leftrightarrow ", "yer değiştir", "swap"), m("\\sim", "\\sim ", "satırca denk", "row equivalent"), m(":", ":", "iki nokta", "colon")],
    [{ show: "veya", put: "\\text{ veya }", say: { tr: "veya", en: "or" } }, m(";", ";", "ve, sistemde", "and, in a system"), { show: "yok", put: "\\text{çözüm yok}", say: { tr: "çözüm yok", en: "no solution" } }, m("\\neq", "\\neq", "eşit değil", "not equal"), m("<", "<", "küçük", "less than"), m(">", ">", "büyük", "greater than"), m("\\lambda", "\\lambda", "lambda", "lambda")],
    [plain("a"), plain("b"), plain("c"), plain("k"), plain("z"), LEFT, RIGHT],
  ] },
];
