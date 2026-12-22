"""Vectors as Python lists of ordinary trees. Everything is worked out component by component,
so the comparison and the calculus of the usual checker do the rest."""

from __future__ import annotations

from . import tree as T
from .calculus import derivative
from .evaluate import Unknown

TWO = T.num(2)


class Shape(Unknown):
    """A vector where a number belongs, or two vectors of different length."""


def clean(n):
    return T.tidy(n)


def add(a, b):
    if isinstance(a, list) != isinstance(b, list) or isinstance(a, list) and len(a) != len(b):
        raise Shape("shape")
    return [T.add(p, q) for p, q in zip(a, b)] if isinstance(a, list) else T.add(a, b)


def scale(k, v):
    return [T.mul(k, c) for c in v] if isinstance(v, list) else T.mul(k, v)


def neg(v):
    return [T.neg(c) for c in v] if isinstance(v, list) else T.neg(v)


def sub(a, b):
    return add(a, neg(b))


def dot(a, b):
    if len(a) != len(b):
        raise Shape("shape")
    return T.add(*[T.mul(p, q) for p, q in zip(a, b)])


def times(a, b):
    if isinstance(a, list) and isinstance(b, list):
        return dot(a, b)
    return scale(b, a) if isinstance(a, list) else scale(a, b)


def pad(v):
    return v + [T.num(0)] if len(v) == 2 else v


def cross(a, b):
    if not isinstance(a, list) and not isinstance(b, list):
        return T.mul(a, b)
    if not isinstance(a, list) or not isinstance(b, list):
        return times(a, b)
    a, b = pad(a), pad(b)
    if len(a) != 3 or len(b) != 3:
        raise Shape("shape")
    return [T.sub(T.mul(a[i], b[j]), T.mul(a[j], b[i])) for i, j in ((1, 2), (2, 0), (0, 1))]


def square(v):
    return T.add(*[T.pow_(c, TWO) for c in v])


def norm(v):
    return T.fn("sqrt", square(v))


def over(v, k):
    return [T.div(c, k) for c in v] if isinstance(v, list) else T.div(v, k)


def diff(v, x, k=1):
    if isinstance(v, list):
        return [clean(derivative(c, x, k)) for c in v]
    return clean(derivative(v, x, k))


def swap(v, table):
    return [T.substitute(c, table) for c in v] if isinstance(v, list) else T.substitute(v, table)


def free(v):
    return set().union(*(T.free(c) for c in v)) if isinstance(v, list) else T.free(v)


def tree(v):
    return {"t": "vec", "a": v} if isinstance(v, list) else v


def frame(comps, x):
    """r', |r'|, T, N, B, curvature, torsion and the two parts of the acceleration of a curve."""
    r1, r2 = diff(comps, x), diff(comps, x, 2)
    out = {"r1": r1, "r2": r2, "speed": norm(r1)}
    c = [clean(q) for q in cross(r1, r2)] if len(comps) in (2, 3) else None
    s2 = square(r1)
    out["T"] = over(r1, out["speed"])
    # the part of r'' at a right angle to r', whatever the dimension
    inward = [T.sub(T.mul(b, s2), T.mul(a, dot(r1, r2))) for a, b in zip(r1, r2)]
    out["N"] = over(inward, norm(inward))
    out["a_T"] = T.div(dot(r1, r2), out["speed"])
    if c is not None:
        out["B"] = over(c, norm(c))
        out["kappa"] = T.div(norm(c), T.pow_(out["speed"], T.num(3)))
        out["a_N"] = T.div(norm(c), out["speed"])
        out["cross"] = c
        if len(comps) == 3:
            out["tau"] = T.div(dot(c, diff(comps, x, 3)), square(c))
    return out
