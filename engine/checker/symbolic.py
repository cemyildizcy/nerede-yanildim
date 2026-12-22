"""Between our trees and SymPy. Trees are built into SymPy objects node by node; no text is ever parsed."""

from __future__ import annotations

from fractions import Fraction

import sympy as sp
from mpmath import mp, mpf

from . import tree as T
from .evaluate import Unknown, only_variable


def symbol(name):
    return sp.Symbol(name, real=True)


_F = {
    "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "cot": sp.cot, "sec": sp.sec, "csc": sp.csc,
    "arcsin": sp.asin, "arccos": sp.acos, "arctan": sp.atan, "arccot": lambda u: sp.pi / 2 - sp.atan(u),
    "sinh": sp.sinh, "cosh": sp.cosh, "tanh": sp.tanh, "ln": sp.log, "exp": sp.exp, "sqrt": sp.sqrt, "abs": sp.Abs, "fact": sp.factorial,
}


def to_sympy(n, evaluate_nodes=False):
    f = lambda c: to_sympy(c, evaluate_nodes)  # noqa: E731
    t = n["t"]
    if t == "num":
        q = Fraction(n["v"])
        return sp.Rational(q.numerator, q.denominator)
    if t == "sym":
        return symbol(n["n"])
    if t == "const":
        if n["n"] == "i":
            raise Unknown("complex")
        return {"pi": sp.pi, "e": sp.E, "inf": sp.oo}[n["n"]]
    if t == "add":
        return _fold([f(c) for c in n["a"]], "add")
    if t == "neg":
        return -f(n["a"])
    if t == "mul":
        return _fold([f(c) for c in n["a"]], "mul")
    if t == "div":
        b = f(n["b"])
        if b == 0:
            raise Unknown("zero")
        return f(n["a"]) * b ** -1 if not isinstance(b, sp.MatrixBase) else _bad()
    if t == "pow":
        a, b = f(n["a"]), f(n["b"])
        q = T.rational(n["b"])
        if q is not None and q.denominator % 2 == 1 and q.denominator > 1 and not isinstance(a, sp.MatrixBase) and not a.is_nonnegative:
            raise Unknown("odd root")
        if b.is_number and not (b.is_infinite or abs(sp.N(b, 5)) < 1000):
            raise Unknown("size")
        if isinstance(a, sp.MatrixBase) and b == -1:
            return a.inv()
        return a ** b
    if t == "fn":
        name = n["n"]
        a = f(n["a"][0])
        if isinstance(a, sp.MatrixBase):
            if name in ("det", "abs"):
                return a.det()
            if name == "transpose":
                return a.T
            raise Unknown("matrix function")
        if name == "log":
            base = f(n["a"][1]) if len(n["a"]) == 2 else sp.Integer(10)
            return sp.log(a) / sp.log(base)
        if name == "root":
            if not a.is_nonnegative:
                raise Unknown("odd root")
            return a ** (1 / f(n["a"][1]))
        if name not in _F:
            raise Unknown(name)
        return _F[name](a)
    if t == "mat":
        return sp.Matrix([[f(c) for c in r] for r in n["r"]])
    if t == "diff":
        return sp.diff(f(n["a"]), symbol(n["x"] or only_variable(n["a"])), n["k"])
    if t == "int":
        x = symbol(n["x"])
        if n["lo"]:
            return sp.integrate(f(n["a"]), (x, f(n["lo"]), f(n["hi"])))
        return sp.integrate(f(n["a"]), x)
    if t == "lim":
        d = {1: "+", -1: "-", 0: "+-"}[n["dir"]]
        to = f(n["to"])
        return sp.limit(f(n["a"]), symbol(n["x"]), to, d if to.is_finite else "+")
    if t in ("sum", "conv"):
        raise Unknown("series")
    if t == "bar":
        x = symbol(n.get("x") or T.bar_var(n))
        g = f(n["a"])
        lo, hi = f(n["lo"]), f(n["hi"])
        a = g.subs(x, hi) if hi.is_finite else sp.limit(g, x, hi)
        b = g.subs(x, lo) if lo.is_finite else sp.limit(g, x, lo)
        return a - b
    raise Unknown(t)


def _bad():
    raise Unknown("shape")


def _fold(vals, op):
    out = vals[0]
    for v in vals[1:]:
        if op == "add":
            if isinstance(out, sp.MatrixBase) != isinstance(v, sp.MatrixBase):
                raise Unknown("shape")
            out = out + v
        else:
            out = out * v
    return out


def exact_integral(body, x, env, lo, hi):
    """Value of a definite integral from SymPy alone, for constant bodies and simple bounds."""
    if T.free(body) - {x}:
        return None
    ends = []
    for v in (lo, hi):
        if mp.isinf(v):
            ends.append(sp.oo if v > 0 else -sp.oo)
        else:
            q = Fraction(int(mp.nint(v * 10 ** 12)), 10 ** 12).limit_denominator(1000)
            if abs(mpf(q.numerator) / q.denominator - v) > mpf(10) ** -18:
                return None
            ends.append(sp.Rational(q.numerator, q.denominator))
    v = sp.integrate(to_sympy(body), (symbol(x), *ends))
    if v.has(sp.Integral, sp.AccumBounds, sp.nan, sp.zoo, sp.Piecewise) or v.free_symbols or v.is_infinite:
        return None
    n = sp.N(v, 40)
    return mpf(n._mpf_) if n.is_Float else mpf(int(n)) if n.is_Integer else None


_BACK = {
    sp.sin: "sin", sp.cos: "cos", sp.tan: "tan", sp.cot: "cot", sp.sec: "sec", sp.csc: "csc",
    sp.asin: "arcsin", sp.acos: "arccos", sp.atan: "arctan", sp.sinh: "sinh", sp.cosh: "cosh", sp.tanh: "tanh",
    sp.log: "ln", sp.Abs: "abs",
}


def from_sympy(e):
    """SymPy result to a tree, so that it is printed in the same way as the student's lines."""
    if isinstance(e, sp.MatrixBase):
        return {"t": "mat", "r": [[from_sympy(e[i, j]) for j in range(e.cols)] for i in range(e.rows)], "aug": None}
    if e is sp.pi:
        return {"t": "const", "n": "pi"}
    if e is sp.E:
        return {"t": "const", "n": "e"}
    if e is sp.oo:
        return {"t": "const", "n": "inf"}
    if e is sp.S.NegativeInfinity:
        return T.neg({"t": "const", "n": "inf"})
    if e.is_Rational:
        return T.num(Fraction(int(e.p), int(e.q)))
    if e.is_Symbol:
        return T.sym(e.name)
    if e.is_Add:
        terms = sorted(e.as_ordered_terms(), key=lambda q: 0)
        return {"t": "add", "a": [from_sympy(c) for c in terms]}
    if e.is_Mul:
        c, rest = e.as_coeff_Mul()
        if c.is_negative:
            return T.neg(from_sympy(-e))
        top, bottom = e.as_numer_denom()
        if bottom != 1:
            return {"t": "div", "a": from_sympy(top), "b": from_sympy(bottom)}
        return T.mul(*[from_sympy(c) for c in e.as_ordered_factors()])
    if isinstance(e, sp.exp):
        return {"t": "pow", "a": {"t": "const", "n": "e"}, "b": from_sympy(e.args[0])}
    if e.is_Pow:
        a, b = e.args
        if b == sp.Rational(1, 2):
            return T.fn("sqrt", from_sympy(a))
        if b.is_number and b.is_negative:
            return {"t": "div", "a": T.num(1), "b": from_sympy(a ** -b)}
        return {"t": "pow", "a": from_sympy(a), "b": from_sympy(b)}
    if e.func in _BACK and len(e.args) == 1:
        return T.fn(_BACK[e.func], from_sympy(e.args[0]))
    raise Unknown("print")
