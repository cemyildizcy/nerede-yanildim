"""Quick evaluation with ordinary floats, only used to find out where to look. Decisions use evaluate.py."""

from __future__ import annotations

import math

from . import tree as T
from .evaluate import Unknown

NAN = float("nan")


def compile_float(n, x, env=None):
    """A function of one float. Gives nan where the expression has no real value."""
    env = {k: float(v) for k, v in (env or {}).items()}
    f = _build(n, x, env)

    def run(p):
        try:
            v = f(p)
        except (ValueError, ZeroDivisionError, OverflowError):
            return NAN
        return v if isinstance(v, float) and math.isfinite(v) else NAN
    return run


def _build(n, x, env):
    t = n["t"]
    b = lambda c: _build(c, x, env)  # noqa: E731
    if t == "num":
        v = float(n["v"])
        return lambda p: v
    if t == "sym":
        if n["n"] == x:
            return lambda p: p
        if n["n"] not in env:
            raise Unknown(n["n"])
        v = env[n["n"]]
        return lambda p: v
    if t == "const":
        if n["n"] not in ("pi", "e"):
            raise Unknown(n["n"])
        v = math.pi if n["n"] == "pi" else math.e
        return lambda p: v
    if t == "neg":
        a = b(n["a"])
        return lambda p: -a(p)
    if t in ("add", "mul"):
        parts = [b(c) for c in n["a"]]
        if t == "add":
            return lambda p: math.fsum(f(p) for f in parts)

        def product(p):
            out = 1.0
            for f in parts:
                out *= f(p)
            return out
        return product
    if t == "div":
        a, c = b(n["a"]), b(n["b"])
        return lambda p: a(p) / c(p)
    if t == "pow":
        q = T.rational(n["b"])
        a = b(n["a"])
        if q is not None and q.denominator == 1:
            k = int(q)
            return lambda p: float(a(p) ** k)
        if q is not None and q.denominator % 2 == 1:
            even = q.numerator % 2 == 0
            e = float(q)

            def odd(p):
                v = a(p)
                return v ** e if v >= 0 else ((-v) ** e if even else -((-v) ** e))
            return odd
        c = b(n["b"])

        def general(p):
            v = a(p)
            if v < 0:
                raise ValueError
            return v ** c(p)
        return general
    if t == "fn":
        name = n["n"]
        a = b(n["a"][0])
        one = {
            "sin": math.sin, "cos": math.cos, "tan": math.tan, "arcsin": math.asin, "arccos": math.acos, "arctan": math.atan,
            "sinh": math.sinh, "cosh": math.cosh, "tanh": math.tanh, "ln": math.log, "exp": math.exp, "sqrt": math.sqrt, "abs": abs,
        }.get(name)
        if one:
            return lambda p: float(one(a(p)))
        if name == "log":
            if len(n["a"]) == 1:
                return lambda p: math.log10(a(p))
            c = b(n["a"][1])
            return lambda p: math.log(a(p)) / math.log(c(p))
        if name == "root":
            k = int(T.rational(n["a"][1]))

            def root(p):
                v = a(p)
                if v < 0 and k % 2 == 0:
                    raise ValueError
                return v ** (1 / k) if v >= 0 else -((-v) ** (1 / k))
            return root
        if name == "cot":
            return lambda p: 1 / math.tan(a(p))
        if name == "sec":
            return lambda p: 1 / math.cos(a(p))
        if name == "csc":
            return lambda p: 1 / math.sin(a(p))
        if name == "arccot":
            return lambda p: math.pi / 2 - math.atan(a(p))
    raise Unknown(t)


def sign_changes(f, grid):
    """Pairs (l, r) of neighbouring grid points where f changes sign, and exact zeros as (p, p)."""
    out = []
    prev = None
    for p in grid:
        v = f(p)
        if v != v:
            prev = None
            continue
        if v == 0:
            out.append((p, p))
            prev = None
            continue
        if prev is not None and prev[1] * v < 0:
            out.append((prev[0], p))
        prev = (p, v)
    return out


def bisect(f, l, r):
    if l == r:
        return l
    vl = f(l)
    for _ in range(70):
        m = (l + r) / 2
        if m in (l, r):
            break
        vm = f(m)
        if vm != vm or vm == 0:
            return m
        if vl * vm < 0:
            r = m
        else:
            l, vl = m, vm
    return (l + r) / 2
