"""Statements (equations joined by and/or) and the points where they could be true."""

from __future__ import annotations

from dataclasses import dataclass
from fractions import Fraction

import sympy as sp
from mpmath import mp, mpf

from . import tree as T
from .calculus import derivative
from .clock import attempt
from .fast import bisect, compile_float, sign_changes
from .evaluate import DNE, Mat, Undefined, Unknown, ev, is_inf, same
from .symbolic import symbol, to_sympy


def _mp(v):
    return mpf(sp.Float(sp.re(v), 50)._mpf_)


@dataclass
class Cand:
    value: mpf
    exact: object = None  # SymPy expression when known


def relations(stmt):
    return [r for alt in stmt["or"] for r in alt]


def map_statement(stmt, f):
    return {**stmt, "or": [[{**r, "e": [f(e) for e in r["e"]]} for r in alt] for alt in stmt["or"]]}


def statement_names(stmt):
    out = set()
    for r in relations(stmt):
        for e in r["e"]:
            out |= T.free(e)
    return out


def rel_truth(rel, env):
    """(True/False/None, reason). Undefined counts as false: the line says nothing real there."""
    try:
        vals = [ev(e, env) for e in rel["e"]]
    except Undefined as u:
        return False, ("undefined", u.why, u.part)
    except Unknown:
        return None, ("unknown",)
    out = True
    for a, b, op in zip(vals, vals[1:], rel["o"]):
        if op in ("=", "!="):
            s = same(a, b)
            if s is None:
                out = None
            elif s != (op == "="):
                return False, ("values", a, b)
            continue
        if isinstance(a, Mat) or isinstance(b, Mat) or a is DNE or b is DNE:
            return None, ("unknown",)
        s = same(a, b)
        if s is None:
            out = None
        elif s:
            if op in ("<", ">"):
                return False, ("values", a, b)
        elif (a < b) != (op in ("<", "<=")):
            return False, ("values", a, b)
    return out, ("ok",)


def truth(stmt, env):
    if stmt["empty"]:
        return False, ("empty",)
    seen_none = False
    reason = None
    for alt in stmt["or"]:
        res = True
        for r in alt:
            t, why = rel_truth(r, env)
            if t is False:
                res = False
                if reason is None or reason[0] == "undefined":
                    reason = why
                break
            if t is None:
                res = None
        if res is True:
            return True, ("ok",)
        if res is None:
            seen_none = True
    return (None, ("unknown",)) if seen_none else (False, reason or ("empty",))


# ---- candidates for one unknown ------------------------------------------------------


def _algebraize(n, x, table):
    """Replace roots and absolute values that contain x by new unknowns r with r^q = inside^p."""
    t = n["t"]
    if x not in T.free(n):
        return n
    q = p = None
    inner = None
    if t == "fn" and n["n"] in ("sqrt", "abs"):
        inner, q, p = n["a"][0], 2, 2 if n["n"] == "abs" else 1
    elif t == "fn" and n["n"] == "root":
        inner, q, p = n["a"][0], int(T.rational(n["a"][1])), 1
    elif t == "pow":
        r = T.rational(n["b"])
        if r is not None and r.denominator != 1:
            inner, q, p = n["a"], r.denominator, 1
            power = r.numerator
    if inner is None:
        return T.rebuild(n, lambda c: _algebraize(c, x, table))
    key = f"{q},{p}," + repr(inner)
    if key not in table:
        base = _algebraize(inner, x, table)
        table[key] = (f"rr{len(table)}", q, p, base)
    r = T.sym(table[key][0])
    if t == "pow":
        return T.pow_(r, T.num(Fraction(power)))
    return r


def norm_polynomial(f, x):
    """Polynomial whose real roots include every root of f, or None when f isn't algebraic. (poly, had_radicals)"""
    table: dict = {}
    g = _algebraize(f, x, table)
    e = to_sympy(g)
    if isinstance(e, sp.MatrixBase) or e.has(sp.oo, sp.zoo, sp.nan):
        return None
    X = symbol(x)
    rs = [symbol(v[0]) for v in table.values()]
    top = sp.fraction(sp.together(e))[0]
    top = sp.expand(top)
    if not top.is_polynomial(X, *rs):
        return None
    for name, q, p, base in reversed(list(table.values())):
        r = symbol(name)
        a, b = sp.fraction(sp.together(to_sympy(base)))
        if top.has(r):
            top = sp.expand(sp.resultant(top, sp.expand(r ** q * b ** p - a ** p), r))
        if not top.is_polynomial(X, *rs):
            return None
    if top.free_symbols - {X}:
        return None
    return sp.Poly(top, X), bool(table)


def poly_roots(poly):
    out = []
    try:
        factors = [f for f, _ in poly.factor_list()[1]]
    except Exception:
        factors = [poly]
    for f in factors:
        if f.degree() == 0:
            continue
        exact = {}
        if f.degree() <= 2:
            exact = sp.roots(f)
        if exact:
            for r in exact:
                v = sp.N(r, 50)
                if abs(sp.im(v)) < sp.Float("1e-30"):
                    out.append(Cand(_mp(v), sp.nsimplify(r) if r.is_Rational else r))
        else:
            for v in f.nroots(n=50, maxsteps=200):
                if abs(sp.im(v)) < sp.Float("1e-25"):
                    out.append(Cand(_mp(v)))
    return out


NICE = [mpf(k) for k in range(-12, 13)] + [mpf(k) / 2 for k in (-5, -3, -1, 1, 3, 5)]


def _polish(F, start):
    """Newton-like refinement with 50 digits of a root found with floats; None when it isn't one."""
    with mp.workdps(55):
        a = mpf(start)
        b = a + mpf(10) ** -9 * (1 + abs(a))
        try:
            fa = F(a)
            if fa == 0:
                return a
            fb = F(b)
            for _ in range(30):
                if fb == fa:
                    break
                c = b - fb * (b - a) / (fb - fa)
                if abs(c - start) > mpf(10) ** -4 * (1 + abs(a)):
                    return None
                a, fa, b = b, fb, c
                fb = F(b)
                if abs(b - a) < mpf(10) ** -50 * (1 + abs(b)) or fb == 0:
                    break
            return b if abs(fb) < mpf(10) ** -30 else None
        except (Undefined, Unknown):
            return None


def _scan(f, x, lo=-24, hi=24, steps=1200):
    """Roots of a non-algebraic f: floats find the places, 50 digits confirm them."""
    g = compile_float(f, x)

    def F(p):
        v = ev(f, {x: p})
        if not isinstance(v, mpf) or is_inf(v):
            raise Unknown("value")
        return v
    out = []
    for p in NICE + [mp.pi * k / 12 for k in range(-24, 25)] + [mp.e, 1 / mp.e, mp.log(2), mp.log(3)]:
        q = g(float(p))
        if q == q and abs(q) > 1e-7:
            continue
        try:
            if abs(F(p)) < mpf(10) ** -30:
                out.append(Cand(+p))
        except (Undefined, Unknown):
            pass
    grid = sorted([lo + (hi - lo) * i / steps + 0.00317 for i in range(steps + 1)] + [s * 10.0 ** -k for k in (1, 2, 3) for s in (1, -1, 3, -3)])
    for l, r in sign_changes(g, grid):
        v = _polish(F, bisect(g, l, r))
        if v is not None:
            out.append(Cand(v))
    # places where f only touches zero
    try:
        slope = derivative(f, x)
        h = compile_float(slope, x)
        for l, r in sign_changes(h, grid):
            m = bisect(h, l, r)
            if abs(g(m)) < 1e-6:
                v = _polish(lambda p: ev(slope, {x: p}), m)
                try:
                    if v is not None and abs(F(v)) < mpf(10) ** -30:
                        out.append(Cand(v))
                except (Undefined, Unknown):
                    pass
    except Unknown:
        pass
    return out


_memo: dict = {}


class SearchFailed(Unknown):
    """The search for solutions didn't finish. Nothing may be concluded from what it had found."""


def _search(f, x, quick):
    found = attempt(6, _scan, f, x, -24, 24, 400 if quick else 1200)
    if found is None:
        raise SearchFailed("scan")
    return found


def roots(f, x, quick=False):
    """(candidates, complete). f = 0 can only hold at the candidates when complete is True."""
    key = repr((f, x, mp.dps, quick))
    if key in _memo:
        return _memo[key]
    got = attempt(4, norm_polynomial, f, x)
    if got is not None and got[0].is_zero:
        res = ("all", False) if not got[1] else (_search(f, x, quick), False)
    elif got is not None:
        cands = attempt(4, poly_roots, got[0])
        res = (cands, True) if cands is not None else (_search(f, x, quick), False)
    else:
        cands = _search(f, x, quick)
        periodic = any(m["t"] == "fn" and m["n"] in ("sin", "cos", "tan", "cot", "sec", "csc") for m in T.walk(f))
        if not quick and not (periodic and cands):
            cands = cands + attempt(2.5, _solve, f, x, default=[])
        res = (cands, False)
    if len(_memo) > 500:
        _memo.clear()
    _memo[key] = res
    return res


def _solve(f, x):
    out = []
    X = symbol(x)
    for r in sp.solve(to_sympy(f), X):
        if r.free_symbols:
            continue
        v = sp.N(r, 50)
        if v.is_real or abs(sp.im(v)) < sp.Float("1e-30"):
            out.append(Cand(_mp(v), r))
    return out


def candidates(stmt, x, quick=False):
    """Every point where the statement could be true, as far as we can tell: (list, complete, always)"""
    out, complete, always = [], True, False
    for alt in stmt["or"]:
        eqs = [r for r in alt if "=" in r["o"]]
        if not eqs:
            complete = False
        alt_complete = False
        alt_always = bool(eqs)
        for r in eqs:
            for a, b, op in zip(r["e"], r["e"][1:], r["o"]):
                if op != "=":
                    continue
                f = T.sub(a, b)
                if x not in T.free(f):
                    continue
                c, full = roots(f, x, quick)
                if c == "all":
                    continue
                alt_always = False
                out.extend(c)
                alt_complete = alt_complete or full
        if alt_always:
            always = True
        complete = complete and (alt_complete or alt_always)
    seen = []
    for c in out:
        for s in seen:
            if abs(s.value - c.value) < mpf(10) ** -20 * (1 + abs(c.value)):
                if s.exact is None:
                    s.exact = c.exact
                break
        else:
            seen.append(c)
    return seen, complete, always


# ---- several unknowns ----------------------------------------------------------------------


def linear_rows(stmt, names):
    """Coefficient rows [a1..an, b] of a conjunction of linear equations, or None."""
    if len(stmt["or"]) != 1:
        return None
    X = [symbol(v) for v in names]
    rows = []
    for r in stmt["or"][0]:
        for a, b, op in zip(r["e"], r["e"][1:], r["o"]):
            if op != "=":
                return None
            e = sp.expand(to_sympy(T.sub(a, b)))
            if not e.is_polynomial(*X):
                return None
            p = sp.Poly(e, *X)
            if p.total_degree() > 1:
                return None
            rows.append([p.coeff_monomial(v) for v in X] + [-p.coeff_monomial(1)])
    return rows


def system_points(stmt, names):
    """Points on a system: (list of {name: Cand}, complete)."""
    X = [symbol(v) for v in names]
    pts = []
    complete = True
    for alt in stmt["or"]:
        eqs = []
        for r in alt:
            for a, b, op in zip(r["e"], r["e"][1:], r["o"]):
                if op == "=":
                    d = sp.expand(sp.fraction(sp.together(to_sympy(T.sub(a, b))))[0])
                    if d != 0:
                        eqs.append(d)
        if not eqs:
            complete = False
            continue
        for sol in sp.solve(eqs, X, dict=True):
            free = sorted({s for v in sol.values() for s in v.free_symbols} | (set(X) - set(sol)), key=lambda s: s.name)
            picks = [{}] if not free else [
                {s: sp.Rational(*p) for s, p in zip(free, row)}
                for row in (((0, 1),) * 6, ((1, 1),) * 6, ((2, 1), (-1, 1), (3, 1), (1, 2), (5, 1), (4, 1)), ((-3, 1), (5, 2), (-1, 3), (7, 1), (2, 1), (-4, 1)), ((7, 5), (11, 3), (-5, 7), (13, 4), (3, 8), (9, 7)))
            ]
            for p in picks:
                point = {}
                for s in X:
                    e = sol.get(s, s).subs(p) if hasattr(sol.get(s, s), "subs") else sol[s]
                    v = sp.N(e, 50)
                    if v.free_symbols or not (v.is_real or abs(sp.im(v)) < sp.Float("1e-30")):
                        point = None
                        break
                    point[s.name] = Cand(_mp(v), sp.radsimp(e))
                if point:
                    pts.append(point)
    return pts, complete
