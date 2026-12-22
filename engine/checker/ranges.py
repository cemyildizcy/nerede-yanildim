"""Inequalities in one unknown. Between two neighbouring critical points nothing changes, so one test value each decides."""

from __future__ import annotations

from fractions import Fraction

from mpmath import mp, mpf

from . import tree as T
from .calculus import _critical, _factors
from .compare import near_fraction, show, to_mpf
from .evaluate import Undefined, Unknown, ev, is_inf
from .solve import relations, roots, truth

FLIP = {"<": ">", ">": "<", "<=": ">=", ">=": "<=", "=": "=", "!=": "!="}


def critical_points(stmt, x):
    """(points, complete): zeros of left - right, and the places where a side stops being defined."""
    out, complete = [], True
    for r in relations(stmt):
        for a, b in zip(r["e"], r["e"][1:]):
            f = T.sub(a, b)
            if x not in T.free(f):
                continue
            c, full = roots(f, x)
            if c == "all":
                continue
            out += [q.value for q in c]
            complete = complete and full
            edges = []
            _critical(f, x, {}, edges)
            for _, part in edges:
                for p in _factors(part):
                    if x in T.free(p):
                        c, full = roots(p, x)
                        if c != "all":
                            out += [q.value for q in c]
                            complete = complete and full
    out.sort()
    return [p for k, p in enumerate(out) if k == 0 or p - out[k - 1] > mpf(10) ** -20 * (1 + abs(p))], complete


def test_values(points):
    """The critical points themselves and one simple number from every gap."""
    if not points:
        return [Fraction(0)]
    out = [_simple(None, points[0])]
    for a, b in zip(points, points[1:]):
        out += [a, _simple(a, b)]
    return [*out, points[-1], _simple(points[-1], None)]


def _simple(a, b):
    if a is None:
        return Fraction(int(mp.floor(b)) - 1)
    if b is None:
        return Fraction(int(mp.ceil(a)) + 1)
    for d in (1, 2, 3, 4, 5, 10, 100, 10 ** 4, 10 ** 8):
        n = int(mp.floor(a * d)) + 1
        if mpf(n) / d > a and mpf(n) / d < b:
            mid = int(mp.nint((a + b) / 2 * d))
            return Fraction(mid if a < mpf(mid) / d < b else n, d)
    return near_fraction((a + b) / 2) or Fraction(int((a + b) / 2 * 10 ** 12), 10 ** 12)


def _holds(stmt, x, p):
    return truth(stmt, {x: to_mpf(p) if isinstance(p, Fraction) else p})


def intervals(stmt, x, points):
    """The solution set as [lo, hi, closed at lo, closed at hi] with None for no end; only for the picture."""
    marks = test_values(points)
    out, open_ = [], None
    for k, p in enumerate(marks):
        on = _holds(stmt, x, p)[0] is True
        gap = k % 2 == 0
        if on and open_ is None:
            open_ = [None if k == 0 else float(p if not gap else marks[k - 1]), None, not gap, False]
        elif not on and open_ is not None:
            end = marks[k - 1] if gap else p
            open_[1], open_[3] = float(end), gap
            out.append(open_)
            open_ = None
    if open_ is not None:
        out.append(open_)
    return out


def _sides(stmt, x, p):
    for r in relations(stmt):
        vals = []
        for e in r["e"][:2]:
            try:
                v = ev(e, {x: to_mpf(p) if isinstance(p, Fraction) else p})
                vals.append(show(v) if not is_inf(v) else None)
            except Undefined as u:
                return {"values": [], "undefined": u.why, "part": u.part}
            except Unknown:
                vals.append(None)
        return {"values": vals}
    return {"values": []}


def judge(orig, prev, new, x, final, others):
    points, complete = [], True
    for q in (orig, prev, new):
        if q["empty"]:
            continue
        p, full = critical_points(q, x)
        points += p
        complete = complete and full
    points = sorted(points)
    points = [p for k, p in enumerate(points) if k == 0 or p - points[k - 1] > mpf(10) ** -20 * (1 + abs(p))]
    lost, added, extended, doubt = [], [], [], False
    for p in test_values(points):
        (a, why), (b, _), (c, _) = _holds(orig, x, p), _holds(prev, x, p), _holds(new, x, p)
        if None in (a, b, c):
            doubt = True
        elif a and b and not c:
            lost.append(p)
        elif c and not a:
            (extended if why[0] == "undefined" and not final else added).append(p)
    nice = lambda p: (not isinstance(p, Fraction), abs(p), getattr(p, "denominator", 99))  # noqa: E731
    if lost or added:
        partial = [q for q in others if not all(_holds(q, x, p)[0] is True for p in test_values(points) if _holds(orig, x, p)[0] is True)]
        if lost and all(any(_holds(q, x, p)[0] is True for q in partial) for p in lost) and not added:
            return {"status": "unsure", "code": "cases"}
        p = min(lost or added, key=nice)
        d = {"status": "wrong", "code": "lost" if lost else "added", "proof": {"type": "lost" if lost else "added", "at": [{"name": x, "value": show(p)}], "before": _sides(orig, x, p), "after": _sides(new, x, p)}}
        flipped = {**new, "or": [[{**r, "o": [FLIP[o] for o in r["o"]]} for r in alt] for alt in new["or"]]}
        if len(relations(new)) == 1 and len(relations(new)[0]["o"]) == 1 and _equal(orig, flipped, x, points):
            d.update(kind="inequality_flip", fix_line=flipped)
        elif _one_sided_square(prev, new, x, points):
            d["kind"] = "inequality_square"
        elif _times_unknown(prev, new, x):
            d["kind"] = "inequality_times"
        if complete:
            d["graph"] = {"kind": "ranges", "x": x, "a": T.sym(x), "good": intervals(orig, x, points), "gotten": intervals(new, x, points), "at": float(p)}
        return d
    if doubt or not complete:
        return {"status": "unsure", "code": "unknown"}
    return {"status": "right", "code": "solutions", "points": len(points) * 2 + 1, "notes": ["domain"] if extended else []}


def _equal(a, b, x, points):
    return all(_holds(a, x, p)[0] is _holds(b, x, p)[0] for p in test_values(points))


def _one_sided_square(prev, new, x, points):
    """x^2 < 4 written as x < 2"""
    p, n = relations(prev), relations(new)
    if len(p) != 1 or len(n) != 1 or len(p[0]["e"]) != 2 or len(n[0]["e"]) != 2 or p[0]["o"] != n[0]["o"]:
        return False
    (a, b), (c, d) = p[0]["e"], n[0]["e"]
    return a["t"] == "pow" and T.rational(a["b"]) == 2 and a["a"] == c and T.rational(b) is not None and T.rational(d) is not None and T.rational(d) ** 2 == T.rational(b)


def _times_unknown(prev, new, x):
    """1/x > 1 multiplied by x as if x were positive"""
    p = relations(prev)
    return len(p) == 1 and any(m["t"] == "div" and x in T.free(m["b"]) for e in p[0]["e"] for m in T.walk(e)) and not any(m["t"] == "div" and x in T.free(m["b"]) for r in relations(new) for e in r["e"] for m in T.walk(e))
