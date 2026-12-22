"""Entry point: parsed lines in, verdicts out, both as plain data."""

from __future__ import annotations

import json

from . import tree as T
from .checker import Verdict, run, unsure
from .clock import attempt
from .explain import explain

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
    stmts = [_valid(q["stmt"]) if q.get("ok") else None for q in lines]
    verdicts, checker = run(stmts)
    bad = next((i for i, v in enumerate(verdicts) if v.status == "wrong"), None)
    if bad is not None and _other_reading(lines, stmts, bad):
        # some people would read the line in a way that makes it right: don't call it wrong
        verdicts[bad] = unsure("ambiguous")
        rest, _ = run(stmts[: bad] + [None] + stmts[bad + 1:])
        tail = rest[bad + 1:]
        verdicts = verdicts[: bad + 1] + tail
        bad = next((i for i, v in enumerate(verdicts) if v.status == "wrong"), None)
    out = []
    for i, v in enumerate(verdicts):
        d = v.d
        if v.status == "wrong" and explained:
            more = attempt(6, explain, d, stmts, i, checker, default={}) or {}
            for k, val in more.items():
                d.setdefault(k, val)
        out.append({k: val for k, val in d.items() if k not in ("pair", "family", "eq")})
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


def check_json(text):
    try:
        return json.dumps(check(json.loads(text)), default=_plain)
    except (T.BadTree, KeyError, TypeError, ValueError) as e:
        return json.dumps({"error": type(e).__name__})


def _plain(v):
    return str(v)


__all__ = ["check", "check_json", "Verdict"]
