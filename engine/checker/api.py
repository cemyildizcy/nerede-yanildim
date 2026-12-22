"""Entry point: parsed lines in, verdicts out, both as plain data."""

from __future__ import annotations

import json

from mpmath import mp

from . import tree as T
from .checker import Verdict, run, unsure
from .clock import attempt
from .evaluate import DPS
from .explain import explain
from .graph import graph

MAX_LINES = 30


def _valid(stmt):
    if not isinstance(stmt, dict) or stmt.get("lead") not in (None, "=", "~"):
        raise T.BadTree("statement")
    if len(stmt["or"]) > 12:
        raise T.BadTree("statement")
    for alt in stmt["or"]:
        if not 0 < len(alt) <= 12:
            raise T.BadTree("statement")
        for r in alt:
            if len(r["e"]) != len(r["o"]) + 1 or any(o not in ("=", "!=", "<", ">", "<=", ">=") for o in r["o"]):
                raise T.BadTree("relation")
            for e in r["e"]:
                T.validate(e)
    for op in stmt["ops"]:
        if op["k"] == "set":
            T.validate(op["e"])
        elif op["k"] != "swap":
            raise T.BadTree("operation")
    return stmt


def check(lines, explained=True):
    """lines: results of parseLine. One dict per line; lines after the first mistake are "skipped"."""
    if not isinstance(lines, list) or len(lines) > MAX_LINES:
        raise T.BadTree("lines")
    if any(not isinstance(q, dict) for q in lines):
        raise T.BadTree("lines")
    stmts = [_valid(q["stmt"]) if q.get("ok") else None for q in lines]
    verdicts, checker = run(stmts)
    bad = next((i for i, v in enumerate(verdicts) if v.status == "wrong"), None)
    doubt = None if bad is None else "ambiguous" if _other_reading(lines, stmts, bad) else _other_convention(stmts, bad)
    if doubt:
        # some people would read the line in a way that makes it right: don't call it wrong
        verdicts[bad] = unsure(doubt)
        rest, _ = run(stmts[: bad] + [None] + stmts[bad + 1:])
        tail = rest[bad + 1:]
        verdicts = verdicts[: bad + 1] + tail
        bad = next((i for i, v in enumerate(verdicts) if v.status == "wrong"), None)
    out = []
    for i, v in enumerate(verdicts):
        d = v.d
        if v.status == "wrong" and explained:
            with mp.workdps(DPS):
                more = attempt(4, explain, d, stmts, i, checker, default={}) or {}
                for k, val in more.items():
                    d.setdefault(k, val)
                picture = attempt(2, graph, d)
            if picture:
                d["graph"] = picture
        out.append({k: val for k, val in d.items() if k not in ("pair", "family", "eq", "env", "answer", "source")})
    while len(out) < len(lines):
        out.append({"status": "skipped", "code": "after_mistake"})
    return out


def _other_reading(lines, stmts, bad):
    options = []
    for j in range(bad + 1):
        for alt in (lines[j].get("alts") or [])[:4]:
            try:
                options.append((j, _valid(alt)))
            except T.BadTree:
                continue
    for j, alt in options[-6:]:
        trial = list(stmts)
        trial[j] = alt
        got, _ = run(trial[: bad + 1] + [None] * (len(stmts) - bad - 1) if bad + 1 < len(stmts) else trial)
        if got[bad if bad < len(got) else -1].status == "right" and all(v.status != "wrong" for v in got[: bad + 1]):
            return True
    return False


def _natural(n):
    if n["t"] == "fn" and n["n"] == "log" and len(n["a"]) == 1:
        return T.fn("ln", _natural(n["a"][0]))
    return T.rebuild(n, _natural)


def _degrees(n):
    """sin 30 meant in degrees: a plain number of at least 10 as the argument, or a plain number as the angle found."""
    if n["t"] == "fn" and n["n"] in ("sin", "cos", "tan", "cot", "sec", "csc"):
        q = T.rational(n["a"][0])
        if q is not None and abs(q) >= 10:
            return T.fn(n["n"], T.div(T.mul(n["a"][0], {"t": "const", "n": "pi"}), T.num(180)))
    if n["t"] == "fn" and n["n"] in ("arcsin", "arccos", "arctan", "arccot") and not T.free(n):
        return T.div(T.mul(T.num(180), n), {"t": "const", "n": "pi"})
    return T.rebuild(n, _degrees)


def _other_convention(stmts, bad):
    """log for ln, or angles in degrees, through the whole solution. The name of the doubt, or None."""
    from .solve import map_statement
    calculus = any(T.has(e, "int", "diff", "prime", "bar", "lim") for s in stmts if s for alt in s["or"] for r in alt for e in r["e"])
    for name, change in (("log_base", _natural), ("degrees", None if calculus else _degrees)):
        if change is None:
            continue
        trial = [map_statement(s, change) if s else None for s in stmts]
        if trial == stmts:
            continue
        got, _ = run(trial[: bad + 1] + [None] * (len(stmts) - bad - 1))
        if len(got) > bad and got[bad].status == "right" and all(v.status != "wrong" for v in got):
            return name
    return None


def check_json(text):
    try:
        return json.dumps(check(json.loads(text)), default=_plain)
    except (T.BadTree, KeyError, TypeError, ValueError, AttributeError, IndexError, RecursionError) as e:
        return json.dumps({"error": type(e).__name__})


def _plain(v):
    return str(v)


__all__ = ["check", "check_json", "Verdict"]
