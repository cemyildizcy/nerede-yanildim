"""Derivatives on the tree, and numeric values of definite integrals and limits with an error check."""

from __future__ import annotations

from fractions import Fraction

from mpmath import mp, mpf

from . import tree as T
from .evaluate import DNE, Mat, Undefined, Unknown, add_all, ev, is_inf, only_variable, same, scale

num, add, sub, neg, mul, div, pow_, fn = T.num, T.add, T.sub, T.neg, T.mul, T.div, T.pow_, T.fn


def derivative(n, x, k=1, bug=None):
    for _ in range(k):
        n = _d(n, x, bug)
    return n


def _d(n, x, bug=None):
    """d/dx of a tree. `bug` applies one well known mistake everywhere, to recognise it later."""
    t = n["t"]
    if t in ("num", "const"):
        return num(0)
    if t == "sym":
        return num(1 if n["n"] == x else 0)
    if t == "int" and not n["lo"]:
        if n["x"] == x:
            return n["a"]
        raise Unknown("other variable")
    if x not in T.free(n):
        return num(0)
    if t == "add":
        return add(*[_d(c, x, bug) for c in n["a"]])
    if t == "neg":
        return neg(_d(n["a"], x, bug))
    if t == "mul":
        parts = n["a"]
        moving = [i for i, c in enumerate(parts) if x in T.free(c)]
        if bug == "product_rule" and len(moving) > 1:
            return mul(*[_d(c, x, bug) if i in moving else c for i, c in enumerate(parts)])
        return add(*[mul(*[_d(c, x, bug) if i == j else c for j, c in enumerate(parts)]) for i in moving])
    if t == "div":
        a, b = n["a"], n["b"]
        if x not in T.free(b):
            return div(_d(a, x, bug), b)
        da, db = _d(a, x, bug), _d(b, x, bug)
        if bug == "quotient_rule_split":
            return div(da, db)
        top = add(mul(da, b), mul(a, db)) if bug == "quotient_rule_plus" else \
            sub(mul(a, db), mul(da, b)) if bug == "quotient_rule_order" else sub(mul(da, b), mul(a, db))
        if bug == "quotient_rule_denominator":
            return div(top, b)
        return div(top, pow_(b, num(2)))
    if t == "pow":
        a, b = n["a"], n["b"]
        in_a, in_b = x in T.free(a), x in T.free(b)
        if in_a and not in_b:
            low = pow_(a, _minus_one(b))
            if bug == "power_rule_exponent":
                low = n
            if bug == "power_rule_factor":
                return mul(low, _d(a, x, bug))
            inner = num(1) if bug == "chain_rule" else _d(a, x, bug)
            return mul(b, low, inner)
        if in_b and not in_a:
            if bug == "exp_as_power":
                return mul(b, pow_(a, _minus_one(b)), _d(b, x, bug))
            inner = num(1) if bug == "chain_rule" else _d(b, x, bug)
            if a["t"] == "const" and a["n"] == "e":
                return mul(n, inner)
            if bug == "exp_base":
                return mul(n, inner)
            return mul(n, fn("ln", a), inner)
        if bug == "exp_as_power":
            return mul(b, pow_(a, _minus_one(b)))
        return mul(n, add(mul(_d(b, x, bug), fn("ln", a)), div(mul(b, _d(a, x, bug)), a)))
    if t == "fn":
        return _d_fn(n, x, bug)
    if t == "bar":
        return _d(bar_difference(n), x, bug)
    if t == "int":
        a = n["a"]
        out = []
        if x in T.free(n["hi"]):
            out.append(mul(T.substitute(a, {n["x"]: n["hi"]}), _d(n["hi"], x, bug)))
        if x in T.free(n["lo"]):
            out.append(neg(mul(T.substitute(a, {n["x"]: n["lo"]}), _d(n["lo"], x, bug))))
        if n["x"] != x and x in T.free(a):
            out.append({**n, "a": _d(a, x, bug)})
        return add(*out) if out else num(0)
    if t == "diff":
        return _d(derivative(n["a"], n["x"] or only_variable(n["a"]), n["k"]), x, bug)
    if t == "mat":
        return {**n, "r": [[_d(c, x, bug) for c in r] for r in n["r"]]}
    raise Unknown("derivative of " + t)


def _minus_one(b):
    q = T.rational(b)
    return num(q - 1) if q is not None else sub(b, num(1))


def _d_fn(n, x, bug):
    name, u = n["n"], n["a"][0]
    if name in ("det", "transpose"):
        raise Unknown("derivative of matrix")
    du = num(1) if bug == "chain_rule" else _d(u, x, bug)
    two = num(2)
    if name == "sin":
        out = fn("cos", u)
        if bug == "trig_sign":
            out = neg(out)
    elif name == "cos":
        out = fn("sin", u) if bug == "trig_sign" else neg(fn("sin", u))
    elif name == "tan":
        out = pow_(fn("sec", u), two)
    elif name == "cot":
        out = neg(pow_(fn("csc", u), two))
    elif name == "sec":
        out = mul(fn("sec", u), fn("tan", u))
    elif name == "csc":
        out = neg(mul(fn("csc", u), fn("cot", u)))
    elif name in ("arcsin", "arccos"):
        out = div(num(1), fn("sqrt", sub(num(1), pow_(u, two))))
        if name == "arccos":
            out = neg(out)
    elif name in ("arctan", "arccot"):
        out = div(num(1), add(num(1), pow_(u, two)))
        if name == "arccot":
            out = neg(out)
    elif name == "sinh":
        out = fn("cosh", u)
    elif name == "cosh":
        out = fn("sinh", u)
    elif name == "tanh":
        out = div(num(1), pow_(fn("cosh", u), two))
    elif name == "exp":
        out = n
    elif name == "ln":
        out = div(num(1), u)
    elif name == "log":
        base = n["a"][1] if len(n["a"]) == 2 else num(10)
        if x in T.free(base):
            raise Unknown("log base")
        out = div(num(1), u) if bug == "log_base" else div(num(1), mul(u, fn("ln", base)))
    elif name == "sqrt":
        out = div(num(1), fn("sqrt", u)) if bug == "root_half" else div(num(1), mul(two, fn("sqrt", u)))
    elif name == "root":
        k = T.rational(n["a"][1])
        out = div(num(1), mul(num(k), pow_(n, num(k - 1))))
    elif name == "abs":
        out = div(u, n)
    else:
        raise Unknown("derivative of " + name)
    return mul(out, du)


# ---- [F]_a^b --------------------------------------------------------------------


def bar_difference(n):
    x = n.get("x") or T.bar_var(n)
    return sub(T.substitute(n["a"], {x: n["hi"]}), T.substitute(n["a"], {x: n["lo"]}))


def bar_value(n, env):
    x = n.get("x") or T.bar_var(n)
    lo, hi = ev(n["lo"], env), ev(n["hi"], env)

    def end(v, side):
        if not is_inf(v):
            try:
                return ev(n["a"], {**env, x: v})
            except Undefined:
                pass
        return limit_at(lambda p: ev(n["a"], {**env, x: p}), v, side)

    if is_inf(lo) and is_inf(hi) and lo == hi:
        raise Unknown("bounds")
    up = mpf(1) if hi > lo else mpf(-1)
    a, b = end(hi, -up), end(lo, up)
    if a is DNE or b is DNE:
        return DNE
    try:
        return add_all([a, scale(mpf(-1), b)])
    except Undefined:
        raise Unknown("inf-inf") from None


# ---- limits -----------------------------------------------------------------------


def limit_at(f, a, side):
    """One-sided limit of f by three very close points with 200 digits. Unknown unless it clearly settles."""
    old = mp.dps
    try:
        mp.dps = 200
        vals = []
        for k in (8, 16, 32):
            h = mpf(10) ** k
            p = (h if a > 0 else -h) if is_inf(a) else a + side / h
            vals.append(f(p))
    finally:
        mp.dps = old
    if any(isinstance(v, Mat) or v is DNE for v in vals):
        raise Unknown("limit")
    if any(is_inf(v) for v in vals):
        if all(is_inf(v) and v == vals[0] for v in vals):
            return vals[0]
        raise Unknown("limit")
    a1, a2, a3 = vals
    d1, d2 = abs(a2 - a1), abs(a3 - a2)
    if d2 == 0 and d1 == 0:
        return +a3
    size = 1 + abs(a3)
    if d2 < size * mpf(10) ** -7 and (d2 <= d1 * mpf(10) ** -3 or d2 < size * mpf(10) ** -60):
        out = +a3
        if abs(out) < mpf(10) ** -14:
            out = mpf(0) if abs(a3) <= abs(a2) * mpf(10) ** -3 or a3 == 0 else out
        return _snap(out, d2)
    if abs(a3) > 1.4 * abs(a2) > 1.4 * 1.4 * abs(a1) and a3 * a2 > 0 and a2 * a1 > 0 and abs(a3) > 20:
        return mp.inf if a3 > 0 else -mp.inf
    raise Unknown("limit")


def _snap(v, err):
    """Remove the last bit of h from the value, so that 3 + 1e-32 is compared as 3."""
    if err == 0:
        return v
    digits = int(-mp.log10(err / (1 + abs(v)))) if err else mp.dps
    digits = max(8, min(digits * 2 - 2, mp.dps - 2))
    q = Fraction(int(mp.nint(v * 10 ** 12)), 10 ** 12).limit_denominator(5000)
    near = mpf(q.numerator) / q.denominator
    return near if abs(near - v) < mpf(10) ** (-min(digits, 14)) else v


def limit_value(n, env):
    x = n["x"]
    a = ev(n["to"], env)
    f = lambda p: ev(n["a"], {**env, x: p})  # noqa: E731
    if x not in T.free(n["a"]):
        return ev(n["a"], env)
    old = mp.dps
    try:
        mp.dps = 200
        a = ev(n["to"], env)
    finally:
        mp.dps = old
    if is_inf(a):
        return limit_at(f, a, 0)
    if n["dir"]:
        return limit_at(f, a, mpf(n["dir"]))
    sides = []
    for s in (mpf(1), mpf(-1)):
        try:
            sides.append(limit_at(f, a, s))
        except Undefined:
            continue
    if not sides:
        raise Undefined("limit", n)
    if len(sides) == 1:
        return sides[0]
    s = same(*sides)
    if s is None:
        raise Unknown("limit")
    return sides[0] if s else DNE


# ---- definite integrals --------------------------------------------------------------


def _factors(n):
    """(x-1)^2 (x+2) vanishes where x-1 or x+2 does; a square alone never changes sign."""
    if n["t"] == "mul":
        return [p for c in n["a"] for p in _factors(c)]
    if n["t"] in ("neg", "pow"):
        return _factors(n["a"])
    return [n]


def _touching(part, x):
    """Zeros that x^2 - 2x + 1 only touches are zeros of the derivative."""
    try:
        return _d(part, x)
    except Unknown:
        return None


def _critical(n, x, env, out):
    """Sub-expressions whose zeros are poles or corners of the integrand."""
    t = n["t"]
    if x not in T.free(n):
        return
    if t == "div" and x in T.free(n["b"]):
        out.extend(("pole", p) for p in _factors(n["b"]) if x in T.free(p))
    if t == "pow" and x in T.free(n["a"]):
        q = T.rational(n["b"])
        if q is None or q < 0:
            out.append(("pole", n["a"]))
        elif q.denominator != 1:
            out.append(("corner", n["a"]))
    if t == "fn":
        u = n["a"][0]
        if n["n"] in ("tan", "sec"):
            out.append(("pole", fn("cos", u)))
        elif n["n"] in ("cot", "csc"):
            out.append(("pole", fn("sin", u)))
        elif n["n"] in ("ln", "log"):
            out.append(("pole", u))
        elif n["n"] in ("abs", "sqrt", "root"):
            out.append(("corner", u))
    for c in T.children(n):
        _critical(c, x, env, out)


_cache: dict = {}


def clear_cache():
    _cache.clear()


def integral_value(n, env):
    names = T.free(n)
    key = (id(n), tuple(sorted((k, str(v)) for k, v in env.items() if k in names)), mp.dps)
    hit = _cache.get(key)
    if hit is not None and hit[0] is n:
        if isinstance(hit[1], Exception):
            raise hit[1]
        return hit[1]
    try:
        v = _integral(n, env)
    except (Undefined, Unknown) as e:
        _cache[key] = (n, e)
        raise
    if len(_cache) > 4000:
        _cache.clear()
    _cache[key] = (n, v)
    return v


def _integral(n, env):
    lo, hi = ev(n["lo"], env), ev(n["hi"], env)
    x = n["x"]
    if isinstance(lo, Mat) or isinstance(hi, Mat) or lo is DNE or hi is DNE:
        raise Undefined("shape")
    if lo == hi:
        return mpf(0)
    if lo > hi:
        return scale(mpf(-1), _integral({**n, "lo": n["hi"], "hi": n["lo"]}, env))
    if x not in T.free(n["a"]):
        return scale(ev(n["a"], env), hi - lo)
    old = mp.dps
    try:
        mp.dps = 25
        return _quad(n["a"], x, env, lo, hi)
    finally:
        mp.dps = old


def _quad(body, x, env, lo, hi):
    f = lambda p: ev(body, {**env, x: p})  # noqa: E731
    a = mpf(-60) if is_inf(lo) else lo
    b = mpf(60) if is_inf(hi) else hi
    if is_inf(lo) and not is_inf(hi):
        a = min(a, hi - 60)
    if is_inf(hi) and not is_inf(lo):
        b = max(b, lo + 60)
    crit = []
    _critical(body, x, env, crit)
    steps = 160
    cuts: dict = {}
    looked = [(k, p, None) for k, p in crit[:12]]
    looked += [(k, d, p) for k, p in crit[:12] if k == "pole" for d in [_touching(p, x)] if d is not None and x in T.free(d)]
    for kind, part, check in looked:
        g = lambda p: ev(part, {**env, x: p})  # noqa: B023,E731
        prev = None
        for i in range(steps + 1):
            p = a + (b - a) * (mpf(i) / steps)
            try:
                v = g(p)
            except (Undefined, Unknown):
                prev = None
                continue
            if is_inf(v):
                prev = None
                continue
            if abs(v) < mpf(10) ** -18:
                if check is not None:
                    try:
                        if abs(ev(check, {**env, x: p})) > mpf(10) ** -15:
                            prev = None
                            continue
                    except (Undefined, Unknown):
                        pass
                cuts[mp.nstr(p, 12)] = (p, kind)
                prev = None
                continue
            if prev is not None and prev[1] * v < 0:
                l, r = prev[0], p
                vl = prev[1]
                for _ in range(80):
                    m = (l + r) / 2
                    try:
                        vm = g(m)
                    except (Undefined, Unknown):
                        break
                    if vm == 0:
                        l = r = m
                        break
                    if vl * vm < 0:
                        r = m
                    else:
                        l, vl = m, vm
                c = (l + r) / 2
                if check is not None:
                    try:
                        if abs(ev(check, {**env, x: c})) > mpf(10) ** -15:
                            prev = (p, v)
                            continue
                    except (Undefined, Unknown):
                        pass
                cuts[mp.nstr(c, 12)] = (c, kind)
            prev = (p, v)
    points = sorted((p for p, _ in cuts.values() if a < p < b))
    points = [p for i, p in enumerate(points) if i == 0 or p - points[i - 1] > (b - a) * mpf(10) ** -9]
    if len(points) > 12:
        raise Unknown("many cuts")
    ends = [lo, *points, hi]
    total = mpf(0)
    infinite = []
    for l, r in zip(ends, ends[1:]):
        for v, side, other in ((l, 1, r), (r, -1, l)):
            with mp.workdps(60):  # 1/h^3 for h = 1e-9 still has to be told from 1/0
                s = _end_behaviour(f, v, side, other)
            if s is not None:
                infinite.append(s)
    if infinite:
        # a divergent piece makes the whole integral divergent
        if all(s == infinite[0] for s in infinite) and infinite[0] != 0:
            return mp.inf * infinite[0]
        return DNE
    for l, r in zip(ends, ends[1:]):
        if is_inf(l) or is_inf(r):
            mid = mpf(0) if is_inf(l) and is_inf(r) else (r - 1 if is_inf(l) else l + 1)
            v, err = _tail(f, l, mid) if is_inf(l) else (mpf(0), mpf(0))
            w, err2 = _tail(f, r, mid) if is_inf(r) else (mpf(0), mpf(0))
            if not (is_inf(l) and is_inf(r)):
                m, e3 = mp.quad(f, [mid, r] if is_inf(l) else [l, mid], error=True)
            else:
                m, e3 = mpf(0), mpf(0)
            v, err = v + w + m, err + err2 + e3
        else:
            v, err = mp.quad(f, [l, r], error=True)
        if not mp.isfinite(v) or err > mpf(10) ** -14 * (1 + abs(v)):
            raise Unknown("quadrature")
        total += v
    return total


def _tail(f, end, mid):
    """Integral from mid to +-infinity with x = mid + s (e^t - 1), t from 0 to T, in pieces."""
    s = 1 if end > 0 else -1
    g = lambda t: f(mid + s * (mp.exp(t) - 1)) * mp.exp(t)  # noqa: E731
    return mp.quad(g, [0, 1, 2, 3, 5, 8, 13, 21, 40, 80], error=True)


def _end_behaviour(f, v, side, other):
    """None when the integral converges at this end, otherwise the sign of the divergence (0: unclear sign)."""
    try:
        if is_inf(v):
            s = 1 if v > 0 else -1
            pts = [s * mpf(10) ** k for k in (3, 5, 7, 9)]
            vals = [f(p) * abs(p) for p in pts]
        else:
            w = min(abs(other - v), mpf(1)) if not is_inf(other) else mpf(1)
            hs = [w * mpf(10) ** -k for k in (3, 5, 7, 9)]
            vals = [f(v + side * h) * h for h in hs]
    except Undefined:
        # the integrand has no real value on this piece
        raise Undefined("integrand") from None
    mags = [abs(q) for q in vals]
    if mags[-1] == 0 or all(b <= a * mpf("0.75") or b < mpf(10) ** -30 for a, b in zip(mags, mags[1:])):
        return None
    if is_inf(v) and any(p * q < 0 for p, q in zip(vals, vals[1:])):
        raise Unknown("oscillation")
    if all(b >= a * mpf("0.97") for a, b in zip(mags, mags[1:])) and mags[-1] > mpf(10) ** -12:
        return 1 if all(q > 0 for q in vals) else -1 if all(q < 0 for q in vals) else 0
    raise Unknown("slow")
