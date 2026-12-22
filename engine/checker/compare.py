"""Compare two expressions at many points, the way a careful person would: try values, look for a difference."""

from __future__ import annotations

from dataclasses import dataclass, field
from fractions import Fraction

from mpmath import mp, mpf

from . import tree as T
from .evaluate import CONV, DNE, Mat, Undefined, Unknown, ev, is_inf, same
from .solve import rel_truth

NICE = [Fraction(v) for v in (2, 3, -1, 1, 0, -2, Fraction(1, 2), 5, -3, 4, Fraction(-1, 2))]
ROUGH = [Fraction(v) for v in ("0.37", "-0.83", "1.71", "-2.43", "3.19", "7.31", "-6.13", "0.087", "12.71", "-15.37", "0.61", "-0.29", "2.57", "-1.19", "0.93")]
WIDE = [Fraction(v) for v in ("0.013", "-0.041", "23.3", "-31.7", "57.9", "140.3", "-101.9", "0.71", "0.79", "0.17", "1.03", "1.33", "1.49", "0.99", "-0.97", "4.43", "5.77", "9.13", "-4.61", "-8.87")]


@dataclass
class Result:
    kind: str                      # same, differs, shrinks, unknown
    env: dict = field(default_factory=dict)
    a: object = None
    b: object = None
    part: object = None
    why: str = ""
    points: int = 0
    notes: set = field(default_factory=set)


def to_mpf(q):
    return mpf(q.numerator) / q.denominator if isinstance(q, Fraction) else mpf(q)


def environments(names, assumptions=(), only=None, positive=()):
    """Sample points for the free letters, simple ones first. `only` limits a letter to an open interval."""
    names = sorted(names)
    if not names:
        yield {}, True
        return
    base = NICE + ROUGH + WIDE
    if only:
        lo, hi = only[1], only[2]
        base = [Fraction(lo) + (Fraction(hi) - Fraction(lo)) * Fraction(k, 23) for k in (7, 3, 11, 15, 5, 19, 1, 9, 13, 17, 21, 2, 6, 10, 14, 18, 22)]
        base = [b.limit_denominator(1000) for b in base]
    strides = [1, 7, 3, 11, 5, 13, 17]
    offset = [0, 1, 5, 2, 8, 4, 9]
    count = len(base) if len(names) == 1 else 34
    for i in range(count):
        env = {}
        for j, name in enumerate(names):
            pool = base if len(names) == 1 or (only and only[0] == name) else (NICE[:9] if i < 14 else ROUGH + NICE)
            env[name] = pool[(i * strides[j % 7] + offset[j % 7] * (len(names) > 1)) % len(pool)]
            if name in positive:
                env[name] = abs(env[name]) or Fraction(1, 3)
        point = {k: to_mpf(v) for k, v in env.items()}
        if all(rel_truth(r, point)[0] is not False for r in assumptions if _mentions(r) <= set(names)):
            yield env, i < len(NICE)


def _mentions(rel):
    out = set()
    for e in rel["e"]:
        out |= T.free(e)
    return out


def has_decimal(n):
    return any(m["t"] == "num" and "." in m["v"] for m in T.walk(n))


def _value(n, env):
    """('ok', v) or ('undef', why, part) or ('unknown', why)"""
    try:
        return ("ok", ev(n, env))
    except Undefined as u:
        return ("undef", u.why, u.part)
    except Unknown as u:
        return ("unknown", str(u))
    except (OverflowError, ValueError, ZeroDivisionError, MemoryError):
        return ("unknown", "overflow")


def rounded(a, b, tree):
    if not has_decimal(tree) or not isinstance(a, mpf) or not isinstance(b, mpf) or is_inf(a) or is_inf(b):
        return False
    digits = max(len(m["v"].split(".")[1]) for m in T.walk(tree) if m["t"] == "num" and "." in m["v"])
    return abs(a - b) <= max(mpf(10) ** -digits, abs(a) * mpf(10) ** -digits * 2)


def compare(a, b, assumptions=(), only=None, positive=(), enough=14, strict_domain=True):
    names = T.free(a) | T.free(b)
    res = Result("unknown", why="no_points")
    unknown = 0
    numeric = T.has(a, "int", "lim", "sum") or T.has(b, "int", "lim", "sum")
    first_diff = None
    shrink = None
    for env, _nice in environments(names, assumptions, only, positive):
        point = {k: to_mpf(v) for k, v in env.items()}
        va, vb = _value(a, point), _value(b, point)
        if va[0] == "unknown" or vb[0] == "unknown":
            unknown += 1
            res.why = (va if va[0] == "unknown" else vb)[1]
            if unknown > 6 and res.points == 0:
                break
            continue
        if va[0] == "undef":
            if vb[0] == "ok":
                res.notes.add("extends")
            if va[1] == "shape":
                return Result("unknown", why="shape")
            continue
        if vb[0] == "undef":
            if vb[1] == "shape":
                return Result("differs", env, va[1], None, why="shape")
            if vb[1] in ("0*inf", "inf-inf", "inf/inf", "1^inf", "inf^0", "0^0") or not names:
                res.why = "indeterminate"
                unknown += 1
                continue
            if shrink is None and strict_domain and _on_interval(a, b, env, point):
                shrink = Result("shrinks", env, va[1], None, vb[2], vb[1])
            else:
                res.notes.add("isolated")
            continue
        s = _same(va[1], vb[1])
        if s is None and numeric and isinstance(va[1], mpf) and isinstance(vb[1], mpf) and abs(va[1] - vb[1]) < mpf(10) ** -12 * (1 + abs(va[1])):
            s = True  # as close as numeric integration gets
        if s is True:
            res.points += 1
            if res.points >= enough and shrink is None and len(names) <= 1 and not only and _negatives_seen(res.points):
                break
        elif s is None:
            unknown += 1
            res.why = "close"
        else:
            if rounded(va[1], vb[1], b):
                return Result("unknown", env, va[1], vb[1], why="rounded")
            if _confirm(a, b, point):
                first_diff = Result("differs", env, va[1], vb[1], notes=res.notes)
                break
            unknown += 1
            res.why = "unstable"
    if first_diff:
        return _easier(a, b, names, assumptions, only, positive, first_diff)
    if shrink:
        return shrink
    if res.points == 0:
        return res
    if names and res.points < 5 or unknown > res.points:
        res.why = res.why or "few_points"
        return res
    res.kind = "same"
    return res


def _easier(a, b, names, assumptions, only, positive, found):
    """Among the simple points choose the one that is easiest to check by hand."""
    if not names or isinstance(found.a, Mat) or isinstance(found.b, Mat) or T.has(a, "int", "lim") or T.has(b, "int", "lim"):
        return found

    def cost(env, x, y):
        values = sum(len(show(v)) if is_exact(v) else 40 for v in (x, y))
        return values + sum(len(str(q)) + (6 if q.denominator > 2 else 0) for q in env.values())
    best, low = found, cost(found.env, found.a, found.b)
    for i, (env, _nice) in enumerate(environments(names, assumptions, only, positive)):
        if i >= 14:
            break
        point = {k: to_mpf(v) for k, v in env.items()}
        va, vb = _value(a, point), _value(b, point)
        if va[0] != "ok" or vb[0] != "ok" or _same(va[1], vb[1]) is not False:
            continue
        c = cost(env, va[1], vb[1])
        if c < low and _confirm(a, b, point):
            best, low = Result("differs", env, va[1], vb[1], notes=found.notes), c
    return best


def _negatives_seen(k):
    return k >= 14


def _same(a, b):
    if b is DNE and is_inf(a):
        return True  # "the limit does not exist" for an infinite limit
    return same(a, b)


def _confirm(a, b, point):
    """The two values must still differ with more digits; rules out rounding in our own arithmetic."""
    old = mp.dps
    try:
        mp.dps = 60
        va, vb = _value(a, point), _value(b, point)
        return va[0] == vb[0] == "ok" and _same(va[1], vb[1]) is False
    finally:
        mp.dps = old


def _on_interval(a, b, env, point):
    """b is undefined not just at this point but next to it as well, where a is fine."""
    if not env:
        return False
    for s in (1, -1):
        near = {k: v + s * mpf("0.0007131") * (1 + j) for j, (k, v) in enumerate(point.items())}
        va, vb = _value(a, near), _value(b, near)
        if va[0] != "ok" or vb[0] != "undef":
            return False
    return True


# ---- printing values ------------------------------------------------------------------------


def show(v):
    """LaTeX for a value: a fraction when it is one, otherwise six digits."""
    if v is None:
        return "\\text{?}"
    if v is CONV:
        return "\\text{yakınsak}"
    if v is DNE:
        return "\\text{yok}"
    if isinstance(v, Mat):
        return "\\begin{pmatrix}" + " \\\\ ".join(" & ".join(show(c) for c in r) for r in v.r) + "\\end{pmatrix}"
    if isinstance(v, Fraction):
        return str(v.numerator) if v.denominator == 1 else ("-" if v < 0 else "") + f"\\frac{{{abs(v.numerator)}}}{{{v.denominator}}}"
    if is_inf(v):
        return "\\infty" if v > 0 else "-\\infty"
    q = near_fraction(v)
    if q is not None:
        return show(q)
    nice = _closed_form(v)
    if nice:
        return nice
    s = mp.nstr(v, 6)
    if "e" in s:
        m, e = s.split("e")
        return f"{m} \\cdot 10^{{{int(e)}}}"
    return s


def _closed_form(v):
    """sqrt(2), 3 sqrt(5)/2 or 10 pi instead of six digits, when the number is one of them."""
    sign, w = ("-", -v) if v < 0 else ("", v)
    q = near_fraction(w / mp.pi)
    if q is not None and q and q.denominator <= 12 and q.numerator <= 400:
        top = ("" if q.numerator == 1 else str(q.numerator)) + "\\pi"
        return sign + (top if q.denominator == 1 else f"\\frac{{{top}}}{{{q.denominator}}}")
    q = near_fraction(w * w)
    if q is None or not q or q.denominator > 60 or q.numerator > 4000:
        return None
    n, out = q.numerator * q.denominator, 1  # sqrt(a/b) = sqrt(ab)/b
    for k in range(60, 1, -1):
        if n % (k * k) == 0:
            n, out = n // (k * k), out * k
    r = Fraction(out, q.denominator)
    top = ("" if r.numerator == 1 else str(r.numerator)) + f"\\sqrt{{{n}}}"
    return sign + (top if r.denominator == 1 else f"\\frac{{{top}}}{{{r.denominator}}}")


def near_fraction(v):
    if abs(v) > 10 ** 7:
        n = mp.nint(v)
        return Fraction(int(n)) if abs(v - n) < mpf(10) ** -12 and abs(v) < 10 ** 12 else None
    q = Fraction(int(mp.nint(v * 10 ** 15)), 10 ** 15).limit_denominator(500)
    return q if abs(to_mpf(q) - v) < mpf(10) ** -13 else None


def is_exact(v):
    return isinstance(v, (Fraction, Mat)) or v is DNE or v is CONV or is_inf(v) or near_fraction(v) is not None
