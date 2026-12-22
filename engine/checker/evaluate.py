"""Real-number evaluation of a tree with mpmath.

This is our own evaluator, separate from SymPy: a step is only called wrong when the two lines,
exactly as the student wrote them, give different numbers here.
"""

from __future__ import annotations

from fractions import Fraction

from mpmath import mp, mpf

from . import tree as T

DPS = 40


class Undefined(Exception):
    """No real value here: division by zero, log of a negative number, ..."""

    def __init__(self, why="", part=None):
        super().__init__(why)
        self.why = why
        self.part = part


class Unknown(Exception):
    """We can't tell. Never a reason to call a step wrong."""


class Mat:
    __slots__ = ("r",)

    def __init__(self, r):
        self.r = r

    @property
    def shape(self):
        return len(self.r), len(self.r[0])


class _Dne:
    def __repr__(self):
        return "DNE"


class _Conv:
    """The claim that a series or an integral has a finite value."""

    def __repr__(self):
        return "CONV"


CONV = _Conv()
INDEX = "#index"
DNE = _Dne()
INF = mp.inf


def eps():
    return mpf(10) ** (-(mp.dps * 3 // 4))


def is_inf(v):
    return isinstance(v, mpf) and mp.isinf(v)


def _finite(v):
    if isinstance(v, Mat) or v is DNE or v is CONV:
        raise Undefined("shape")
    return v


def _too_big(v):
    if v and not mp.isinf(v) and mp.mag(v) > 260:
        raise Unknown("size")


def ev(n, env):
    t = n["t"]
    if t == "num":
        v = n["v"]
        if "." in v:
            f = Fraction(v)
            return mpf(f.numerator) / f.denominator
        return mpf(int(v))
    if t == "sym":
        if n["n"] in env:
            return env[n["n"]]
        raise Unknown("symbol " + n["n"])
    if t == "const":
        if n["n"] == "pi":
            return +mp.pi
        if n["n"] == "e":
            return +mp.e
        if n["n"] == "inf":
            return mp.inf
        raise Unknown("complex")
    if t == "add":
        return add_all([ev(c, env) for c in n["a"]])
    if t == "neg":
        return scale(mpf(-1), ev(n["a"], env))
    if t == "mul":
        out = ev(n["a"][0], env)
        for c in n["a"][1:]:
            out = times(out, ev(c, env))
        return out
    if t == "div":
        a, b = ev(n["a"], env), ev(n["b"], env)
        if isinstance(b, Mat) or b is DNE or a is DNE:
            raise Undefined("shape")
        if is_inf(b):
            if is_inf(a):
                raise Undefined("inf/inf", n)
            return mpf(0)
        if abs(b) < eps():
            raise Undefined("zero", n["b"])
        return scale(1 / b, a)
    if t == "pow":
        return power(n, env)
    if t == "fn":
        return function(n, env)
    if t == "mat":
        return Mat([[_finite(ev(c, env)) for c in r] for r in n["r"]])
    if t == "int":
        if not n["lo"]:
            raise Unknown("indefinite")
        from .calculus import integral_value
        return integral_value(n, env)
    if t == "lim":
        from .calculus import limit_value
        return limit_value(n, env)
    if t == "bar":
        from .calculus import bar_value
        return bar_value(n, env)
    if t == "diff":
        from .calculus import derivative
        return ev(derivative(n["a"], n["x"] or only_variable(n["a"]), n["k"]), env)
    if t == "sum":
        from .series import sum_value
        return sum_value(n, env)
    if t == "conv":
        return CONV
    if t == "dne":
        return DNE
    raise Unknown(t)


def only_variable(n):
    names = T.free(n)
    for x in ("x", "t", "y", "u", "theta", "s", "z"):
        if x in names:
            return x
    if len(names) == 1:
        return next(iter(names))
    if not names:
        return "x"
    raise Unknown("variable")


def add_all(vals):
    out = vals[0]
    for v in vals[1:]:
        if out is DNE or v is DNE or out is CONV or v is CONV:
            raise Undefined("shape")
        if isinstance(out, Mat) or isinstance(v, Mat):
            if not (isinstance(out, Mat) and isinstance(v, Mat)) or out.shape != v.shape:
                raise Undefined("shape")
            out = Mat([[a + b for a, b in zip(p, q)] for p, q in zip(out.r, v.r)])
        else:
            if is_inf(out) and is_inf(v) and out != v:
                raise Undefined("inf-inf")
            out = out + v
    return out


def scale(k, v):
    if isinstance(v, Mat):
        return Mat([[k * c for c in r] for r in v.r])
    if v is DNE:
        raise Undefined("shape")
    if is_inf(v) and k == 0 or is_inf(k) and v == 0:
        raise Undefined("0*inf")
    return k * v


def times(a, b):
    if a is DNE or b is DNE or a is CONV or b is CONV:
        raise Undefined("shape")
    if isinstance(a, Mat) and isinstance(b, Mat):
        if a.shape[1] != b.shape[0]:
            if a.shape == (1, 1) or b.shape == (1, 1):
                raise Unknown("shape")
            raise Undefined("shape")
        cols = list(zip(*b.r))
        return Mat([[mp.fsum(x * y for x, y in zip(row, col)) for col in cols] for row in a.r])
    if isinstance(b, Mat):
        return scale(a, b)
    if isinstance(a, Mat):
        return scale(b, a)
    if (is_inf(a) and b == 0) or (is_inf(b) and a == 0):
        raise Undefined("0*inf")
    return a * b


def power(n, env):
    a = ev(n["a"], env)
    if isinstance(a, Mat):
        k = T.rational(n["b"])
        if k is None or k.denominator != 1 or abs(k) > 12:
            raise Unknown("matrix power")
        k = int(k)
        if a.shape[0] != a.shape[1]:
            raise Undefined("shape")
        base = inverse(a) if k < 0 else a
        out = Mat([[mpf(int(i == j)) for j in range(a.shape[0])] for i in range(a.shape[0])])
        for _ in range(abs(k)):
            out = times(out, base)
        return out
    a = _finite(a)
    q = T.rational(n["b"])
    b = _finite(ev(n["b"], env))
    if is_inf(a) or is_inf(b):
        return _inf_power(a, b, n)
    if q is not None and q.denominator == 1:
        if q == 0:
            if abs(a) < eps():
                raise Undefined("0^0", n["a"])
            return mpf(1)
        if q < 0 and abs(a) < eps():
            raise Undefined("zero", n["a"])
        if a:
            _too_big(mp.log(abs(a)) * b)
        return a ** int(q)
    if abs(a) < eps():
        if b > 0:
            return mpf(0)
        raise Undefined("zero", n["a"])
    if a < 0:
        if INDEX in env and b == mp.nint(b):  # (-1)^n inside a sum, n runs through whole numbers
            return a ** int(b)
        if q is not None and q.denominator % 2 == 1:
            r = mp.exp(mp.log(-a) * mpf(q.numerator) / q.denominator)
            return r if q.numerator % 2 == 0 else -r
        raise Undefined("root", n["a"])
    e = mp.log(a) * b
    _too_big(e)
    return mp.exp(e)


def _inf_power(a, b, n):
    if is_inf(b):
        if is_inf(a) and a > 0:
            return mp.inf if b > 0 else mpf(0)
        if a > 1:
            return mp.inf if b > 0 else mpf(0)
        if 0 < a < 1:
            return mpf(0) if b > 0 else mp.inf
        raise Undefined("1^inf", n)
    if b == 0:
        raise Undefined("inf^0", n)
    if b < 0:
        return mpf(0)
    if a > 0:
        return mp.inf
    if b == int(b):
        return mp.inf if int(b) % 2 == 0 else -mp.inf
    raise Undefined("root", n["a"])


def determinant(m):
    k = len(m.r)
    if k != len(m.r[0]):
        raise Undefined("shape")
    r = [list(row) for row in m.r]
    out = mpf(1)
    for c in range(k):
        p = max(range(c, k), key=lambda i: abs(r[i][c]))
        if abs(r[p][c]) < eps():
            return mpf(0)
        if p != c:
            r[p], r[c] = r[c], r[p]
            out = -out
        out *= r[c][c]
        for i in range(c + 1, k):
            f = r[i][c] / r[c][c]
            if f:
                r[i] = [x - f * y for x, y in zip(r[i], r[c])]
    return out


def inverse(m):
    k = m.shape[0]
    if abs(determinant(m)) < eps():
        raise Undefined("singular")
    r = [list(row) + [mpf(int(i == j)) for j in range(k)] for i, row in enumerate(m.r)]
    for c in range(k):
        p = max(range(c, k), key=lambda i: abs(r[i][c]))
        r[p], r[c] = r[c], r[p]
        f = r[c][c]
        r[c] = [x / f for x in r[c]]
        for i in range(k):
            if i != c and r[i][c]:
                g = r[i][c]
                r[i] = [x - g * y for x, y in zip(r[i], r[c])]
    return Mat([row[k:] for row in r])


def function(n, env):
    name = n["n"]
    a = ev(n["a"][0], env)
    if isinstance(a, Mat):
        if name in ("det", "abs"):
            return determinant(a)
        if name == "transpose":
            return Mat([list(c) for c in zip(*a.r)])
        raise Undefined("shape")
    if name == "transpose":
        raise Unknown("transpose")
    if name == "det":
        raise Unknown("det")
    a = _finite(a)
    tiny = eps()
    if is_inf(a):
        if name == "abs":
            return mp.inf
        if name in ("exp", "sinh", "cosh"):
            return mp.inf if a > 0 or name == "cosh" else (mpf(0) if name == "exp" else -mp.inf)
        if name in ("ln", "sqrt", "log") and a > 0:
            return mp.inf
        if name == "root":
            return a if a > 0 or T.rational(n["a"][1]) % 2 == 1 else _undefined("root", n["a"][0])
        if name == "arctan":
            return mp.pi / 2 if a > 0 else -mp.pi / 2
        if name == "tanh":
            return mpf(1) if a > 0 else mpf(-1)
        raise Undefined("inf", n)
    if name == "fact":
        if a != mp.nint(a) or a < 0 or a > 400:
            raise Unknown("factorial")
        return mp.factorial(a)
    if name == "abs":
        return abs(a)
    if name == "sqrt":
        if a < -tiny:
            raise Undefined("root", n["a"][0])
        return mp.sqrt(max(a, 0))
    if name == "root":
        k = T.rational(n["a"][1])
        if k is None or k.denominator != 1:
            raise Unknown("root")
        k = int(k)
        if abs(a) < tiny:
            return mpf(0)
        if a < 0:
            if k % 2 == 0:
                raise Undefined("root", n["a"][0])
            return -mp.exp(mp.log(-a) / k)
        return mp.exp(mp.log(a) / k)
    if name in ("ln", "log"):
        if a < tiny:
            raise Undefined("log", n["a"][0])
        if name == "ln":
            return mp.log(a)
        base = _finite(ev(n["a"][1], env)) if len(n["a"]) == 2 else mpf(10)
        if base < tiny or abs(base - 1) < tiny:
            raise Undefined("log")
        return mp.log(a) / mp.log(base)
    if name == "exp":
        _too_big(a)
        return mp.exp(a)
    if name in ("sin", "cos", "tan", "cot", "sec", "csc"):
        if mp.mag(a) > mp.dps * 2:
            raise Unknown("size")
        s, c = mp.sin(a), mp.cos(a)
        if name == "sin":
            return s
        if name == "cos":
            return c
        if name in ("tan", "sec"):
            if abs(c) < tiny:
                raise Undefined("pole", n)
            return s / c if name == "tan" else 1 / c
        if abs(s) < tiny:
            raise Undefined("pole", n)
        return c / s if name == "cot" else 1 / s
    if name in ("arcsin", "arccos"):
        if abs(a) > 1 + tiny:
            raise Undefined("arc", n["a"][0])
        a = max(min(a, mpf(1)), mpf(-1))
        return mp.asin(a) if name == "arcsin" else mp.acos(a)
    if name == "arctan":
        return mp.atan(a)
    if name == "arccot":
        return mp.pi / 2 - mp.atan(a)
    if name in ("sinh", "cosh"):
        _too_big(a)
        return mp.sinh(a) if name == "sinh" else mp.cosh(a)
    if name == "tanh":
        _too_big(a)
        return mp.tanh(a)
    raise Unknown(name)


def _undefined(why, part):
    raise Undefined(why, part)


def same(a, b):
    """True, False or None (too close to tell) for two values."""
    if a is CONV or b is CONV:
        other = b if a is CONV else a
        return True if other is CONV else not (other is DNE or is_inf(other))
    if a is DNE or b is DNE:
        return a is b
    if isinstance(a, Mat) or isinstance(b, Mat):
        if not (isinstance(a, Mat) and isinstance(b, Mat)):
            # a 1x1 matrix is read as its number
            a, b = (x.r[0][0] if isinstance(x, Mat) and x.shape == (1, 1) else x for x in (a, b))
            return False if isinstance(a, Mat) or isinstance(b, Mat) else same(a, b)
        if a.shape != b.shape:
            return False
        out = True
        for p, q in zip(a.r, b.r):
            for x, y in zip(p, q):
                s = same(x, y)
                if s is False:
                    return False
                if s is None:
                    out = None
        return out
    if is_inf(a) or is_inf(b):
        return a == b
    d = abs(a - b)
    size = 1 + max(abs(a), abs(b))
    if d <= size * mpf(10) ** -18:
        return True
    if d > size * mpf(10) ** -8 or d > mpf(10) ** -8 * max(abs(a), abs(b)) and max(abs(a), abs(b)) > mpf(10) ** -20:
        return False
    return None
