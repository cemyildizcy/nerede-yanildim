"""Entry point: parsed lines in, verdicts out, both as plain data."""

from __future__ import annotations

import json
import re

from mpmath import mp, mpf

from . import tree as T
from .checker import Verdict, unsure
from .checker import run as usual_run
from .clock import attempt
from .evaluate import DPS, Undefined, Unknown, ev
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


def _runner(lines, options):
    """The usual checker, or the one of the course these lines belong to."""
    course = next((q.get("course") for q in lines if q.get("course")), None)
    if course == "space":
        from .space import run as course_run
        extra = {"hidden": int(options.get("hidden", 0)), "model": bool(options.get("model")), "traps": [_valid(q["stmt"]) for q in options.get("traps", []) if q.get("ok")], "also": [_valid(q["stmt"]) for q in options.get("also", []) if q.get("ok")]}
        return course, lambda s: course_run(s, **extra)
    if course == "group":
        from .groups import run as course_run
        extra = {"hidden": int(options.get("hidden", 0)), "model": bool(options.get("model")), "traps": [_valid(q["stmt"]) for q in options.get("traps", []) if q.get("ok")]}
        _runner.turned = lambda s: course_run(s, back=True, **extra)
        return course, lambda s: course_run(s, **extra)
    return None, usual_run


def check(lines, explained=True, options=None):
    """lines: results of parseLine. One dict per line; lines after the first mistake are "skipped"."""
    if not isinstance(lines, list) or len(lines) > MAX_LINES:
        raise T.BadTree("lines")
    if any(not isinstance(q, dict) for q in lines):
        raise T.BadTree("lines")
    stmts = [_valid(q["stmt"]) if q.get("ok") else None for q in lines]
    _runner.turned = None
    course, run = _runner(lines, options or {})
    verdicts, checker = run(stmts)
    bad = next((i for i, v in enumerate(verdicts) if v.status == "wrong"), None)
    doubt = None if bad is None else "ambiguous" if _other_reading(lines, stmts, bad, run) else _other_convention(stmts, bad, run)
    if doubt == "ambiguous" and course and _other_reading.trial is not None:
        # x = ±1, y = ±1 read the other way round: that is simply what was meant
        stmts = _other_reading.trial
        verdicts, checker = run(stmts)
        bad = next((i for i, v in enumerate(verdicts) if v.status == "wrong"), None)
        doubt = None
    if bad is not None and not doubt and _runner.turned:
        got, _ = _runner.turned(stmts)
        if all(v.status != "wrong" for v in got) and got[bad].status == "right":
            doubt = "direction"
    if bad is not None and not doubt and not course and _unsafe(stmts, bad):
        doubt = "ambiguous"
    if bad is not None and not doubt and any(re.search(r"\bf[xyz]{1,2}\b", str(q.get("latex", ""))) for q in lines[: bad + 1]):
        doubt = "ambiguous"  # fx: f_x, or f times x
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
        if v.status == "wrong" and explained and not course:
            with mp.workdps(DPS):
                more = attempt(4, explain, d, stmts, i, checker, default={}) or {}
                for k, val in more.items():
                    d.setdefault(k, val)
                picture = attempt(2, graph, d)
            if picture:
                d["graph"] = picture
        if not course and d["status"] in ("given", "right") and _not_eigenvalues(stmts, i):
            d = unsure("unknown").d
        out.append({k: val for k, val in d.items() if k not in ("pair", "family", "eq", "env", "answer", "source")})
    while len(out) < len(lines):
        out.append({"status": "skipped", "code": "after_mistake"})
    return out


def _other_reading(lines, stmts, bad, run):
    options = []
    _other_reading.trial = None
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
            if alt.get("pm"):
                _other_reading.trial = trial
            return True
    return False


def _unsafe(stmts, bad):
    """Readings under which the usual checker must not accuse."""
    s = stmts[bad]
    rels = [r for alt in s["or"] for r in alt]
    # 3*2 + 1 = 7: a check with numbers only, and it is true
    if rels and all(r["o"] and set(r["o"]) == {"="} and not any(T.free(e) for e in r["e"]) for r in rels):
        try:
            with mp.workdps(DPS):
                if all(abs(ev(a, {}) - ev(b, {})) < mpf(10) ** -20 for r in rels for a, b in zip(r["e"], r["e"][1:])):
                    return True
        except (Unknown, Undefined, TypeError):
            pass
    # u = 2i - j + 3k: vectors written with i, j, k, which this checker reads as letters and a complex unit
    every = [e for q in stmts[: bad + 1] if q for alt in q["or"] for r in alt for e in r["e"]]
    if any(m == {"t": "const", "n": "i"} for e in every for m in T.walk(e)) and any(T.free(e) & {"j", "k"} for e in every):
        return True
    # integration by parts twice: u and dv get new values
    before = [r for q in stmts[: bad] if q for alt in q["or"] for r in alt]
    names = lambda rr: {(r["e"][0]["t"], r["e"][0].get("n")) for r in rr if r["o"] == ["="] and r["e"][0]["t"] in ("sym", "dvar", "diff")}  # noqa: E731
    again = {n for _, n in names(rels) & names(before)} & {"u", "v"}
    return bool(again) and any(T.has(e, "int") for r in before for e in r["e"])


def _not_eigenvalues(stmts, i):
    """A matrix was given and this line names values for lambda that are not all its eigenvalues."""
    s = stmts[i]
    if not s or not i:
        return False
    rels = [r for alt in s["or"] for r in alt]
    if not rels or not all(r["o"] == ["="] and r["e"][0].get("n") in ("lambda", "lambda_1", "lambda_2", "lambda_3") and not T.free(r["e"][1]) for r in rels):
        return False
    mats = [e for q in stmts[:i] if q for alt in q["or"] for r in alt for e in r["e"] if e["t"] == "mat"]
    if len(mats) != 1:
        return False
    try:
        import sympy as sp
        from .symbolic import to_sympy
        rows = mats[0]["r"]
        m = sp.Matrix([[to_sympy(c) for c in row] for row in rows])
        return any(sp.simplify((m - to_sympy(r["e"][1]) * sp.eye(m.rows)).det()) != 0 for r in rels)
    except Exception:  # not a matrix we can work out: nothing to say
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


def _other_convention(stmts, bad, run):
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
        data = json.loads(text)
        lines, options = (data, None) if isinstance(data, list) else (data["lines"], data)
        return json.dumps(check(lines, options=options), default=_plain)
    except (T.BadTree, KeyError, TypeError, ValueError, AttributeError, IndexError, RecursionError) as e:
        return json.dumps({"error": type(e).__name__})


def _plain(v):
    return str(v)


__all__ = ["check", "check_json", "Verdict"]
