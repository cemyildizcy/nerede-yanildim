"""Sums and basic series. An infinite series only gets a value when SymPy and the partial sums agree."""

from __future__ import annotations

import sympy as sp
from mpmath import mp, mpf

from . import tree as T
from .clock import attempt
from .evaluate import DNE, INDEX, Mat, Undefined, Unknown, ev, is_inf
from .symbolic import symbol, to_sympy

LONGEST = 400


def sum_value(n, env):
    lo, hi = ev(n["lo"], env), ev(n["hi"], env)
    if isinstance(lo, Mat) or isinstance(hi, Mat) or is_inf(lo) or lo != mp.nint(lo):
        raise Unknown("sum")
    term = lambda k: ev(n["a"], {**env, INDEX: 1, n["x"]: mpf(k)})  # noqa: E731
    lo = int(lo)
    if not is_inf(hi):
        if hi != mp.nint(hi) or hi - lo > LONGEST:
            raise Unknown("sum")
        return mp.fsum(term(k) for k in range(lo, int(hi) + 1))
    if T.free(n["a"]) - {n["x"]}:
        raise Unknown("series with letters")
    quick = _by_ratio(term, lo)
    if quick is not None:
        return quick
    got = attempt(4, _exact, n, lo)
    if got is None:
        raise Unknown("series")
    kind, value = got
    if kind == "converges" and value is None:
        value = _alternating(term, lo)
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
    grow = max(abs(parts[-1] - parts[-2]), abs(term(k)))
    if grow < mpf(10) ** -3:
        raise Unknown("series")
    if all(b > a for a, b in zip(parts, parts[1:])):
        return mp.inf
    if all(b < a for a, b in zip(parts, parts[1:])):
        return -mp.inf
    return DNE


def _by_ratio(term, lo):
    """Geometric series, factorials and the like: the ratio of neighbours decides, and the terms fall so fast that adding them is exact."""
    ratios = []
    for k in (60, 61, 200, 201):
        try:
            p, q = term(lo + k), term(lo + k + 1)
        except (Unknown, Undefined):
            return None
        if not p or is_inf(p) or is_inf(q):
            return None
        ratios.append(q / p)
    r = max(abs(v) for v in ratios)
    if r < mpf("0.9"):
        s, k = mpf(0), lo
        while k < lo + 1200:
            a = term(k)
            s += a
            k += 1
            if k > lo + 30 and abs(a) < mpf(10) ** -(mp.dps + 3) * (1 + abs(s)):
                return s
        return None
    low = min(abs(v) for v in ratios)
    if low > mpf("1.1"):
        return mp.inf if all(v > 0 for v in ratios) and term(lo + 60) > 0 else -mp.inf if all(v > 0 for v in ratios) else DNE
    return None


def _exact(n, lo):
    x = sp.Symbol("m", integer=True, positive=True)
    body = to_sympy(n["a"]).subs(symbol(n["x"]), x)
    s = sp.Sum(body, (x, lo, sp.oo))
    c = s.is_convergent()
    if c == False:  # noqa: E712  (a SymPy boolean)
        if body.has(sp.sin, sp.cos):
            return None  # SymPy calls sin(n)/n divergent; it converges
        return "diverges", None
    if c != True:  # noqa: E712
        return None
    if _signs(body, x):
        return "converges", None
    v = s.doit()
    if v.has(sp.Sum) or v.free_symbols or not v.is_finite:
        v = s.evalf(40)
    f = sp.N(v, 40)
    if not f.is_Float and not f.is_Integer and not f.is_Rational or not f.is_real:
        return None
    return "converges", mpf(sp.Float(f, 40)._mpf_)



def _signs(body, x):
    return any(p.base.is_negative and p.exp.has(x) for p in body.atoms(sp.Pow))


def _alternating(term, lo):
    """Cohen, Rodriguez Villegas, Zagier: sum of terms with alternating signs and falling size."""
    size = 60
    a = [term(lo + k) for k in range(size)]
    if any(p * q >= 0 for p, q in zip(a, a[1:])) or any(abs(q) > abs(p) for p, q in zip(a[4:], a[5:])):
        raise Unknown("series")
    head = mp.fsum(a[:6])
    b = [abs(t) for t in a[6:]]
    m = len(b)
    d = (3 + mp.sqrt(8)) ** m
    d = (d + 1 / d) / 2
    p, c, s = mpf(-1), -d, mpf(0)
    for k in range(m):
        c = p - c
        s += c * b[k]
        p = (k + m) * (k - m) * p / ((k + mpf(1) / 2) * (k + 1))
    return head + mp.sign(a[6]) * s / d


def partial_sums(n):
    """[how many terms, their sum] for a divergent series, to watch it grow or jump."""
    lo = int(ev(n["lo"], {}))
    s, sums = mpf(0), {}
    for k in range(1, 1001):
        s += ev(n["a"], {INDEX: 1, n["x"]: mpf(lo + k - 1)})
        sums[k] = +s
    grows = abs(sums[1000]) > 1.2 * abs(sums[10])
    return [[m, mp.nstr(sums[m], 5)] for m in ((10, 100, 1000) if grows else (9, 10, 11))]
