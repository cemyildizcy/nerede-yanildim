"""Names the mistake, but only when a known slip reproduces the student's line exactly.

Each rule below rewrites the trusted line with one classic mistake. If the result equals what the
student wrote (at many points), and the correct value doesn't, the mistake has been identified.
"""

from __future__ import annotations

from fractions import Fraction

import sympy as sp
from mpmath import mp, mpf

from . import tree as T
from .calculus import derivative
from .clock import attempt
from .compare import compare, environments, near_fraction, show, to_mpf
from .evaluate import DNE, Mat, Undefined, Unknown, ev, is_inf, same
from .rows import matrix_rows
from .solve import candidates, relations, truth
from .symbolic import from_sympy, symbol, to_sympy

num, add, sub, neg, mul, div, pow_, fn = T.num, T.add, T.sub, T.neg, T.mul, T.div, T.pow_, T.fn


def explain(d, stmts, i, checker):
    out = _explain(d, stmts, i, checker)
    if out.get("fix"):
        out["fix"] = T.tidy(out["fix"])
    if out.get("fix_line"):
        line = out["fix_line"]
        out["fix_line"] = {**line, "or": [[{**r, "e": [T.tidy(e) for e in r["e"]]} for r in alt] for alt in line["or"]]}
    return out


def _explain(d, stmts, i, checker):
    code = d["code"]
    out = {}
    raw = _segment(d, stmts[i])
    if code in ("row", "row_free", "row_rank", "discriminant"):
        return out
    if code == "constant":
        out["kind"] = "constant"
        out["fix"] = add(raw, T.sym("C"))
        return out
    if code == "absolute_value":
        out["kind"] = "absolute_value"
        return out
    if d.get("eq"):
        return _equation(d["eq"], stmts[i], checker)
    if code == "antiderivative":
        return _part_v(d)
    if d["proof"].get("type") == "differential":
        return _part_du(d, raw)
    if code == "derivative":
        return _integral(d, raw, checker)
    if code == "derivative_domain":
        return {"kind": "domain"}
    if d.get("pair"):
        return _value(d, raw, checker)
    return out


def _new_bounds(a, raw, checker):
    """The student's own line with the bounds that belong to the new letter."""
    if raw is None:
        return None
    for m in T.walk(raw):
        if m["t"] == "int" and m["lo"] and m["x"] in checker.defs:
            g = checker.expand(checker.defs[m["x"]][1])
            x = next(iter(T.free(g)), None)
            if x is None:
                return None
            ends = [attempt(1, lambda e=e: from_sympy(sp.simplify(to_sympy(T.substitute(g, {x: e}))))) for e in (m["lo"], m["hi"])]
            if None in ends:
                return None
            good = {**m, "lo": ends[0], "hi": ends[1]}

            def swap(n):
                return good if n is m else T.rebuild(n, swap)
            fix = swap(raw)
            if _is(checker.expand(fix), a):
                return {"fix": fix, "bounds": {"u": m["x"], "x": x, "body": checker.defs[m["x"]][1], "lo": [m["lo"], ends[0]], "hi": [m["hi"], ends[1]]}}
    return None


def _part_v(d):
    """v for dv = sin x dx"""
    slope, body, x = d["answer"]
    out = {}
    e = attempt(3, lambda: sp.integrate(to_sympy(slope), symbol(x)))
    if e is not None and not e.has(sp.Integral, sp.Piecewise):
        t = _with_abs(from_sympy(e))
        if _is(derivative(t, x), slope):
            out["fix"] = t
            if _is(neg(t), body):
                out["kind"] = "sign"
                return out
    if _is(derivative(slope, x), body):
        out["kind"] = "derived"
    return out


def _part_du(d, raw):
    p = d["proof"]
    good = mul(p["slope"], {"t": "dvar", "n": p["x"]})
    k = _ratio(d["pair"][1], d["pair"][0], p["x"])
    return {"fix": good, **({"kind": "sign" if k == -1 else "inner_factor_du"} if k else {})}


def _segment(d, stmt):
    try:
        rel = stmt["or"][0][0]
        e = rel["e"]
        k = d.get("segment", len(e) - 1)
        # segments are counted from the first comparison on the line
        return e[min(len(e) - 1, k + (1 if len(e) > 1 else 0))] if len(e) > 1 else e[0]
    except (IndexError, KeyError):
        return None


def _is(a, b, enough=6):
    if a is None or b is None:
        return False
    try:
        r = compare(a, b, enough=enough, strict_domain=False)
    except (Unknown, Undefined):
        return False
    return r.kind == "same"


# ---- one classic mistake applied somewhere in a tree ---------------------------------------


def _sites(n, rule):
    """All trees that come from applying `rule` at exactly one place."""
    for m in rule(n):
        yield m
    t = n["t"]
    if t in ("add", "mul", "fn"):
        for i, c in enumerate(n["a"]):
            for m in _sites(c, rule):
                yield {**n, "a": [*n["a"][:i], m, *n["a"][i + 1:]]}
        return
    keys = {"neg": "a", "div": "ab", "pow": "ab", "bar": "a", "lim": "a", "int": "a", "diff": "a"}.get(t, "")
    for k in keys:
        for m in _sites(n[k], rule):
            yield {**n, k: m}
    if t == "mat":
        for p, r in enumerate(n["r"]):
            for q, c in enumerate(r):
                for m in _sites(c, rule):
                    yield {**n, "r": [[m if (p, q) == (x, y) else z for y, z in enumerate(s)] for x, s in enumerate(n["r"])]}


def _terms(n):
    return n["a"] if n["t"] == "add" else [n]


def _square_of_sum(n):
    if n["t"] == "pow" and n["a"]["t"] == "add":
        q = T.rational(n["b"])
        if q is not None and q != 1:
            yield add(*[_signed_power(c, n["b"]) for c in n["a"]["a"]])
            yield add(*[pow_(c, n["b"]) for c in n["a"]["a"]])
            if q == 2 and len(n["a"]["a"]) == 2:
                p, r = n["a"]["a"]
                yield add(pow_(p, num(2)), mul(p, r), pow_(r, num(2)))  # the 2 in 2ab forgotten


def _signed_power(c, b):
    return neg(pow_(c["a"], b)) if c["t"] == "neg" else pow_(c, b)


def _root_of_sum(n):
    if n["t"] == "fn" and n["n"] in ("sqrt", "root", "abs") and n["a"][0]["t"] == "add":
        yield add(*[neg(fn(n["n"], c["a"], *n["a"][1:])) if c["t"] == "neg" else fn(n["n"], c, *n["a"][1:]) for c in n["a"][0]["a"]])


def _plain_root(u):
    """sqrt(9) is 3 and sqrt(x^2) is written x by people who split a root"""
    if u["t"] == "pow" and T.rational(u["b"]) == 2:
        return u["a"]
    return fn("sqrt", u)


def _root_split(n):
    if n["t"] == "fn" and n["n"] == "sqrt" and n["a"][0]["t"] == "add":
        yield add(*[neg(_plain_root(c["a"])) if c["t"] == "neg" else _plain_root(c) for c in n["a"][0]["a"]])
    if n["t"] == "add" and len(n["a"]) == 2:
        a, b = n["a"]
        s = b["t"] == "neg"
        b = b["a"] if s else b
        if a["t"] == b["t"] == "fn" and a["n"] == b["n"] == "sqrt":
            yield fn("sqrt", sub(a["a"][0], b["a"][0]) if s else add(a["a"][0], b["a"][0]))


def _distribution(n):
    if n["t"] == "mul":
        for i, c in enumerate(n["a"]):
            if c["t"] == "add":
                rest = mul(*[x for j, x in enumerate(n["a"]) if j != i])
                yield add(mul(rest, c["a"][0]), *c["a"][1:])
                if rest["t"] == "neg":
                    yield add(*[mul(rest["a"], x) if k else mul(rest, x) for k, x in enumerate(c["a"])])


def _minus_bracket(n):
    if n["t"] == "neg":
        body, k = n["a"], None
        if body["t"] == "mul":
            for i, c in enumerate(body["a"]):
                if c["t"] == "add":
                    k = mul(*[x for j, x in enumerate(body["a"]) if j != i])
                    body = c
                    break
        if body["t"] == "add":
            k = k or num(1)
            yield add(neg(mul(k, body["a"][0])), *[mul(k, c) for c in body["a"][1:]])
        if n["a"]["t"] == "div" and n["a"]["a"]["t"] == "add":
            top = n["a"]["a"]["a"]
            yield div(add(neg(top[0]), *top[1:]), n["a"]["b"])


def _cancel_terms(n):
    if n["t"] != "div":
        return
    top, bottom = _terms(n["a"]), _terms(n["b"])
    if len(top) > 1:
        for i, c in enumerate(top):
            rest = [x for j, x in enumerate(top) if j != i]
            yield add(*[div(x, n["b"]) if j == i else x for j, x in enumerate(top)])
            if len(bottom) > 1:
                for k, b in enumerate(bottom):
                    if c == b:
                        other = [x for j, x in enumerate(bottom) if j != k]
                        yield div(add(*rest), add(*other))
                        yield div(add(num(1), *rest), add(num(1), *other))
        if len(bottom) == len(top) == 2:
            yield add(div(top[0], bottom[0]), div(top[1], bottom[1]))
            yield sub(div(top[0], bottom[0]), div(top[1], bottom[1]))


def _reciprocal_of_sum(n):
    if n["t"] == "div" and n["b"]["t"] == "add":
        yield add(*[neg(div(n["a"], c["a"])) if c["t"] == "neg" else div(n["a"], c) for c in n["b"]["a"]])
    if n["t"] == "add" and all((c["a"] if c["t"] == "neg" else c)["t"] == "div" for c in n["a"]):
        parts = [(c["a"], -1) if c["t"] == "neg" else (c, 1) for c in n["a"]]
        yield div(add(*[p["a"] if s > 0 else neg(p["a"]) for p, s in parts]), add(*[p["b"] if s > 0 else neg(p["b"]) for p, s in parts]))
        yield div(add(*[p["a"] if s > 0 else neg(p["a"]) for p, s in parts]), add(*[p["b"] for p, _ in parts]))


def _log_rule(n):
    if n["t"] == "fn" and n["n"] in ("ln", "log"):
        u, more = n["a"][0], n["a"][1:]
        lg = lambda v: fn(n["n"], v, *more)  # noqa: E731
        if u["t"] == "add":
            yield add(*[neg(lg(c["a"])) if c["t"] == "neg" else lg(c) for c in u["a"]])
            yield mul(*[lg(c["a"] if c["t"] == "neg" else c) for c in u["a"]])
        if u["t"] == "mul":
            yield mul(*[lg(c) for c in u["a"]])
        if u["t"] == "div":
            yield div(lg(u["a"]), lg(u["b"]))
        if u["t"] == "pow":
            yield pow_(lg(u["a"]), u["b"])
        if u["t"] == "fn" and u["n"] == "sqrt":
            yield fn("sqrt", lg(u["a"][0]))
    if n["t"] == "add" and len(n["a"]) == 2:
        a, b = n["a"]
        s = b["t"] == "neg"
        b = b["a"] if s else b
        if a["t"] == b["t"] == "fn" and a["n"] == b["n"] and a["n"] in ("ln", "log"):
            yield div(a, b) if s else fn(a["n"], add(a["a"][0], b["a"][0]), *a["a"][1:])
            if s:
                yield fn(a["n"], sub(a["a"][0], b["a"][0]), *a["a"][1:])


def _linear_function(n):
    if n["t"] == "fn" and n["n"] in ("sin", "cos", "tan", "arctan", "sinh", "cosh"):
        u = n["a"][0]
        if u["t"] == "add":
            yield add(*[neg(fn(n["n"], c["a"])) if c["t"] == "neg" else fn(n["n"], c) for c in u["a"]])
        if u["t"] == "mul" and T.rational(u["a"][0]) is not None:
            yield mul(u["a"][0], fn(n["n"], mul(*u["a"][1:])))


def _exponent_rule(n):
    if n["t"] == "pow":
        if n["a"]["t"] == "pow":
            yield pow_(n["a"]["a"], add(n["a"]["b"], n["b"]))
        if n["b"]["t"] == "add":
            yield add(*[neg(pow_(n["a"], c["a"])) if c["t"] == "neg" else pow_(n["a"], c) for c in n["b"]["a"]])
        q = T.rational(n["b"])
        if q is not None and q < 0:
            yield neg(pow_(n["a"], num(-q)))
        if n["a"]["t"] == "mul":
            for i, c in enumerate(n["a"]["a"]):
                yield mul(*[pow_(x, n["b"]) if j != i else x for j, x in enumerate(n["a"]["a"])])
    if n["t"] == "mul":
        p = [c if c["t"] == "pow" else pow_(c, num(1)) if c["t"] == "sym" else None for c in n["a"]]
        p = [c if c is None or c["t"] == "pow" else {"t": "pow", "a": c, "b": num(1)} for c in p]
        for i in range(len(p)):
            for j in range(i + 1, len(p)):
                if p[i] and p[j]:
                    rest = [c for k, c in enumerate(n["a"]) if k not in (i, j)]
                    if p[i]["a"] == p[j]["a"]:
                        yield mul(*rest, pow_(p[i]["a"], mul(p[i]["b"], p[j]["b"])))
                    else:
                        yield mul(*rest, pow_(mul(p[i]["a"], p[j]["a"]), add(p[i]["b"], p[j]["b"])))
    if n["t"] == "div" and n["a"]["t"] == n["b"]["t"] == "pow" and n["a"]["a"] == n["b"]["a"]:
        yield pow_(n["a"]["a"], div(n["a"]["b"], n["b"]["b"]))


def _root_of_square(n):
    if n["t"] == "fn" and n["n"] == "abs":
        yield n["a"][0]
    if n["t"] == "fn" and n["n"] == "sqrt":
        u = n["a"][0]
        if u["t"] == "pow" and T.rational(u["b"]) == 2:
            yield u["a"]
        s = attempt(1, lambda: sp.sqrt(sp.factor(to_sympy(u))))
        if s is not None and s.has(sp.Abs):
            yield from_sympy(s.replace(sp.Abs, lambda q: q))


RULES = [
    ("square_of_sum", _square_of_sum), ("minus_bracket", _minus_bracket), ("distribution", _distribution),
    ("cancel_terms", _cancel_terms), ("root_of_square", _root_of_square), ("root_of_sum", _root_of_sum), ("root_of_sum", _root_split),
    ("reciprocal_of_sum", _reciprocal_of_sum), ("log_rule", _log_rule), ("linear_function", _linear_function),
    ("exponent_rule", _exponent_rule),
]


def _classic(a, b, right):
    """Name of the first rule whose result equals b while the correct value doesn't."""
    for name, rule in RULES:
        for k, m in enumerate(_sites(a, rule)):
            if k > 14:
                break
            if _is(m, b) and not _is(m, right):
                return name
    return None


# ---- small repairs of the student's own line --------------------------------------------------


def _edits(n):
    """(kind, tree) for flipped signs of terms."""
    if n["t"] == "add":
        for i, c in enumerate(n["a"]):
            yield {**n, "a": [neg(c) if i == j else x for j, x in enumerate(n["a"])]}
    if n["t"] == "neg":
        yield n["a"]


def repair(b, good):
    """The smallest change that makes the line right: one sign, or one number. (kind, tree) or None"""
    tries = [("sign", neg(b))]
    tries += [("sign", m) for m in list(_sites(b, _edits))[:16]]
    for kind, m in tries:
        if _is(m, good):
            return kind, m
    got = _one_number(b, good)
    if got is not None:
        return "number", got
    return None


def _one_number(b, good):
    places = [m for m in T.walk(b) if m["t"] == "num"]
    envs = [{k: to_mpf(v) for k, v in e.items()} for e, _ in _take(environments(T.free(b) | T.free(good)), 8)]
    envs = envs or [{}]
    for place in places[:14]:
        def with_value(v, place=place):
            def go(n):
                if n is place:
                    return {"t": "sym", "n": "hole"}
                return T.rebuild(n, go)
            return go(b)
        holed = with_value(None)
        for env in envs[:3]:
            try:
                want = ev(good, env)
                f = lambda c: ev(holed, {**env, "hole": c}) - want  # noqa: B023,E731
                if isinstance(want, Mat) or is_inf(want) or want is DNE:
                    break
                c0 = to_mpf(Fraction(place["v"]))
                c = _secant(f, c0)
            except (Undefined, Unknown, TypeError, ZeroDivisionError):
                continue
            if c is None:
                break
            q = near_fraction(c)
            if q is None or q == Fraction(place["v"]) or q.denominator > 60 or abs(q) > 10 ** 6:
                break
            fixed = T.substitute(holed, {"hole": num(q)})
            if _is(fixed, good):
                return fixed
            break
    return None


def _secant(f, c0):
    a, b = c0, c0 + mpf("0.37")
    fa, fb = f(a), f(b)
    for _ in range(40):
        if fb == fa:
            return None
        c = b - fb * (b - a) / (fb - fa)
        if abs(c - b) < mpf(10) ** -30 * (1 + abs(c)):
            return c
        a, fa, b = b, fb, c
        fb = f(b)
        if fb == 0:
            return b
    return None


def _take(it, k):
    out = []
    for v in it:
        out.append(v)
        if len(out) >= k:
            break
    return out


# ---- expressions ----------------------------------------------------------------------------------


def _value(d, raw, checker):
    a, b = d["pair"]
    if d["code"] == "domain":
        why = d["proof"].get("why")
        kind = {"log": "log_domain", "root": "root_domain"}.get(why, "domain")
        return {"kind": kind}
    if d["proof"].get("type") == "shape":
        return {"kind": "shape"}
    out = {}
    plain = T.rational(b) is not None or b["t"] == "const" or (b["t"] == "neg" and b["a"]["t"] == "const")
    if a["t"] == "lim" and not a["dir"] and _const(a) is DNE:
        sides = [_const({**a, "dir": s}) for s in (-1, 1)]
        if None not in sides:
            return {"kind": "sides_differ", "sides": [show(v) for v in sides]}
    kind = _node_kind(a, b, d)
    if kind == "bounds_kept":
        got = _new_bounds(a, raw, checker)
        if got:
            return {"kind": kind, **got}
    if kind:
        out["kind"] = kind
    elif a["t"] == "lim":
        # only the insides can show which rule was broken; equal values may be luck
        if b["t"] == "lim" and b["x"] == a["x"]:
            kind = _classic(a["a"], b["a"], a["a"])
            if kind:
                out["kind"] = kind
    elif not T.has(a, "int", "lim", "bar"):
        kind = _classic(a, b, a)
        if kind:
            out["kind"] = kind
    else:
        kind = None
        if a["t"] == b["t"] == "int" and a["lo"] == b["lo"] and a["hi"] == b["hi"] and a["x"] == b["x"]:
            kind = _classic(a["a"], b["a"], a["a"])
        elif not T.has(b, "int") and T.free(b):
            kind = _classic(a, b, a)
        if kind:
            out["kind"] = kind
    lucky = T.has(b, "int", "lim") and not T.free(b)
    if lucky and out.get("kind") != "bounds_kept":
        good = _same_node(a, b)
        if good is not None:
            out["fix"] = good
        return out
    got = attempt(3, repair, raw if raw is not None and _is(raw, b) else b, a) if not isinstance(_const(b), Mat) else _entry_fix(d, raw, a)
    if got and not (plain and is_inf(_const(b) or mpf(0))):
        if not (plain and got[0] == "number"):  # a lone number that is off says nothing about the reason
            out.setdefault("kind", got[0])
        out["fix"] = got[1]
    else:
        better = attempt(3, _answer, a, b)
        if better is not None and _is(better, a):
            out["fix"] = better
    return out


def _same_node(a, b):
    """The line before is the best correction when the new one was to rewrite the same integral or limit."""
    if a["t"] == b["t"] and a["t"] in ("int", "lim") and a["x"] == b["x"]:
        if a["t"] == "lim" and a["a"]["t"] == "div":
            hop = {**a, "a": div(derivative(a["a"]["a"], a["x"]), derivative(a["a"]["b"], a["x"]))}
            if _is(hop, a):
                return hop
        return None
    return None


def _const(n):
    try:
        return ev(n, {})
    except (Unknown, Undefined):
        return None


def _entry_fix(d, raw, a):
    v = _const(a)
    if isinstance(v, Mat):
        q = [[near_fraction(c) for c in r] for r in v.r]
        if all(c is not None for r in q for c in r):
            return "entry", {"t": "mat", "aug": None, "r": [[num(c) for c in r] for r in q]}
    return None


def _answer(a, b=None):
    """What the line should have been, worked out by SymPy."""
    if a["t"] == "lim":
        e = to_sympy(a)
    elif T.has(a, "diff"):
        e = sp.simplify(to_sympy(a))
    else:
        e = to_sympy(a)
        if isinstance(e, sp.MatrixBase):
            e = e.applyfunc(sp.simplify)
        else:
            # of the ways to write the answer, the one closest to what the student wrote
            mine = set(sp.Add.make_args(attempt(1, to_sympy, b) or sp.S.Zero)) if b is not None else set()
            forms = [sp.simplify(e), sp.factor(e), sp.expand(e), e]
            e = min(forms, key=lambda q: (-len(mine & set(sp.Add.make_args(q))), sp.count_ops(q)))
    if e.has(sp.Integral, sp.Limit, sp.nan, sp.zoo, sp.AccumBounds, sp.Derivative, sp.Piecewise):
        return None
    return from_sympy(e)


BUGS = [
    "chain_rule", "product_rule", "quotient_rule_plus", "quotient_rule_order", "quotient_rule_split", "quotient_rule_denominator",
    "power_rule_exponent", "power_rule_factor", "exp_as_power", "exp_base", "trig_sign", "log_base", "root_half",
]
BUG_NAMES = {"quotient_rule_plus": "quotient_rule", "quotient_rule_order": "quotient_rule", "quotient_rule_split": "quotient_rule", "quotient_rule_denominator": "quotient_rule"}


def _buggy_derivative(n, bug):
    """The tree with every derivative worked out under one mistaken rule."""
    if n["t"] == "diff":
        from .evaluate import only_variable
        return derivative(n["a"], n["x"] or only_variable(n["a"]), n["k"], bug)
    return T.rebuild(n, lambda c: _buggy_derivative(c, bug))


def _node_kind(a, b, d):
    src = d.get("source") or a
    if T.has(src, "diff"):
        for bug in BUGS:
            try:
                m = _buggy_derivative(src, bug)
            except (Unknown, Undefined):
                continue
            if _is(m, b) and not _is(m, a):
                return BUG_NAMES.get(bug, bug)
    if a["t"] == "lim":
        kind = _limit_kind(a, b)
        if kind:
            return kind
    if T.has(a, "mat"):
        return _matrix_kind(a, b)
    if any(m["t"] == "int" and m["lo"] for m in T.walk(a)) or T.has(a, "bar"):
        return _definite_kind(a, b)
    return None


def _limit_kind(a, b):
    f = a["a"]
    if f["t"] == "div":
        x = a["x"]
        try:
            p, q = f["a"], f["b"]
            hop = {**a, "a": div(derivative(p, x), derivative(q, x))}
            if b["t"] == "lim" and _is(b["a"], derivative(f, x)):
                return "lhopital_quotient"
            if _is(hop, b):
                top, bottom = ev({**a, "a": p}, {}), ev({**a, "a": q}, {})
                zero = same(top, mpf(0)) and same(bottom, mpf(0))
                if not zero and not (is_inf(top) and is_inf(bottom)):
                    return "lhopital"
        except (Unknown, Undefined):
            pass
    return None


def _matrix_kind(a, b):
    if a["t"] == "mul" and len(a["a"]) == 2:
        p, q = a["a"]
        if _is(mul(q, p), b):
            return "matrix_order"
        if p["t"] == q["t"] == "mat" and len(p["r"]) == len(q["r"]) and len(p["r"][0]) == len(q["r"][0]):
            if _is({"t": "mat", "aug": None, "r": [[mul(x, y) for x, y in zip(r, s)] for r, s in zip(p["r"], q["r"])]}, b):
                return "matrix_entrywise"
    if a["t"] == "fn" and a["n"] == "transpose" and a["a"][0]["t"] == "mul":
        if _is(mul(*[fn("transpose", c) for c in a["a"][0]["a"]]), b):
            return "matrix_order"
    if a["t"] == "pow" and T.rational(a["b"]) == -1 and a["a"]["t"] == "mat":
        m = a["a"]
        if _is({**m, "r": [[div(num(1), c) for c in r] for r in m["r"]]}, b):
            return "matrix_entrywise"
    if a["t"] == "fn" and a["n"] in ("det", "abs") and a["a"][0]["t"] == "mat":
        r = a["a"][0]["r"]
        if _is(neg(a), b):
            return "det_sign"
        if len(r) == 2 and _is(add(mul(r[0][0], r[1][1]), mul(r[0][1], r[1][0])), b):
            return "det_sign"
        if len(r) == 3:
            minors = [mul(r[0][j], fn("det", {"t": "mat", "aug": None, "r": [[c for k, c in enumerate(s) if k != j] for s in r[1:]]})) for j in range(3)]
            for signs in ((1, 1, 1), (1, 1, -1), (1, -1, -1), (-1, 1, -1)):
                if _is(add(*[m if s > 0 else neg(m) for m, s in zip(minors, signs)]), b):
                    return "cofactor_sign"
    return None


def _definite_kind(a, b):
    if _is(neg(a), b):
        return "bounds_order"
    if a["t"] == "bar":
        x = a["x"]
        lo, hi = T.substitute(a["a"], {x: a["lo"]}), T.substitute(a["a"], {x: a["hi"]})
        if _is(add(hi, lo), b):
            return "bounds_sign"
    if a["t"] == "int":
        if b["t"] == "bar":
            try:
                slope = derivative(b["a"], b["x"])
                if _is(derivative(a["a"], a["x"]), b["a"]):
                    return "derived"
                v = ev(a, {})
                if is_inf(v) or v is DNE:
                    return "improper"
                k = _ratio(slope, a["a"], a["x"])
                if k is not None:
                    return "sign" if k == -1 else "inner_factor"
            except (Unknown, Undefined):
                pass
        try:
            v = ev(a, {})
            if is_inf(v) or v is DNE:
                return "improper"
        except (Unknown, Undefined):
            pass
        for m in T.walk(b):
            if m["t"] == "int" and m["x"] != a["x"] and m["lo"] == a["lo"] and m["hi"] == a["hi"]:
                return "bounds_kept"
    return None


# ---- indefinite integrals ------------------------------------------------------------------------------


def _ratio(f, g, x):
    """f / g when it is a constant fraction."""
    vals = []
    names = T.free(f) | T.free(g) | {x}
    for env, _ in _take(environments(names), 14):
        p = {k: to_mpf(v) for k, v in env.items()}
        try:
            a, b = ev(f, p), ev(g, p)
        except (Undefined, Unknown):
            continue
        if isinstance(a, Mat) or isinstance(b, Mat) or abs(b) < mpf(10) ** -12:
            continue
        vals.append(a / b)
    if len(vals) < 4 or any(same(v, vals[0]) is not True for v in vals):
        return None
    return near_fraction(vals[0])


def _integral(d, raw, checker):
    f, g = d["pair"]
    a, b = d.get("family") or (None, None)
    x = next((m["x"] for n in (a, b) if n for m in T.walk(n) if m["t"] == "int" and not m["lo"]), None) or "x"
    out = {}
    k = _ratio(g, f, x)
    is_const = checker._constants()
    if b is not None and not any(m["t"] == "int" and not m["lo"] for m in T.walk(b)):
        plain = T.substitute(b, {n: num(0) for n in T.free(b) if is_const(n)})
        flipped = _is(neg(f), g) or raw is not None and (attempt(3, _repair_integral, raw, f, x, checker) or ("", None))[0] == "sign"
        if _is(derivative(f, x), plain) and not flipped:
            out["kind"] = "derived"
    if k is not None and k != 0 and "kind" not in out:
        out["kind"] = "sign" if k == -1 else "inner_factor"
        out["factor"] = str(k)
        if raw is not None and raw["t"] == "add" and len(raw["a"]) == 2 and raw["a"][1]["t"] == "sym" and is_const(raw["a"][1]["n"]):
            body = raw["a"][0]
            c = 1 / k
            out["fix"] = add(neg(body) if c == -1 else mul(num(abs(c)), body) if c > 0 else neg(mul(num(-c), body)), raw["a"][1])
        elif raw is not None and raw["t"] != "add":
            c = 1 / k
            out["fix"] = neg(raw) if c == -1 else mul(num(c), raw) if c > 0 else neg(mul(num(-c), raw))
    if "kind" not in out and f["t"] in ("add", "sym", "pow", "num", "mul") and b is not None:
        if _power_without_division(f, x, g):
            out["kind"] = "power_rule_integral"
    if "kind" not in out and _parts_product(a, b, x, is_const):
        out["kind"] = "integral_of_product"
    if "fix" not in out and raw is not None and b is not None:
        got = attempt(3, _repair_integral, raw, f, x, checker)
        if got:
            out.setdefault("kind", got[0])
            out["fix"] = got[1]
    if "fix" not in out and a is not None:
        e = attempt(3, lambda: sp.integrate(to_sympy(f), symbol(x)))
        if e is not None and not e.has(sp.Integral, sp.Piecewise):
            t = _with_abs(from_sympy(e))
            if _is(derivative(t, x), f):
                out["fix"] = add(t, T.sym("C"))
    return out


def _with_abs(n):
    n = T.rebuild(n, _with_abs)
    if n["t"] == "fn" and n["n"] == "ln" and not (n["a"][0]["t"] == "fn" and n["a"][0]["n"] == "abs"):
        ok = all(_positive(n["a"][0], v) for v in (-7, -2, -1, 0, 1, 3, 9))
        return n if ok else fn("ln", fn("abs", n["a"][0]))
    return n


def _positive(n, v):
    try:
        return ev(n, {k: mpf(v) for k in T.free(n)}) > 0
    except (Undefined, Unknown, TypeError):
        return False


def _power_without_division(f, x, g):
    """x^n -> x^(n+1), or n x^(n+1): some term keeps the wrong factor."""
    terms = [c["a"] if c["t"] == "neg" else c for c in _terms(f)]
    options = []
    for c in terms:
        body = c["a"][-1] if c["t"] == "mul" else c
        n = T.rational(body["b"]) if body["t"] == "pow" and body["a"] == T.sym(x) else Fraction(1) if body == T.sym(x) else Fraction(0) if T.rational(body) is not None else None
        if n is None or n == -1:
            return False
        options.append(n + 1)
    signed = [(c, k) for c, k in zip(_terms(f), options)]
    if any(k == 0 for _, k in signed):
        return False
    return _is(add(*[mul(num(k), c) for c, k in signed]), g)


def _parts_product(a, b, x, is_const):
    """int f g = int f * int g"""
    if a is None or b is None or a["t"] != "int" or a["a"]["t"] != "mul":
        return False
    parts = [c for c in a["a"]["a"] if x in T.free(c)]
    if len(parts) != 2:
        return False
    whole = []
    for p in parts:
        e = attempt(1.5, lambda p=p: sp.integrate(to_sympy(p), symbol(x)))
        if e is None or e.has(sp.Integral):
            return False
        whole.append(from_sympy(e))
    plain = T.substitute(b, {n: num(0) for n in T.free(b) if is_const(n)})
    rest = [c for c in a["a"]["a"] if x not in T.free(c)]
    return _is(mul(*rest, *whole), plain)


def _repair_integral(raw, f, x, checker):
    tries = [("sign", m) for m in list(_sites(raw, _edits))[:12]]
    for kind, m in tries:
        try:
            if _is(derivative(checker.expand(m), x), f):
                return kind, m
        except (Unknown, Undefined):
            continue
    if raw["t"] == "add":
        # one term with a wrong constant factor
        for i, c in enumerate(raw["a"]):
            hole = {**raw, "a": [mul(T.sym("hole"), y) if i == j else y for j, y in enumerate(raw["a"])]}
            try:
                g = derivative(checker.expand(hole), x)
                env = {n: mpf("0.37") for n in T.free(g) | T.free(f)}
                lo, hi, want = ev(g, {**env, "hole": mpf(0)}), ev(g, {**env, "hole": mpf(1)}), ev(f, env)
                if hi == lo:
                    continue
                q = near_fraction((want - lo) / (hi - lo))
            except (Unknown, Undefined):
                continue
            if q is None or q in (0, 1) or q.denominator > 40:
                continue
            body = c["a"] if c["t"] == "neg" else c
            s = -q if c["t"] == "neg" else q
            new = _scaled(body, s)
            m = {**raw, "a": [new if i == j else y for j, y in enumerate(raw["a"])]}
            try:
                if _is(derivative(checker.expand(m), x), f):
                    return "number", m
            except (Unknown, Undefined):
                continue
    return None


def _scaled(body, s):
    lead = T.rational(body["a"][0]) if body["t"] == "mul" else None
    if lead is not None:
        s, body = s * lead, mul(*body["a"][1:])
    out = body if abs(s) == 1 else mul(num(abs(s)), body)
    return neg(out) if s < 0 else out


# ---- equations -----------------------------------------------------------------------------------------------


def _equation(eq, stmt, checker):
    out = {}
    new, prev = eq["new"], eq["prev"]
    if eq.get("system"):
        return _system_repair(eq, stmt)
    x = eq["x"]
    lost, added = eq["lost"], eq["added"]
    if lost and not added:
        kind = _why_lost(prev, new, x, lost)
        if kind:
            out["kind"] = kind[0]
            if kind[1] is not None:
                out["factor_tree"] = kind[1]
        else:
            out["kind"] = "lost_root"
    elif added and not lost:
        orig = eq["orig"]
        bad = truth(orig, {**{k: mpf("1") for k in ()}, x: added[0].value})[1]
        out["kind"] = "undefined_root" if bad[0] == "undefined" else "false_root" if checker.squared else "not_a_root"
    if lost and added:
        fix = attempt(4, _repair_equation, stmt, prev, x)
        if fix:
            out["kind"], out["fix_line"] = fix
    if lost:
        kind = attempt(3, _equation_slip, prev, new, x)
        if kind:
            out["kind"] = kind
        elif added and "kind" not in out and _opposite(eq, new, x):
            out["kind"] = "root_signs"
    if out.get("kind") == "divided_by_zero" and "factor_tree" in out and not all(r["e"][0] == T.sym(x) for r in relations(new)):
        # instead of dividing: factor * (left - right) = 0
        q = relations(new)[0]["e"]
        line = {"lead": None, "or": [[{"e": [mul(out["factor_tree"], sub(q[0], q[1])), num(0)], "o": ["="]}]], "empty": False, "ops": []}
        if all(truth(line, {x: c.value})[0] for c in lost):
            out["fix_line"] = line
    if "fix_line" not in out:
        good = _solution_line(eq, x)
        if good is not None and (all(len(r["e"]) == 2 and r["e"][0] == T.sym(x) for r in relations(new)) or new["empty"]):
            out["fix_line"] = good
        elif out.get("kind") in ("one_sign",) and len(relations(new)) == 1:
            r = relations(new)[0]
            other = {"e": [r["e"][0], neg(r["e"][1])], "o": ["="]}
            out["fix_line"] = {"lead": None, "or": [[r], [other]], "empty": False, "ops": []}
    return out


def _equation_slip(prev, new, x):
    """One classic mistake on the way from L = R to the new line."""
    if len(relations(prev)) != 1 or len(relations(new)) != 1:
        return None
    p, q = relations(prev)[0]["e"], relations(new)[0]["e"]
    if len(p) != 2 or len(q) != 2:
        return None
    g = sub(*q)
    f = sub(*p)
    if f["t"] == "add":
        for i, c in enumerate(f["a"]):
            m = {**f, "a": [neg(y) if i == j else y for j, y in enumerate(f["a"])]}
            if _ratio(m, g, x) is not None:
                return "moved_sign"
    starts = [f]
    if any(T.has(e, "fn") or e["t"] == "pow" for e in p):
        starts.append(sub(pow_(p[0], num(2)), pow_(p[1], num(2))))
    for start in starts:
        for name, rule in RULES:
            for k, m in enumerate(_sites(start, rule)):
                if k > 8:
                    break
                if _ratio(m, g, x) is not None and _ratio(start, g, x) is None:
                    return name
    return None


def _opposite(eq, new, x):
    good = [c.value for c in candidates(eq["prev"], x)[0] if truth(eq["prev"], {x: c.value})[0]]
    bad = [c.value for c in candidates(new, x)[0] if truth(new, {x: c.value})[0]]
    key = lambda v: mp.nstr(v, 12)  # noqa: E731
    return bool(good) and sorted(key(v) for v in good) == sorted(key(-v) for v in bad)


def _solution_line(eq, x):
    from .solve import candidates as cand
    try:
        pts, full, always = cand(eq["orig"], x)
    except (Unknown, Undefined):
        return None
    good = [c for c in pts if truth(eq["orig"], {x: c.value})[0] is True]
    if not full or always or len(good) > 6 or any(c.exact is None for c in good) or T.free({"t": "set", "a": [e for r in relations(eq["orig"]) for e in r["e"]]}) - {x}:
        return None
    if not good:
        return {"lead": None, "or": [], "empty": True, "ops": []}
    good.sort(key=lambda c: -c.value)
    return {"lead": None, "or": [[{"e": [T.sym(x), from_sympy(sp.radsimp(c.exact))], "o": ["="]}] for c in good], "empty": False, "ops": []}


def _why_lost(prev, new, x, lost):
    if len(relations(prev)) != 1 or not relations(new):
        return None
    p = relations(prev)[0]
    if len(p["e"]) != 2:
        return None
    left, right = p["e"]
    # A^2 = B^2 solved with one sign only
    for r in relations(new)[:2]:
        if len(r["e"]) != 2:
            continue
        for k in (2, 4):
            h = sub(pow_(r["e"][0], num(k)), pow_(r["e"][1], num(k)))
            if len(relations(new)) == 1 and _ratio(h, sub(left, right), x) is not None:
                return "one_sign", None
        if left["t"] == "fn" and left["n"] == "abs" and _is(left["a"][0], r["e"][0]):
            return "one_sign", None
    # both sides divided by something that vanishes at the lost root
    if len(relations(new)) == 1 and len(relations(new)[0]["e"]) == 2:
        q = relations(new)[0]
        g = sub(q["e"][0], q["e"][1])
        if x in T.free(g):
            f = attempt(3, lambda: sp.factor(sp.cancel(sp.together(to_sympy(sub(left, right)) / to_sympy(g)))))
            shared = f is not None and T.rational(right) != 0 and T.rational(left) != 0 and attempt(3, _divides_both, f, left, right, x)
            if shared and not f.has(sp.zoo, sp.nan):
                top, bottom = sp.fraction(f)
                X = symbol(x)
                if top.has(X) and not bottom.has(X) and all(abs(sp.N(top.subs(X, sp.Float(mp.nstr(c.value, 40), 40)), 30)) < 1e-15 for c in lost):
                    c, rest = top.as_coeff_Mul()
                    return "divided_by_zero", from_sympy(rest if rest != 1 else top)
    return None


def _divides_both(f, left, right, x):
    """Only a factor that stands on both sides can have been cancelled."""
    top = sp.fraction(f)[0]
    X = symbol(x)
    return all(not sp.fraction(sp.cancel(sp.together(to_sympy(e) / top)))[1].has(X) for e in (left, right))


def _statement_edits(stmt):
    for a, alt in enumerate(stmt["or"]):
        for b, r in enumerate(alt):
            for c, e in enumerate(r["e"]):
                if e["t"] == "sym":
                    continue  # nobody writes -x = 4 for x = -4
                def put(new, a=a, b=b, c=c, r=r, alt=alt):
                    return {**stmt, "or": [[{**r, "e": [new if k == c else y for k, y in enumerate(r["e"])]} if j == b else z for j, z in enumerate(alt)] if i == a else w for i, w in enumerate(stmt["or"])]}
                yield "sign", put(neg(e))
                for m in list(_sites(e, _edits))[:8]:
                    yield "sign", put(m)


def _repair_equation(stmt, prev, x):
    if len(relations(stmt)) > 3:
        return None
    pts, full, _ = candidates(prev, x)
    sols = [c for c in pts if truth(prev, {x: c.value})[0]]
    if not sols:
        return None

    def good(m):
        return all(truth(m, {x: c.value})[0] for c in sols) and _count(m, x) == len(sols)
    if len(stmt["or"]) == 1:
        for kind, m in _statement_edits(stmt):
            if all(truth(m, {x: c.value})[0] for c in sols) and good(m):
                return kind, m
        r = stmt["or"][0][0]
        if len(stmt["or"][0]) == 1 and len(r["e"]) == 2:
            for side in (1, 0):
                e = r["e"][side]
                for place in [m for m in T.walk(e) if m["t"] == "num"][:8]:
                    fixed = _number_for(r, side, place, sols, x)
                    if fixed is not None:
                        m = {**stmt, "or": [[{**r, "e": [fixed if k == side else y for k, y in enumerate(r["e"])]}]]}
                        if good(m):
                            return "number", m
    return None


def _count(stmt, x):
    pts, _, always = candidates(stmt, x)
    return -1 if always else sum(1 for c in pts if truth(stmt, {x: c.value})[0])


def _number_for(r, side, place, sols, x):
    def go(n):
        return T.sym("hole") if n is place else T.rebuild(n, go)
    holed = go(r["e"][side])
    other = r["e"][1 - side]
    try:
        env = {x: sols[0].value}
        f = lambda c: ev(holed, {**env, "hole": c}) - ev(other, env)  # noqa: E731
        c = _secant(f, to_mpf(Fraction(place["v"])))
    except (Undefined, Unknown, TypeError, ZeroDivisionError):
        return None
    q = near_fraction(c) if c is not None else None
    if q is None or q.denominator > 40 or abs(q) > 10 ** 6:
        return None
    return T.substitute(holed, {"hole": num(q)})


def _system_repair(eq, stmt):
    pts = [p for p in eq.get("points") or [] if truth(eq["orig"], {k: c.value for k, c in p.items()})[0]]
    if not pts or len(stmt["or"]) != 1:
        return {}
    envs = [{k: c.value for k, c in p.items()} for p in pts]
    if len(relations(stmt)) == 1:
        for kind, m in _statement_edits(stmt):
            if all(truth(m, e)[0] for e in envs) and not _trivial(m):
                return {"kind": kind, "fix_line": m}
        r = stmt["or"][0][0]
        if len(r["e"]) == 2 and len(pts) == 1:
            for side in (1, 0):
                for place in [m for m in T.walk(r["e"][side]) if m["t"] == "num"][:6]:
                    def go(n, place=place):
                        return T.sym("hole") if n is place else T.rebuild(n, go)
                    holed = go(r["e"][side])
                    try:
                        f = lambda c: ev(holed, {**envs[0], "hole": c}) - ev(r["e"][1 - side], envs[0])  # noqa: B023,E731
                        c = _secant(f, to_mpf(Fraction(place["v"])))
                    except (Undefined, Unknown, TypeError, ZeroDivisionError):
                        continue
                    q = near_fraction(c) if c is not None else None
                    if q is not None and q.denominator <= 20 and abs(q) < 10 ** 5:
                        fixed = T.substitute(holed, {"hole": num(q)})
                        return {"kind": "number", "fix_line": {**stmt, "or": [[{**r, "e": [fixed if k == side else y for k, y in enumerate(r["e"])]}]]}}
    return {}


def _trivial(stmt):
    r = relations(stmt)[0]
    return _is(r["e"][0], r["e"][1])


__all__ = ["explain", "repair", "matrix_rows"]
