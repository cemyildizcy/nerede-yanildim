"""Sums and basic series. An infinite series only gets a value when SymPy and the partial sums agree."""

from __future__ import annotations

import sympy as sp
from mpmath import mp, mpf

from . import tree as T
from .clock import attempt
from .evaluate import DNE, Mat, Unknown, ev, is_inf
from .symbolic import symbol, to_sympy

LONGEST = 400


def sum_value(n, env):
    lo, hi = ev(n["lo"], env), ev(n["hi"], env)
    if isinstance(lo, Mat) or isinstance(hi, Mat) or is_inf(lo) or lo != mp.nint(lo):
        raise Unknown("sum")
    term = lambda k: ev(n["a"], {**env, n["x"]: mpf(k)})  # noqa: E731
    lo = int(lo)
    if not is_inf(hi):
        if hi != mp.nint(hi) or hi - lo > LONGEST:
            raise Unknown("sum")
        return mp.fsum(term(k) for k in range(lo, int(hi) + 1))
    if T.free(n["a"]) - {n["x"]}:
        raise Unknown("series with letters")
    got = attempt(4, _exact, n, lo)
    if got is None:
        raise Unknown("series")
    kind, value = got
    # the partial sums have to tell the same story
    steps = [10, 30, 90, 270]
    parts, s, k = [], mpf(0), lo
    for m in steps:
        while k < lo + m:
            s += term(k)
            k += 1
        parts.append(+s)
    if kind == "converges":
        gaps = [abs(value - p) for p in parts]
        if gaps[-1] > mpf(10) ** -25 and not (gaps[-1] < gaps[1] and gaps[-1] < mpf("0.6") * (abs(value) + 1)):
            raise Unknown("series")
        return value
    grow = [abs(b - a) for a, b in zip(parts, parts[1:])]
    if grow[-1] < mpf(10) ** -3:
        raise Unknown("series")
    if all(b > a for a, b in zip(parts, parts[1:])):
        return mp.inf
    if all(b < a for a, b in zip(parts, parts[1:])):
        return -mp.inf
    return DNE


def _exact(n, lo):
    x = sp.Symbol("m", integer=True, positive=True)
    body = to_sympy(n["a"]).subs(symbol(n["x"]), x)
    s = sp.Sum(body, (x, lo, sp.oo))
    c = s.is_convergent()
    if c == False:  # noqa: E712  (a SymPy boolean)
        return "diverges", None
    if c != True:  # noqa: E712
        return None
    v = s.doit()
    if v.has(sp.Sum) or v.free_symbols or not v.is_finite:
        v = s.evalf(40)
    f = sp.N(v, 40)
    if not f.is_Float and not f.is_Integer and not f.is_Rational or not f.is_real:
        return None
    return "converges", mpf(sp.Float(f, 40)._mpf_)
