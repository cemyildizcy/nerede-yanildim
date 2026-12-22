"""What the page draws under a mistake: plain trees in one letter, and the points that matter."""

from __future__ import annotations

from fractions import Fraction

from . import tree as T
from .calculus import bar_difference, derivative
from .evaluate import DNE, Mat, Undefined, Unknown, ev, is_inf, only_variable
from .solve import candidates, relations, truth


def _plain(n):
    """Derivatives and brackets with bounds worked out, so that only ordinary functions are left."""
    if n["t"] == "diff":
        return _plain(derivative(n["a"], n["x"] or only_variable(n["a"]), n["k"]))
    if n["t"] == "bar":
        return _plain(bar_difference(n))
    if n["t"] in ("int", "lim", "mat", "dne", "prime", "call", "dvar"):
        raise Unknown("not drawable")
    return T.rebuild(n, _plain)


def _number(v):
    if isinstance(v, Mat) or v is DNE or v is None or is_inf(v):
        return None
    return float(v)


def _fix_others(trees, x, env):
    table = {k: T.num(Fraction(v)) for k, v in env.items() if k != x and isinstance(v, (int, Fraction))}
    return [T.substitute(n, table) for n in trees], {k: str(v) for k, v in env.items() if k != x}


def _pick(names):
    for x in ("x", "t", "theta", "y", "u", "z", "h"):
        if x in names:
            return x
    return min(names)


def graph(d):
    """A small dict for the page, or None when a picture wouldn't help."""
    try:
        return _graph(d)
    except (Unknown, Undefined):
        return None


def _graph(d):
    eq = d.get("eq")
    if eq:
        return None if eq.get("system") else _equation(eq)
    if not d.get("pair"):
        return None
    a, b = d["pair"]
    family = d["code"].startswith("derivative") 
    if d["code"] == "absolute_value":
        x = _pick({m["x"] for m in T.walk(d["pair"][1]) if m["t"] == "int"} or T.free(a))
        b = T.substitute(b, {k: T.num(0) for k in T.free(b) - {x}})
        if T.free(a) - {x}:
            return None
        return {"kind": "two", "of": "answer", "x": x, "a": _plain(a), "b": _plain(b), "at": float((d.get("env") or {}).get(x, -1)), "others": {}}
    if a["t"] == "lim":
        return _limit(a, b)
    if a["t"] == "int" and a["lo"]:
        return None if d.get("kind") == "bounds_kept" else _area(a, b)
    if d["code"] == "constant":
        x = _pick(T.free(b) or {"x"})
        return {"kind": "shifted", "x": x, "a": _plain(b)}
    names = T.free(a) | T.free(b)
    if not names or T.has(a, "mat"):
        return None
    env = d.get("env") or {}
    x = _pick(names)
    (p, q), others = _fix_others([_plain(a), _plain(b)], x, env)
    if (T.free(p) | T.free(q)) - {x}:
        return None
    at = env.get(x)
    return {"kind": "two", "of": "derivative" if family else "value", "x": x, "a": p, "b": q, "at": float(at) if at is not None else None, "others": others}


def _limit(a, b):
    x = a["x"]
    if T.free(a["a"]) - {x}:
        return None
    out = {"kind": "limit", "x": x, "a": _plain(a["a"]), "dir": a["dir"]}
    to = ev(a["to"], {})
    out["to"] = None if is_inf(to) else float(to)
    out["far"] = 0 if not is_inf(to) else (1 if to > 0 else -1)
    out["value"] = _number(_try(a))
    out["got"] = _number(_try(b))
    if b["t"] == "lim" and b["x"] == x and not T.free(b["a"]) - {x}:
        out["b"] = _plain(b["a"])
    return out


def _area(a, b):
    x = a["x"]
    if T.free(a["a"]) - {x} or T.free(a["lo"]) or T.free(a["hi"]):
        return None
    lo, hi = ev(a["lo"], {}), ev(a["hi"], {})
    v = _try(a)
    out = {"kind": "area", "x": x, "a": _plain(a["a"]), "lo": None if is_inf(lo) else float(lo), "hi": None if is_inf(hi) else float(hi),
           "value": _number(v), "endless": v is DNE or (v is not None and is_inf(v)), "got": _number(_try(b))}
    if b["t"] == "int" and b["lo"] and not T.free(b["a"]) - {b["x"]} and not is_inf(ev(b["lo"], {})) and not is_inf(ev(b["hi"], {})):
        out["other"] = {"x": b["x"], "a": _plain(b["a"]), "lo": float(ev(b["lo"], {})), "hi": float(ev(b["hi"], {}))}
    return out


def _try(n):
    try:
        return ev(n, {})
    except (Undefined, Unknown):
        return None


def _equation(eq):
    x = eq["x"]
    orig, new = eq["orig"], eq["new"]
    rels = relations(orig)
    if len(rels) != 1 or len(rels[0]["e"]) != 2:
        return None
    left, right = (_plain(e) for e in rels[0]["e"])
    if (T.free(left) | T.free(right)) - {x}:
        return None
    good = [float(c.value) for c in candidates(orig, x)[0] if truth(orig, {x: c.value})[0] is True][:12]
    got = [float(c.value) for c in candidates(new, x)[0] if truth(new, {x: c.value})[0] is True][:12] if not new["empty"] else []
    return {"kind": "equation", "x": x, "a": left, "b": right, "roots": good, "got": got}

