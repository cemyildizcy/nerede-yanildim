"""The expression tree that comes from lib/math/parse.ts, checked again on this side.

Nodes are plain dicts. Nothing here (or anywhere in the engine) turns text into code.
"""

from __future__ import annotations

from fractions import Fraction

FUNCTIONS = {
    "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan", "arccot",
    "sinh", "cosh", "tanh", "ln", "log", "exp", "sqrt", "root", "abs", "det", "transpose", "fact",
}
CONSTANTS = {"pi", "e", "inf", "i"}
MAX_NODES = 2500
MAX_DEPTH = 60


class BadTree(ValueError):
    """The tree did not come from our parser."""


def num(v) -> dict:
    if isinstance(v, Fraction):
        if v.denominator == 1:
            v = v.numerator
        else:
            return div(num(v.numerator), num(v.denominator))
    if isinstance(v, int) and v < 0:
        return {"t": "neg", "a": num(-v)}
    return {"t": "num", "v": str(v)}


def sym(n):
    return {"t": "sym", "n": n}


def is_num(n, v=None):
    return n["t"] == "num" and (v is None or Fraction(n["v"]) == v)


def add(*a):
    parts = []
    for x in a:
        if is_num(x, 0):
            continue
        parts.extend(x["a"] if x["t"] == "add" else [x])
    if not parts:
        return num(0)
    return parts[0] if len(parts) == 1 else {"t": "add", "a": parts}


def neg(a):
    if a["t"] == "neg":
        return a["a"]
    if is_num(a, 0):
        return a
    return {"t": "neg", "a": a}


def sub(a, b):
    return add(a, neg(b))


def mul(*a):
    parts = []
    sign = 1
    for x in a:
        while x["t"] == "neg":
            sign, x = -sign, x["a"]
        if is_num(x, 0):
            return num(0)
        if is_num(x, 1):
            continue
        parts.extend(x["a"] if x["t"] == "mul" else [x])
    out = num(1) if not parts else parts[0] if len(parts) == 1 else {"t": "mul", "a": parts}
    return neg(out) if sign < 0 else out


def div(a, b):
    if is_num(b, 1):
        return a
    if is_num(a, 0) and not is_num(b, 0):
        return a
    return {"t": "div", "a": a, "b": b}


def pow_(a, b):
    if is_num(b, 1):
        return a
    return {"t": "pow", "a": a, "b": b}


def fn(name, *a):
    return {"t": "fn", "n": name, "a": list(a)}


def children(n):
    t = n["t"]
    if t in ("add", "mul", "fn", "set", "vec", "g"):
        return n["a"]
    if t in ("partial", "grad", "ddir"):
        return [c for c in (n.get("u"), n["a"], n["at"]) if c]
    if t == "lim2":
        return [n["a"], *n["to"]]
    if t == "cross":
        return [n["a"], n["b"]]
    if t in ("neg", "diff"):
        return [n["a"]]
    if t in ("div", "pow"):
        return [n["a"], n["b"]]
    if t in ("prime", "call"):
        return [n["at"]] if n.get("at") else []
    if t == "int":
        return [c for c in (n["a"], n["lo"], n["hi"]) if c]
    if t == "bar":
        return [n["a"], n["lo"], n["hi"]]
    if t == "lim":
        return [n["a"], n["to"]]
    if t == "sum":
        return [n["a"], n["lo"], n["hi"]]
    if t == "mat":
        return [c for r in n["r"] for c in r]
    return []


def rebuild(n, f):
    """Copy of n with f applied to every child."""
    t = n["t"]
    if t in ("add", "mul", "fn", "set", "vec", "g"):
        return {**n, "a": [f(c) for c in n["a"]]}
    if t in ("partial", "grad", "ddir"):
        return {**n, **{k: f(n[k]) for k in ("u", "a", "at") if n.get(k)}}
    if t == "lim2":
        return {**n, "a": f(n["a"]), "to": [f(c) for c in n["to"]]}
    if t == "cross":
        return {**n, "a": f(n["a"]), "b": f(n["b"])}
    if t in ("neg", "diff"):
        return {**n, "a": f(n["a"])}
    if t in ("div", "pow"):
        return {**n, "a": f(n["a"]), "b": f(n["b"])}
    if t in ("prime", "call"):
        return {**n, "at": f(n["at"])} if n.get("at") else n
    if t == "int":
        return {**n, "a": f(n["a"]), "lo": f(n["lo"]) if n["lo"] else None, "hi": f(n["hi"]) if n["hi"] else None}
    if t in ("bar", "sum"):
        return {**n, "a": f(n["a"]), "lo": f(n["lo"]), "hi": f(n["hi"])}
    if t == "lim":
        return {**n, "a": f(n["a"]), "to": f(n["to"])}
    if t == "mat":
        return {**n, "r": [[f(c) for c in r] for r in n["r"]]}
    return n


def walk(n):
    yield n
    for c in children(n):
        yield from walk(c)


def has(n, *kinds):
    return any(m["t"] in kinds for m in walk(n))


def free(n, bound=frozenset()):
    """Names of free symbols. The variable of a definite integral, a limit or [F]_a^b is bound."""
    t = n["t"]
    if t == "sym":
        return set() if n["n"] in bound else {n["n"]}
    if t == "int":
        if n["lo"]:
            return free(n["a"], bound | {n["x"]}) | free(n["lo"], bound) | free(n["hi"], bound)
        return free(n["a"], bound) | ({n["x"]} - bound)
    if t == "lim":
        return free(n["a"], bound | {n["x"]}) | free(n["to"], bound)
    if t == "lim2":
        return free(n["a"], bound | set(n["xs"])).union(*(free(c, bound) for c in n["to"]))
    if t == "sum":
        return free(n["a"], bound | {n["x"]}) | free(n["lo"], bound) | free(n["hi"], bound)
    if t == "bar":
        x = n.get("x") or bar_var(n)
        return free(n["a"], bound | {x}) | free(n["lo"], bound) | free(n["hi"], bound)
    if t == "dvar":
        return {n["n"]} - bound
    out = set()
    for c in children(n):
        out |= free(c, bound)
    return out


def bar_var(n):
    names = {m["n"] for m in walk(n["a"]) if m["t"] == "sym"}
    for x in ("x", "u", "t", "y", "z", "v", "w", "s", "r", "theta"):
        if x in names:
            return x
    return min(names) if names else "x"


def substitute(n, table):
    """Replace free symbols. Bound variables of integrals, limits and bounds are left alone."""
    if not table:
        return n
    t = n["t"]
    if t == "sym":
        return table.get(n["n"], n)
    if t == "lim2":
        inner = {k: v for k, v in table.items() if k not in n["xs"]}
        return {**n, "a": substitute(n["a"], inner), "to": [substitute(c, table) for c in n["to"]]}
    x = None
    if t in ("lim", "sum") or (t == "int" and n["lo"]):
        x = n["x"]
    elif t == "bar":
        x = n.get("x") or bar_var(n)
    if x is not None and x in table:
        inner = {k: v for k, v in table.items() if k != x}
        out = {**n, "a": substitute(n["a"], inner)}
        for key in ("lo", "hi", "to"):
            if n.get(key):
                out[key] = substitute(n[key], table)
        return out
    return rebuild(n, lambda c: substitute(c, table))


def validate(n, depth=0, counter=None):
    """Refuse anything our own parser would not have produced."""
    counter = counter if counter is not None else [0]
    counter[0] += 1
    if counter[0] > MAX_NODES or depth > MAX_DEPTH:
        raise BadTree("size")
    if not isinstance(n, dict) or not isinstance(n.get("t"), str):
        raise BadTree("node")
    t = n["t"]
    if t == "num":
        v = n.get("v")
        if not isinstance(v, str) or len(v) > 17 or not v.replace(".", "", 1).isascii() or not v.replace(".", "", 1).isdigit():
            raise BadTree("number")
        return
    if t in ("sym", "dvar"):
        if not _name(n.get("n")):
            raise BadTree("name")
        return
    if t == "const":
        if n.get("n") not in CONSTANTS:
            raise BadTree("constant")
        return
    if t in ("dne", "conv"):
        return
    if t in ("add", "mul", "fn", "set", "vec"):
        if not isinstance(n.get("a"), list) or not n["a"]:
            raise BadTree("arguments")
        if t == "fn" and (n.get("n") not in FUNCTIONS or len(n["a"]) > 2):
            raise BadTree("function")
    elif t in ("neg", "div", "pow", "cross"):
        pass
    elif t in ("partial", "grad", "ddir"):
        if t == "partial" and (not (n["n"] is None or _name(n["n"])) or not (n["n"] or n["a"]) or not 0 < len(n["xs"]) <= 4 or not all(_name(x) for x in n["xs"])):
            raise BadTree("partial")
        if t != "partial" and not isinstance(n["a"], dict):
            raise BadTree("arguments")
    elif t == "g":
        if not isinstance(n.get("k"), str) or not isinstance(n.get("a"), list) or not (n.get("v") is None or isinstance(n["v"], str) and len(n["v"]) <= 24):
            raise BadTree("group")
    elif t == "lim2":
        if len(n["xs"]) != len(n["to"]) or not all(_name(x) for x in n["xs"]) or not isinstance(n["a"], dict):
            raise BadTree("limit")
    elif t == "diff":
        if not (n["x"] is None or _name(n["x"])) or n["k"] not in (1, 2, 3, 4):
            raise BadTree("diff")
    elif t == "prime":
        if not _name(n["n"]) or n["k"] not in (1, 2, 3, 4) or not (n["x"] is None or _name(n["x"])):
            raise BadTree("prime")
    elif t == "call":
        if not _name(n["n"]):
            raise BadTree("call")
    elif t in ("int", "lim", "sum"):
        if not _name(n["x"]):
            raise BadTree("variable")
        if t == "lim" and n["dir"] not in (-1, 0, 1):
            raise BadTree("dir")
    elif t == "bar":
        if not (n["x"] is None or _name(n["x"])):
            raise BadTree("variable")
    elif t == "mat":
        if not n["r"] or len(n["r"]) > 6 or any(len(r) != len(n["r"][0]) or not 0 < len(r) <= 7 for r in n["r"]):
            raise BadTree("matrix")
    else:
        raise BadTree("kind")
    for c in children(n):
        validate(c, depth + 1, counter)
    if t in ("neg", "diff", "div", "pow", "int", "bar", "lim", "sum", "call") and not all(isinstance(n.get(k), dict) for k in {"neg": "a", "diff": "a", "int": "a", "bar": "a", "lim": "a", "sum": "a", "div": "ab", "pow": "ab"}.get(t, "")):
        raise BadTree("arguments")


def _name(v):
    return isinstance(v, str) and 0 < len(v) <= 14 and v.replace("_", "").isalnum() and v.isascii()


def rational(n):
    """Exact value of a constant arithmetic tree, or None."""
    t = n["t"]
    try:
        if t == "num":
            return Fraction(n["v"])
        if t == "neg":
            v = rational(n["a"])
            return None if v is None else -v
        if t in ("add", "mul"):
            out = Fraction(0 if t == "add" else 1)
            for c in n["a"]:
                v = rational(c)
                if v is None:
                    return None
                out = out + v if t == "add" else out * v
            return out
        if t == "div":
            a, b = rational(n["a"]), rational(n["b"])
            return None if a is None or not b else a / b
        if t == "pow":
            a, b = rational(n["a"]), rational(n["b"])
            if a is None or b is None or b.denominator != 1 or abs(b) > 100 or (a == 0 and b <= 0):
                return None
            return a ** int(b)
    except (OverflowError, ZeroDivisionError):
        return None
    return None


def tidy(n):
    """x^1, e^x + 0, -(-6) and the like written the way a person would."""
    n = rebuild(n, tidy)
    t = n["t"]
    if t == "add":
        return add(*n["a"])
    if t == "mul":
        return mul(*n["a"])
    if t == "neg":
        return neg(n["a"])
    if t == "pow":
        return num(1) if is_num(n["b"], 0) else pow_(n["a"], n["b"])
    if t == "div":
        a, b = n["a"], n["b"]
        sign = (a["t"] == "neg") != (b["t"] == "neg")
        a, b = (q["a"] if q["t"] == "neg" else q for q in (a, b))
        if a["t"] == b["t"] == "num" and "." not in a["v"] + b["v"] and int(b["v"]) and int(a["v"]) % int(b["v"]) == 0:
            out = num(int(a["v"]) // int(b["v"]))
        else:
            out = div(a, b)
        return neg(out) if sign else out
    return n
