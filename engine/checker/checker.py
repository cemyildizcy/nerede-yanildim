"""Judges a solution line by line. The rules are in docs/StepRules.md."""

from __future__ import annotations

import re
from fractions import Fraction

import sympy as sp
from mpmath import mp, mpf

from . import tree as T
from .calculus import clear_cache, derivative
from .clock import TimeUp, attempt, limit
from .compare import NICE, ROUGH, compare, environments, is_exact, rounded, show, to_mpf
from .evaluate import CONV, DNE, DPS, Mat, Undefined, Unknown, determinant, ev, is_inf, only_variable, same
from .rows import judge_rows, matrix_rows
from .solve import (
    Cand, candidates, linear_rows, map_statement, norm_polynomial, rel_truth, relations, statement_names,
    system_points, truth,
)
from .symbolic import symbol, to_sympy

CONSTANT_NAME = re.compile(r"^[CcKk](_\w+)?$")
PARAMETERS = set("abcdkmnpqrs")
STEP_SECONDS = 8


class Verdict:
    def __init__(self, status, code, **more):
        self.d = {"status": status, "code": code, **more}

    @property
    def status(self):
        return self.d["status"]


def right(code="same", **k):
    return Verdict("right", code, **k)


def wrong(code, **k):
    return Verdict("wrong", code, **k)


def unsure(code, **k):
    return Verdict("unsure", code, **k)


def given(code="problem", **k):
    return Verdict("given", code, **k)


def bare(stmt):
    """The single expression of a line without any relation, or None."""
    if len(stmt["or"]) == 1 and len(stmt["or"][0]) >= 1 and not stmt["or"][0][0]["o"]:
        return stmt["or"][0][0]["e"][0]
    return None


def is_condition(rel):
    return bool(rel["o"]) and all(o != "=" for o in rel["o"])


def has_indefinite(n):
    return any(m["t"] == "int" and not m["lo"] for m in T.walk(n))


SPECIAL = ("int", "lim", "sum", "diff", "bar", "mat", "dne", "conv", "prime")


class Checker:
    def __init__(self, lines):
        self.lines = lines                 # list of statements or None (unreadable)
        self.defs = {}                     # name -> (variable or None, body)
        self.dvdefs = {}                   # v -> dv/d(base) when only dv = ... is known
        self.assumptions = []
        self.seen = set()                  # names met so far
        self.prev = None                   # last trusted expression, as written
        self.prev_line = None
        self.origin = None                 # first expression of the chain
        self.rows = None                   # last trusted matrix of a row reduction
        self.eq = None                     # equation chain
        self.implicit = None
        self.side = None                   # right side of the definition on the line just before
        self.cases = []                    # lines that treat one branch of an equation
        self.gap = False                   # a line since the last trusted matrix could not be read
        self.solved = {}                   # A, B, ... of a decomposition, worked out by us
        self.squared = False
        self.ranges = None                 # an inequality being solved
        self.loosened = None
        self.keep_prime = False
        self._starts_with_expression = False
        self.primes = set()
        for s in lines:
            if s:
                for r in relations(s):
                    for e in r["e"]:
                        for m in T.walk(e):
                            if m["t"] == "prime":
                                self.primes.add(m["n"])
                                if m["x"]:
                                    self.primes.add(m["x"])
                            if m["t"] == "dvar":
                                self.primes.add(m["n"])
        readable = [i for i, s in enumerate(lines) if s]
        self.last = readable[-1] if readable else -1

    # ---- definitions ---------------------------------------------------------------

    def expand(self, n, depth=0):
        if depth > 12:
            raise Unknown("definitions")
        t = n["t"]
        f = lambda c: self.expand(c, depth + 1)  # noqa: E731
        if t == "sym" and n["n"] in self.defs:
            return f(self.defs[n["n"]][1])
        if t == "call":
            if n["n"] not in self.defs:
                raise Unknown("undefined " + n["n"])
            x, body = self.defs[n["n"]]
            return T.substitute(f(body), {x: f(n["at"])})
        if t == "prime":
            return self._prime(n, f)
        if t == "dvar":
            return self._differential(n["n"], f)
        if t == "int" and not n["lo"]:
            x = n["x"]
            if x in self.defs:
                g = f(self.defs[x][1])
                base = only_variable(g)
                return {**n, "a": T.mul(f(n["a"]), derivative(g, base)), "x": base}
            if x in self.dvdefs:
                base, d = self.dvdefs[x]
                return {**n, "a": T.mul(f(n["a"]), f(d)), "x": base}
            return {**n, "a": f(n["a"])}
        if t in ("int", "lim", "sum", "bar"):
            x = n.get("x") or (T.bar_var(n) if t == "bar" else None)
            hidden = self.defs.pop(x, None)
            try:
                a = f(n["a"])
            finally:
                if hidden is not None:
                    self.defs[x] = hidden
            out = {**n, "a": a, "x": x}
            for k in ("lo", "hi", "to"):
                if n.get(k):
                    out[k] = f(n[k])
            return out
        if t == "add" and any(c["t"] == "neg" and T.free(c) & {"I"} or T.free(c) & {"I"} for c in n["a"]) and "I" not in self.defs:
            size = next((len(m["r"]) for c in n["a"] for m in T.walk(f(c) if "I" not in T.free(c) else c) if m["t"] == "mat"), None)
            if size:
                one = {"t": "mat", "aug": None, "r": [[T.num(int(i == j)) for j in range(size)] for i in range(size)]}
                return T.rebuild(T.substitute(n, {"I": one}), f)
        return T.rebuild(n, f)

    def _prime(self, n, f):
        name = n["n"]
        if name in self.defs:
            x, body = self.defs[name]
            body = f(body)
            if x is None and n["x"] in self.defs and not n.get("at") and self.defs[n["x"]][0] is None:
                # x = x(t), y = y(t)
                other = f(self.defs[n["x"]][1])
                base = only_variable(T.add(body, other))
                out = body
                for _ in range(n["k"]):
                    out = T.div(derivative(out, base), derivative(other, base))
                return out
            x = x or (n["x"] if n["x"] in T.free(body) else None) or only_variable(body)
            if n["x"] and n["x"] != x:
                raise Unknown("inverse derivative")
            if self.keep_prime and not (n.get("at") and f(n["at"]) != T.sym(x)):
                return {"t": "diff", "a": body, "x": x, "k": n["k"]}
            d = derivative(body, x, n["k"])
            return T.substitute(d, {x: f(n["at"])}) if n.get("at") else d
        if name in self.dvdefs and n["k"] == 1:
            return f(self.dvdefs[name][1])
        raise Unknown("undefined " + name)

    def _differential(self, name, f):
        if name in self.defs:
            g = f(self.defs[name][1])
            base = only_variable(g)
            return T.mul(derivative(g, base), T.sym("d_" + base))
        if name in self.dvdefs:
            base, d = self.dvdefs[name]
            return T.mul(f(d), T.sym("d_" + base))
        return T.sym("d_" + name)

    # ---- the document ------------------------------------------------------------------

    def step(self, i):
        v = self._step(i)
        if v.status == "unsure":
            self.gap = True
        return v

    def _step(self, i):
        s = self.lines[i]
        first = self.prev is None and self.eq is None and self.rows is None and not self.defs and self.implicit is None
        if self.ranges is not None:
            return self._inequality(i, s)
        if s["or"] and all(is_condition(r) for r in relations(s)):
            nxt = next((q for q in self.lines[i + 1:] if q), None)
            if first and nxt is not None and (nxt["empty"] or all(is_condition(r) for r in relations(nxt))):
                return self._inequality(i, s)
            if first:
                self.assumptions.extend(relations(s))
                self._see(s)
                return given("assumption")
            return unsure("inequality")
        if any(m["t"] == "const" and m["n"] == "i" for r in relations(s) for e in r["e"] for m in T.walk(e)):
            return unsure("complex")
        # a condition written beside the step, x != 1, is not judged
        if s["or"] and len(s["or"]) == 1 and not self.eq:
            kept = [r for r in s["or"][0] if not is_condition(r)]
            if kept and len(kept) < len(s["or"][0]):
                s = {**s, "or": [kept]}
        v = self._judge(i, s, first)
        self.squared = self.squared or "squared" in v.d.get("notes", ())
        self._see(s)
        return v

    def _see(self, s):
        self.seen |= statement_names(s)
        for r in relations(s):
            for e in r["e"]:
                self.seen |= {m["n"] for m in T.walk(e) if m["t"] in ("prime", "call", "sym")}

    def _judge(self, i, s, first):
        e = bare(s)
        # row reduction
        if e is not None and len(s["or"][0]) == 1 and e["t"] == "mat" and s["lead"] != "=":
            if self.rows is not None:
                return self._row_step(i, s, e)
            if s["ops"] and self.prev is not None and self.prev["t"] == "mat":
                self.rows = self.prev
                return self._row_step(i, s, e)
            if s["lead"] == "~" and self.prev is not None:
                m = attempt(3, self._as_matrix, self.prev)
                if m is not None:
                    self.rows = m
                    return self._row_step(i, s, e)
            if self.eq and self.eq["names"]:
                return self._augmented(i, e)
        if s["ops"] or s["lead"] == "~":
            return unsure("row_no_matrix")

        if s["empty"]:
            return self._equation(i, s) if self.eq else self._from_rows(i, s)

        alts = s["or"]
        if len(alts) == 1 and all(r["o"] and set(r["o"]) == {"="} for r in alts[0]):
            got = self._definitions(i, alts[0], first)
            if got is not None:
                return got
        if e is not None and len(alts) == 1 and len(alts[0]) == 1:
            return self._expression(i, s, e, first)
        if any(not r["o"] for r in relations(s)):
            return unsure("mixed")

        if len(alts) == 1 and len(alts[0]) == 1:
            got = self._relation(i, s, alts[0][0], first)
            if got is not None:
                return got
        if self.eq is None and self.rows is not None:
            return self._from_rows(i, s)
        return self._equation(i, s)

    # ---- definitions and differentials ----------------------------------------------------

    def _definitions(self, i, rels, first):
        """u = x, dv = e^x dx, f(x) = ..., A = [..]. None when the line isn't made of definitions."""
        verdicts = []
        plan = []
        bounds = self._bounds(rels)
        if bounds is not None:
            return bounds
        for r in rels:
            left = r["e"][0]
            body = r["e"][1]
            name = left.get("n")
            if len(r["e"]) == 2 and not first and body["t"] == "sym" and left["t"] != "sym" and self._new_name(body["n"], left):
                # x^2 = t is t = x^2
                r = {"e": [body, left], "o": ["="]}
                left, body, name = body, left, body["n"]
                plan.append(("def", name, None, r))
                continue
            if self.solved and left["t"] == "sym" and name in self.solved or self.solved and not T.free(self._try_expand(left)) and T.free(left) & set(self.solved):
                plan.append(("known", name, None, r))
                continue
            if self._inverse(left, body):
                plan.append(("known", name, None, r))
                continue
            if left["t"] == "call" and name not in self.defs and left["at"]["t"] == "sym":
                plan.append(("def", name, left["at"]["n"], r))
            elif left["t"] == "dvar" or any(m["t"] == "dvar" for e in r["e"] for m in T.walk(e)):
                plan.append(("dvar", name, None, r))
            elif left["t"] == "sym" and name in self.dvdefs and name not in self.defs:
                plan.append(("anti", name, None, r))
            elif left["t"] == "sym" and name not in self.defs and name not in T.free(body) and self._defines(i, name, body, first, len(rels)):
                plan.append(("def", name, None, r))
            else:
                return None
        # differentials are read before the functions that need them
        plan.sort(key=lambda p: {"def": 0, "dvar": 1, "anti": 2, "known": 3}[p[0]])
        for kind, name, var, r in plan:
            if kind == "known":
                verdicts.append(self._known(i, r))
                continue
            if kind == "def" and not first and body_is_number(r["e"][1]) and self.origin is not None and self.origin["t"] != "mat" and len(r["e"]) == 2:
                # A = 1 out of nowhere: remembered, but nothing vouches for it
                self.defs[name] = (var, r["e"][1])
                verdicts.append(unsure("new_symbol"))
                continue
            if kind == "def":
                self.defs[name] = (var, r["e"][1])
                v = given("definition") if len(r["e"]) == 2 else self._chain(i, r["e"][1:], None)
                if self.origin is None:
                    self.origin = r["e"][1]
                    self.prev, self.prev_line = r["e"][-1], i
                else:
                    self.side = r["e"][-1]
                if first and v.status == "given":
                    v = given("problem")
                verdicts.append(v)
            elif kind == "dvar":
                verdicts.append(self._differential_line(i, r))
            else:
                verdicts.append(self._antiderivative_line(name, r))
        return _worst(verdicts)

    def _try_expand(self, n):
        try:
            return self.expand(n)
        except (Unknown, Undefined):
            return n

    def _known(self, i, r):
        """Checks a line whose letters all have a value already; the domain may differ."""
        points = 0
        for a, b in zip(r["e"], r["e"][1:]):
            try:
                p, q = self.expand(a), self.expand(b)
            except (Unknown, Undefined):
                return unsure("new_symbol")
            only, positive = self._range(T.free(p) | T.free(q))
            res = compare(p, q, self.assumptions, only, positive, strict_domain=False)
            if res.kind == "differs":
                return wrong("differs", proof=self._value_proof(res), pair=(p, q), env=res.env)
            if res.kind != "same":
                return unsure("unknown")
            points += res.points
        return right("same", points=points, notes=[])

    def _inverse(self, left, body):
        """x = u^2 after u = sqrt(x)"""
        if left["t"] != "sym" or left["n"] in self.defs:
            return False
        used = T.free(body) & set(self.defs)
        return bool(used) and T.free(body) <= set(self.defs) and all(left["n"] in T.free(self._try_expand(self.defs[n][1])) for n in used)

    def _new_name(self, name, left):
        if name in self.seen or name in self.defs or name in T.free(left) or not T.free(left):
            return False
        if self.eq:
            return bool(T.free(left) & self.eq["names"]) and name not in PARAMETERS
        return self.origin is not None and bool(T.free(left) & (self._letters_of_origin() | {m["x"] for m in T.walk(self.origin) if m["t"] in ("int", "lim")}))

    def _bounds(self, rels):
        """x = 0 => u = 0, or u(0) = 0, after u = x^2"""
        pairs = []
        if len(rels) == 1 and rels[0]["e"][0]["t"] == "call" and rels[0]["e"][0]["n"] in "uvwt" and rels[0]["e"][0]["n"] in self.defs and self.defs[rels[0]["e"][0]["n"]][0] is None:
            r = rels[0]
            if len(r["e"]) == 2:
                pairs = [(r["e"][0]["n"], r["e"][0]["at"], r["e"][1])]
        elif len(rels) == 2 and all(len(r["e"]) == 2 and r["e"][0]["t"] == "sym" and not T.free(r["e"][1]) and not T.has(r["e"][1], *SPECIAL) for r in rels):
            (a, b) = rels
            for x, u in ((a, b), (b, a)):
                n = u["e"][0]["n"]
                if n in self.solved and x["e"][0]["n"] in self._letters_of_origin():
                    return self._known(-1, u)  # x = 0 => A = -1
                if n in self.defs and x["e"][0]["n"] in T.free(self._try_expand(self.defs[n][1])):
                    pairs = [(n, x["e"][1], u["e"][1])]
                    break
        if not pairs:
            return None
        n, at, value = pairs[0]
        try:
            body = self.expand(self.defs[n][1])
            x = only_variable(body)
            want = T.substitute(body, {x: at})
            res = compare(want, value, self.assumptions)
        except (Unknown, Undefined):
            return unsure("unknown")
        if res.kind == "same":
            return right("bounds", points=1, notes=[])
        if res.kind == "differs":
            return wrong("differs", proof=self._value_proof(res), pair=(want, value))
        return unsure("unknown")

    def _defines(self, i, name, body, first, count):
        if self.rows is not None and body["t"] != "mat" and not T.free(body):
            return False  # x = 1 read off a reduced matrix
        if name in self.seen:
            if self.eq or first or name in T.free(self.origin or T.num(0)) and not self._integrates(name):
                return self.eq is None and not first and bool(self.defs) and name in set().union(*(T.free(b) for _, b in self.defs.values())) and name not in self.defs
            if self._integrates(name):
                return bool(T.free(body)) and not T.free(body) & self.seen
            return any(name in T.free(b) for _, b in self.defs.values())
        if any(m["t"] == "mat" for m in T.walk(body)):
            return True
        if first:
            if name in self.primes:
                return True
            if any(len(r["e"]) > 1 and r["e"][0]["t"] == "sym" and r["e"][0]["n"] in T.free(body) for q in self.lines[i + 1:] if q for r in relations(q)):
                return False  # a formula solved for another letter
            if name in ("I", "J", "S", "L", "V", "P", "M", "N", "D", "T", "Q", "K") and (T.free(body) or T.has(body, *SPECIAL)):
                return True
            if T.has(body, "int", "lim", "bar", "diff"):
                return True
            later = [s for s in self.lines[i + 1:] if s]
            uses = [r for s in later for r in relations(s)]
            # y = ... , y = ... : rewriting one function
            return bool(uses) and count == 1 and bool(T.free(body)) and all(
                len(r["e"]) >= 2 and r["e"][0] == T.sym(name) and name not in set().union(*(T.free(e) for e in r["e"][1:])) for r in uses
            ) and not self._solved_line(self.lines[self.last])
        if self.eq:
            if re.match(r"^(Delta|D)$", name):
                return False
            # t = x^2 : a new unknown for something that contains the old one
            return bool(T.free(body) & self.eq["names"]) and name not in self.eq["names"]
        return True

    def _integrates(self, name):
        """x = sin t renames the variable of the integral."""
        return self.origin is not None and any(m["t"] == "int" and m["x"] == name for m in T.walk(self.origin))

    def _solved_line(self, s):
        return all(len(alt) == 1 and len(alt[0]["e"]) == 2 and not T.free(alt[0]["e"][1]) for alt in s["or"])

    def _differential_line(self, i, r):
        left, body = r["e"][0], r["e"][1]
        ds = [m["n"] for e in r["e"] for m in T.walk(e) if m["t"] == "dvar"]
        bases = set()
        for n, (_, d) in self.defs.items():
            if d["t"] != "mat":
                bases |= T.free(self._try_expand(d))
        inner = [m["n"] for m in T.walk(body) if m["t"] == "dvar"]
        if left["t"] == "dvar" and left["n"] not in self.defs and left["n"] not in self.dvdefs and left["n"] not in bases:
            if len(inner) != 1 or left["n"] == inner[0] or len(r["e"]) != 2:
                return unsure("differential")
            self.dvdefs[left["n"]] = (inner[0], _drop_dvar(body))
            return given("definition")
        if not all(d in self.defs or d in self.dvdefs or d in bases for d in ds) or not set(ds) & (set(self.defs) | set(self.dvdefs)):
            return unsure("differential")
        v = self._known(i, r)
        if v.status == "right":
            v.d["code"] = "differential"
        if v.status == "wrong" and left["t"] == "dvar" and left["n"] in self.defs and len(r["e"]) == 2:
            g = self._try_expand(self.defs[left["n"]][1])
            try:
                x = only_variable(g)
                slope, other = derivative(g, x), v.d["pair"][1]
                for q in NICE[:9]:
                    env = {x: to_mpf(q), "d_" + x: mpf(1)}
                    p, w = ev(slope, env), ev(other, env)
                    if same(p, w) is False:
                        v.d["proof"] = {"type": "differential", "u": left["n"], "x": x, "body": self.defs[left["n"]][1], "slope": slope, "at": [{"name": x, "value": show(q)}], "left": show(p), "right": show(w)}
                        break
            except (Unknown, Undefined):
                pass
        return v

    def _antiderivative_line(self, name, r):
        base, d = self.dvdefs[name]
        body = r["e"][1]
        self.defs[name] = (None, body)
        try:
            a, b = self.expand(d), derivative(self.expand(body), base)
        except (Unknown, Undefined):
            return unsure("unknown")
        res = compare(a, b, self.assumptions)
        if res.kind == "same":
            return right("antiderivative")
        if res.kind == "differs":
            del self.defs[name]
            return wrong("antiderivative", proof=self._derivative_proof(res, b), pair=(a, b), env=res.env, answer=(d, body, base))
        return unsure("unknown")

    # ---- expressions ---------------------------------------------------------------------------

    def _expression(self, i, s, e, first):
        if first or (self.prev is None and not self.eq and not self.implicit):
            self.prev, self.prev_line, self.origin = e, i, e
            self._starts_with_expression = True
            if e["t"] == "mat":
                self.rows = e if self._row_document(i) else None
            return given()
        if self.eq and s["lead"] == "=" and self.eq["tail"] is not None:
            # x = 4/2
            #   = 2
            rel = {"e": [self.eq["tail"], e], "o": ["="]}
            return self._equation(i, {**s, "lead": None, "or": [[rel]]})
        if self.prev is None or self.eq and s["lead"] != "=":
            return unsure("expression_in_equation")
        return self._chain(i, [e], self.prev)

    def _row_document(self, i):
        rest = [s for s in self.lines[i + 1:] if s]
        return bool(rest) and rest[0]["lead"] != "=" and bare(rest[0]) is not None and bare(rest[0])["t"] == "mat"

    def _chain(self, i, segments, prev):
        """Every segment must equal the one before it. Trusts the last segment afterwards."""
        if self.side is not None and prev is self.prev:
            side, self.side = self.side, None
            keep = self.prev, self.prev_line
            main = self._chain(i, segments, keep[0])
            if main.status == "right":
                return main
            v = self._chain(i, segments, side)
            self.prev, self.prev_line = keep
            if v.status == "right" and not (T.has(segments[0], "int") and self.origin is not None and T.has(self.origin, "int")):
                # it goes on from the definition just above, or it is a slip in the main line: we can't know
                return unsure("side")
            return main
        notes, evidence = set(), []
        for k, b in enumerate(segments):
            if prev is None:
                prev = b
                continue
            v = self._pair(i, prev, b, k == len(segments) - 1)
            if v.status != "right":
                v.d["segment"] = k
                if v.status == "unsure" and k + 1 < len(segments):
                    # keep going: a later segment may still be comparable with the last good one
                    rest = [self._pair(i, prev, c, n == len(segments) - 1) for n, c in enumerate(segments[k + 1:], k + 1)]
                    for n, r in enumerate(rest):
                        if r.status == "wrong":
                            r.d["segment"] = k + 1 + n
                            return r
                    good = [c for c, r in zip(segments[k + 1:], rest) if r.status == "right"]
                    if good:
                        self.prev, self.prev_line = good[-1], i
                return v
            notes |= set(v.d.get("notes", ()))
            evidence.append(v.d.get("points", 0))
            prev = b
        self.prev, self.prev_line = prev, i
        self.eq = None if self.eq and self.eq.get("soft") else self.eq
        return right("same", notes=sorted(notes), points=min(evidence) if evidence else 0)

    def _identity(self, i, segments, code="same"):
        """L = R has to hold for every value of the letters."""
        out = None
        for a, b in zip(segments, segments[1:]):
            v = self._pair(i, a, b, False)
            if v.status != "right":
                return v
            out = v
        out.d["code"] = code
        return out

    def _constants(self):
        base = T.free(self.origin) if self.origin else set()
        return lambda name: bool(CONSTANT_NAME.match(name)) and name not in base

    def _pair(self, i, raw_a, raw_b, last_segment):
        try:
            a, b = self.expand(raw_a), self.expand(raw_b)
        except Unknown as u:
            return unsure("new_symbol" if "undefined" in str(u) else "unknown")
        except Undefined:
            return unsure("unknown")
        family = has_indefinite(a) or has_indefinite(b) or (self.origin is not None and self._origin_is_family())
        if family:
            return self._family(i, raw_a, raw_b, a, b, last_segment)
        fa, fb = T.free(a), T.free(b)
        only, positive = self._range(fa | fb)
        known = self._letters_of_origin() | fa
        fresh = fb - known
        if self._matrix_unknown(raw_a, raw_b):
            return unsure("new_symbol")
        if (fb - fa) and not fa and raw_a["t"] != "sym":
            bound = {m["x"] for m in T.walk(raw_a) if m["t"] in ("lim", "int") and m.get("x")}
            if fb & bound:
                lims = [m for m in T.walk(a) if m["t"] == "lim"]
                return unsure("limit_sign_missing" if lims else "bounds_missing")
        if fresh and not all(self._constants()(n) for n in fresh):
            return unsure("new_symbol", name=sorted(fresh)[0])
        res = compare(a, b, self.assumptions, only, positive)
        v = self._from_result(res, a, b, raw_a, raw_b)
        if v.status == "wrong" and T.has(raw_a, "prime"):
            # the unworked derivative shows which rule was broken
            self.keep_prime = True
            try:
                v.d["source"] = self.expand(raw_a)
            except (Unknown, Undefined):
                pass
            finally:
                self.keep_prime = False
        return v

    def _letters_of_origin(self):
        try:
            return T.free(self.expand(self.origin)) if self.origin else set()
        except (Unknown, Undefined):
            return set()

    def _matrix_unknown(self, a, b):
        """A X = b with X never defined is an equation for X, not a claim."""
        if not (T.has(a, "mat") or T.has(b, "mat") or any(self.defs.get(n, (0, T.num(0)))[1]["t"] == "mat" for n in T.free(a) | T.free(b))):
            return False
        return any(n[0].isupper() and n != "I" and n not in self.defs for n in T.free(a) | T.free(b))

    def _origin_is_family(self):
        try:
            return has_indefinite(self.expand(self.origin))
        except (Unknown, Undefined):
            return False

    def _range(self, names):
        """x = sin t is only used where t runs over the principal branch."""
        for name, (var, body) in self.defs.items():
            if var is None and body["t"] != "mat" and any(m["t"] == "fn" and m["n"] in ("sin", "cos", "tan", "sec", "cot", "csc") for m in T.walk(body)):
                inner = T.free(body)
                if len(inner) == 1 and name in ("x", "u", "y") and inner & {"t", "theta", "u", "s", "alpha", "phi"}:
                    v = next(iter(inner))
                    if v in names:
                        return (v, "0.02", "1.55"), ()
        return None, ()

    def _from_result(self, res, a, b, raw_a, raw_b):
        if res.kind == "same":
            notes = {"extends"} & res.notes
            v = right("same", points=res.points, notes=sorted(notes))
            if raw_a["t"] == "int" and raw_a["lo"] and raw_b["t"] == "bar":
                return self._check_bar(raw_a, raw_b, a, b, v)
            return v
        if res.kind == "differs":
            if isinstance(res.b, Mat) and not isinstance(res.a, Mat) or isinstance(res.a, Mat) and not isinstance(res.b, Mat):
                return unsure("shape")
            if res.why == "shape":
                return wrong("shape", proof={"type": "shape"}, pair=(a, b))
            if res.b is CONV and a["t"] == "sum":
                from .series import partial_sums
                return wrong("differs", proof={"type": "series", "sums": partial_sums(a)}, pair=(a, b), env=res.env, kind="diverges")
            return wrong("differs", proof=self._value_proof(res), pair=(a, b), env=res.env)
        if res.kind == "shrinks":
            if res.why == "log" and any(m["t"] == "fn" and m["n"] in ("ln", "log") and m["a"][0]["t"] in ("mul", "div") for m in T.walk(a)):
                return unsure("log_split")
            return wrong("domain", proof={"type": "domain", "at": self._at(res.env), "left": show(res.a), "part": res.part, "why": res.why}, pair=(a, b), env=res.env)
        code = {"rounded": "rounded", "indeterminate": "indeterminate", "shape": "shape"}.get(res.why, "unknown")
        # limits and integrals that our own arithmetic can't settle
        if code == "unknown" and not (T.free(a) | T.free(b)):
            va, vb = attempt(4, _exact, a), attempt(3, _exact, b)
            if va is not None and vb is not None and _sym_equal(va, vb):
                return right("same", points=0, notes=[], exact=True)
        return unsure(code)

    def _check_bar(self, raw_a, raw_b, a, b, v):
        """[F]_a^b has the right value; F must also be an antiderivative, otherwise it's luck."""
        try:
            x = b["x"]
            f, g = a["a"], derivative(b["a"], x)
            if a["x"] != x:
                return v
            if compare(f, g, self.assumptions).kind == "differs" and same(ev(a["lo"], {}), ev(b["lo"], {})):
                return unsure("coincidence")
        except (Unknown, Undefined):
            pass
        return v

    # ---- indefinite integrals ---------------------------------------------------------------------

    def _family(self, i, raw_a, raw_b, a, b, last_segment):
        xs = [m["x"] for m in T.walk(a) if m["t"] == "int" and not m["lo"]] or [m["x"] for m in T.walk(b) if m["t"] == "int" and not m["lo"]]
        if not xs:
            origin = self.expand(self.origin)
            xs = [m["x"] for m in T.walk(origin) if m["t"] == "int" and not m["lo"]]
        x = xs[0]
        is_const = self._constants()
        known = T.free(a) | {x} | self._letters_of_origin()
        fresh = {n for n in T.free(b) - known if not is_const(n)}
        if fresh:
            return unsure("new_symbol", name=sorted(fresh)[0])
        if any(m["t"] == "int" and not m["lo"] and m["x"] != x for m in [*T.walk(a), *T.walk(b)]):
            return unsure("new_symbol")
        try:
            da, db = derivative(a, x), derivative(b, x)
        except (Unknown, Undefined):
            return unsure("unknown")
        if has_indefinite(da) or has_indefinite(db):
            return unsure("unknown")
        only, _ = self._range(T.free(da) | T.free(db))
        res = compare(da, db, self.assumptions, only)
        if res.kind == "differs":
            return wrong("derivative", proof=self._derivative_proof(res, db), pair=(da, db), family=(a, b), env=res.env)
        if res.kind == "shrinks":
            return wrong("derivative_domain", proof={"type": "domain", "at": self._at(res.env), "left": show(res.a), "part": res.part, "why": res.why}, pair=(da, db), family=(a, b))
        if res.kind != "same":
            return unsure("unknown")
        gap = self._log_gap(da, b, x, only)
        if gap is not None:
            return gap
        v = right("antiderivative", points=res.points, notes=[])
        no_constant = not has_indefinite(raw_b) and not any(is_const(n) for n in T.free(b))
        if no_constant and last_segment and self._origin_is_family() and x in T.free(b) | {x}:
            if i == self.last and has_indefinite(self.expand(self.origin)) and self.origin["t"] in ("int", "add", "mul", "neg", "div", "sym"):
                return wrong("constant", proof={"type": "constant"}, pair=(a, b))
            v.d["notes"] = ["constant_later"]
        return v

    def _log_gap(self, da, b, x, only):
        """ln(u) in an antiderivative where the integrand also lives at u < 0: the absolute value is missing."""
        logs = [m for m in T.walk(b) if m["t"] == "fn" and m["n"] in ("ln", "log") and x in T.free(m)]
        if not logs:
            return None

        def fixed(n):
            n = T.rebuild(n, fixed)
            if n["t"] == "fn" and n["n"] in ("ln", "log") and n["a"][0]["t"] != "fn" or n["t"] == "fn" and n["n"] == "ln" and n["a"][0].get("n") != "abs":
                return {**n, "a": [T.fn("abs", n["a"][0]), *n["a"][1:]]}
            return n
        names = T.free(da) | T.free(b)
        for env, _ in environments(names, self.assumptions, only):
            p = {k: to_mpf(v) for k, v in env.items()}
            for h in (0, mpf("0.00071"), mpf("-0.00071")):
                q = {**p, x: p[x] + h} if x in p else p
                try:
                    va = ev(da, q)
                except (Undefined, Unknown):
                    break
                try:
                    ev(b, q)
                    break
                except Unknown:
                    break
                except Undefined as u:
                    if u.why != "log":
                        break
                    part = u.part
                try:
                    ev(fixed(b), q)
                except (Undefined, Unknown):
                    break
                if h == 0:
                    first = (env, va, part)
            else:
                env, va, part = first
                return wrong("absolute_value", proof={"type": "domain", "at": self._at(env), "left": show(va), "part": part, "why": "log"}, pair=(da, b), env=env, fix=fixed(b))
        return None

    # ---- lines with an equals sign -------------------------------------------------------------------

    def _relation(self, i, s, r, first):
        """An identity (derivative, integral, ...) or None when the line is an equation to be solved."""
        segs = r["e"]
        if set(r["o"]) != {"="}:
            return None
        split = self._decomposition(segs)
        if split is not None:
            return split
        if len(segs) > 2 and not first and not self.eq and T.free(segs[0]) | {m["n"] for m in T.walk(segs[0]) if m["t"] in ("prime", "call")} and not T.free(segs[-1]) and not T.has(segs[-1], *SPECIAL) and self._varies(segs[-2]):
            # f'(x) = 2x - 4 = 0 : a claim and then the equation to solve
            v = self._relation(i, {**s, "or": [[{"e": segs[:-1], "o": r["o"][:-1]}]]}, {"e": segs[:-1], "o": r["o"][:-1]}, first)
            if v is None or v.status not in ("right", "given"):
                return v if v is not None else unsure("unknown")
            self.eq = None
            self._equation(i, {**s, "or": [[{"e": segs[-2:], "o": ["="]}]]})
            return v
        special = any(T.has(e, *SPECIAL) or any(m["t"] == "fn" and m["n"] == "det" for m in T.walk(e)) for e in segs)
        names = {m["n"] for e in segs for m in T.walk(e) if m["t"] in ("sym", "call", "prime")}
        defined = names & set(self.defs)
        nxt = next((q for q in self.lines[i + 1:] if q), None)
        primes = {m["n"] for e in segs for m in T.walk(e) if m["t"] == "prime"}
        if self.implicit or (primes and not primes <= set(self.defs)):
            return self._implicit_step(i, r)
        if first:
            asks = self._unknown_in(segs)
            free = set().union(*(T.free(e) for e in segs))
            claim = special or not free or (nxt is not None and nxt["lead"] == "=" and segs[0]["t"] != "sym")
            if claim and not asks:
                self.prev, self.prev_line, self.origin = segs[0], i, segs[0]
                return self._chain(i, segs[1:], segs[0])
            if asks and any(T.has(e, "diff") or has_indefinite(e) for e in segs):
                self.prev, self.prev_line, self.origin = segs[0], i, segs[0]
                return unsure("claim_or_question")
            if not special and len(segs) == 2 and compare(segs[0], segs[1], self.assumptions).kind == "same":
                # true for every value: a rewriting, not an equation to solve
                self.prev, self.prev_line, self.origin = segs[-1], i, segs[0]
                return right("same", points=14, notes=[])
            return None
        if self.eq and (segs[0]["t"] == "sym" and segs[0]["n"].split("_")[0] in self.eq["names"] or not (special or defined - self.eq["aliases"])):
            return None
        if self._other_line(segs, defined):
            return unsure("unrelated")
        if defined and len(segs) == 2 and self._is_question(segs, defined):
            return None
        if len(segs) == 2 and segs[0]["t"] == "prime" and not segs[0].get("at") or len(segs) == 2 and segs[0]["t"] == "prime" and T.free(segs[0]["at"]):
            if not T.free(segs[1]) and self._varies(segs[0]):
                return unsure("claim_or_question")
        if self.prev is None and not defined and not special:
            return None
        if not special and not defined and self.prev is not None and not self.eq:
            if T.free(segs[0]) and not T.free(segs[-1]):
                # p(x) = 0 after p(x): a claim only when p(x) is really a constant
                same_everywhere = compare(self.expand(segs[0]), segs[-1], self.assumptions)
                if same_everywhere.kind != "same" and self._varies(segs[0]):
                    self.prev = None
                    return None
            # A = B between expressions: either continues the chain (first side repeats an earlier line) or is a side remark
            v0 = self._pair(i, self.prev, segs[0], False)
            if v0.status == "right":
                return self._chain(i, segs[1:], segs[0])
            v = self._identity(i, segs)
            if v.status == "right":
                return right("side_fact", points=v.d.get("points", 0), notes=[])
            if v.status == "wrong" and set().union(*(T.free(e) for e in segs)):
                return unsure("unrelated")
            return v
        if len(segs) >= 2 and segs[0]["t"] == "sym" and segs[0]["n"] in self.defs:
            pass
        keep = self.prev, self.prev_line
        v = self._chain(i, segs[1:], segs[0])
        if self._starts_with_expression and keep[0] is not None and (v.status != "right" or self._pair(i, keep[0], segs[0], False).status != "right"):
            # a calculation beside the main line: the main line stays where it was
            self.prev, self.prev_line = keep
        return v

    def _other_line(self, segs, defined):
        """y = x^2 and later y - 4 = 4(x - 2): the equation of a tangent, not a claim about y."""
        plain = [n for n in defined if self.defs[n][0] is None and self.defs[n][1]["t"] != "mat"]
        if len(segs) != 2 or len(plain) != 1 or any(T.has(e, *SPECIAL) or T.has(e, "call", "dvar", "fn") for e in segs):
            return False
        n = plain[0]
        try:
            body = self.expand(self.defs[n][1])
            x = only_variable(body)
            f = T.sub(*segs)
            flat = all(T.free(derivative(f, v)) & {x, n} == set() for v in (x, n))
            return flat and bool(T.free(derivative(body, x)) & {x}) and x in T.free(f)
        except (Unknown, Undefined):
            return False

    def _decomposition(self, segs):
        """N/(x(x+1)) = A/x + B/(x+1): we work out A and B ourselves and test later lines with them."""
        if len(segs) != 2:
            return None
        names = {n for n in T.free(segs[1]) if re.match(r"^[A-F](_\d)?$", n) and n not in self.defs and n not in T.free(segs[0])}
        others = (T.free(segs[0]) | T.free(segs[1])) - names
        if not names or names & self.seen or len(others) != 1 or self.eq or T.has(segs[0], *SPECIAL) or T.has(segs[1], *SPECIAL):
            return None
        got = attempt(3, _unknown_constants, segs[0], segs[1], next(iter(others)), sorted(names))
        if not got:
            return unsure("new_symbol")
        for n, v in got.items():
            self.defs[n] = (None, v)
            self.solved[n] = v
        return right("decomposition", points=0, notes=[])

    def _varies(self, n):
        """Takes at least two different values."""
        try:
            n = self.expand(n)
        except (Unknown, Undefined):
            return False
        vals = []
        for env, _ in environments(T.free(n), self.assumptions):
            try:
                vals.append(ev(n, {k: to_mpf(v) for k, v in env.items()}))
            except (Undefined, Unknown):
                continue
            if len(vals) > 1 and same(vals[0], vals[-1]) is False:
                return True
        return False

    def _unknown_in(self, segs):
        """det([x, 1; 2, 3]) = 5 or int_0^a x dx = 8 asks for a letter; lim ... = 3 doesn't."""
        return bool(T.free(segs[0])) and not T.free(segs[-1]) and not T.has(segs[-1], "dne") and self._varies(segs[0])

    def _is_question(self, segs, defined):
        """f'(x) = 0 starts an equation; f'(x) = 2x is a claim."""
        if T.rational(segs[1]) != 0 and not (segs[0]["t"] in ("call", "sym", "fn") and not T.free(segs[1]) and not T.has(segs[1], *SPECIAL)):
            return False
        try:
            left = self.expand(segs[0])
        except (Unknown, Undefined):
            return False
        return bool(T.free(left))

    # ---- implicit differentiation ------------------------------------------------------------------------

    def _implicit_step(self, i, r):
        if self.implicit is None:
            src = self.eq["orig"] if self.eq else None
            if src is None or len(src["or"]) != 1 or len(src["or"][0]) != 1:
                return unsure("new_symbol")
            self.implicit = src["or"][0][0]
        rel = self.implicit
        F = T.sub(rel["e"][0], rel["e"][1])
        if not {"x", "y"} <= T.free(F) or T.free(F) - {"x", "y"}:
            return unsure("implicit")
        slope = T.neg(T.div(derivative(F, "x"), derivative(F, "y")))
        second = None

        def inline(n):
            nonlocal second
            if n["t"] == "prime":
                if n["n"] != "y" or n.get("at") or n["k"] > 2:
                    raise Unknown("prime")
                if n["k"] == 1:
                    return slope
                if second is None:
                    second = T.add(derivative(slope, "x"), T.mul(derivative(slope, "y"), slope))
                return second
            if n["t"] == "diff":
                a = inline(n["a"])
                if n["k"] != 1 or n["x"] not in (None, "x"):
                    raise Unknown("prime")
                return T.add(derivative(a, "x"), T.mul(derivative(a, "y"), slope))
            if n["t"] == "dvar":
                return T.sym("d_x") if n["n"] == "x" else T.mul(slope, T.sym("d_x")) if n["n"] == "y" else n
            return T.rebuild(n, inline)
        try:
            segs = [inline(e) for e in r["e"]]
        except Unknown:
            return unsure("implicit")
        good, bad = 0, []
        for q in NICE + ROUGH:
            x0 = to_mpf(q)
            for c in candidates({"or": [[{"e": [T.substitute(F, {"x": _const(q)}), T.num(0)], "o": ["="]}]], "empty": False}, "y", quick=True)[0][:2]:
                env = {"x": x0, "y": c.value, "d_x": mpf(1)}
                try:
                    vals = [ev(e, env) for e in segs]
                except (Undefined, Unknown):
                    continue
                for a, b in zip(vals, vals[1:]):
                    t = same(a, b)
                    if t is False:
                        try:
                            m = ev(slope, env)
                        except (Undefined, Unknown):
                            continue
                        bad.append((sum(len(show(v)) if is_exact(v) else 30 for v in (c.value, m, a, b)), q, c.value, m, a, b))
                    if t:
                        good += 1
            if good >= 10 or len(bad) >= 12:
                break
        if bad:
            _, q, y0, m, a, b = min(bad, key=lambda k: k[0])
            at = [{"name": "x", "value": show(q)}, {"name": "y", "value": show(y0)}, {"name": "y'", "value": show(m)}]
            return wrong("implicit", proof={"type": "values", "at": at, "left": show(a), "right": show(b), "sides": True}, pair=None)
        return right("same", points=good, notes=[]) if good >= 4 else unsure("implicit")

    # ---- equations -------------------------------------------------------------------------------------------

    def _equation(self, i, s):
        try:
            stmt = _entries(map_statement(s, self.expand))
        except (Unknown, Undefined):
            return unsure("new_symbol")
        if self.eq is None:
            names = statement_names(stmt)
            if s["empty"]:
                return unsure("unknown")
            self.eq = {"orig": stmt, "raw": s, "prev": stmt, "trusted": [stmt], "names": names, "tail": self._tail(s), "soft": self.origin is not None, "aliases": set(), "line": i, "lines": [i], "open": len(relations(stmt)) == 1}
            return given("problem" if self.origin is None else "question")
        eq = self.eq
        stmt = self._aliases(stmt)
        got = self._discriminant(s, stmt)
        if got is not None:
            return got
        if self._join(stmt):
            return unsure("system_lines")
        extra = statement_names(stmt) - eq["names"]
        integers = set()
        if extra:
            periodic = any(m["t"] == "fn" and m["n"] in ("sin", "cos", "tan", "cot") for r in relations(eq["orig"]) for e in r["e"] for m in T.walk(e))
            if periodic and extra <= {"k", "n", "m"}:
                integers = extra
            else:
                return unsure("new_symbol", name=sorted(extra)[0])
        if integers:
            stmt = _spread(stmt, integers)
        self.loosened = None
        v = self._judge_equation(i, s, stmt, integers)
        if v.status == "right" and v.d["code"] == "case":
            return v
        if v.status == "right":
            stmt = self.loosened or stmt
            eq["open"] = False
            eq["prev"] = stmt
            eq["lines"].append(i)
            eq["trusted"].append(stmt)
            eq["tail"] = self._tail(s)
        return v

    def _tail(self, s):
        if len(s["or"]) == 1 and len(s["or"][0]) == 1:
            return s["or"][0][0]["e"][0]
        return None

    def _aliases(self, stmt):
        """x_1 = 2, x_2 = 3 are values of x."""
        names = self.eq["names"]
        table = {}
        for n in statement_names(stmt) - names:
            base = n.split("_")[0]
            if "_" in n and base in names:
                table[n] = T.sym(base)
        if not table:
            return stmt
        out = map_statement(stmt, lambda e: T.substitute(e, table))
        if len(out["or"]) == 1 and len(out["or"][0]) > 1 and len(table) > 1:
            out = {**out, "or": [[r] for r in out["or"][0]]}
        return out

    def _discriminant(self, s, stmt):
        r = relations(s)
        if len(r) != 1 or r[0]["e"][0]["t"] != "sym" or r[0]["e"][0]["n"] not in ("Delta", "D") or r[0]["e"][0]["n"] in self.eq["names"]:
            return None
        unknown = sorted(self.eq["names"] - PARAMETERS) or sorted(self.eq["names"])
        if len(unknown) != 1:
            return unsure("new_symbol")
        X = unknown[0]
        params = self.eq["names"] - {X}
        segs = [e for e in r[0]["e"][1:] if T.free(e) <= params]
        if not segs:
            return given("definition")
        if params:
            return self._discriminant_letters(segs, X)
        for q in reversed(self.eq["trusted"]):
            rel = relations(q)
            if len(rel) != 1:
                continue
            p = attempt(2, norm_polynomial, T.sub(rel[0]["e"][0], rel[0]["e"][1]), X)
            if p is None or p[1] or p[0].degree() != 2:
                continue
            a, b, c = p[0].all_coeffs()
            d = b * b - 4 * a * c
            for e in segs:
                v = attempt(2, to_sympy, e)
                if v is None:
                    return unsure("unknown")
                if sp.simplify(v - d) != 0:
                    ratio = sp.simplify(v / d) if d != 0 else None
                    if ratio is not None and ratio.is_positive and ratio.is_rational and sp.sqrt(ratio).is_rational:
                        return unsure("unknown")
                    return wrong("discriminant", proof={"type": "discriminant", "a": sp.latex(a), "b": sp.latex(b), "c": sp.latex(c), "value": sp.latex(d), "got": sp.latex(v)}, kind="discriminant")
            return right("discriminant", points=0, notes=[])
        return unsure("unknown")

    def _discriminant_letters(self, segs, x):
        """m x^2 + 2x + 1 = 0 has the discriminant 4 - 4m"""
        rel = relations(self.eq["orig"])
        if len(rel) != 1:
            return unsure("unknown")
        p = attempt(2, lambda: sp.Poly(sp.expand(sp.fraction(sp.together(to_sympy(T.sub(*rel[0]["e"][:2]))))[0]), symbol(x)))
        if p is None or p.degree() != 2:
            return unsure("unknown")
        a, b, c = p.all_coeffs()
        d = sp.expand(b * b - 4 * a * c)
        for e in segs:
            v = attempt(2, to_sympy, e)
            if v is None or not v.free_symbols and d.free_symbols:
                return unsure("claim_or_question")  # Delta = 0 asks for the parameter
            if sp.expand(v - d) != 0:
                return unsure("unknown")
        return right("discriminant", points=0, notes=[])

    def _judge_equation(self, i, raw, new, integers):
        names = self.eq["names"]
        if not names:
            t = truth(new, {})[0]
            return right("same", points=1, notes=[]) if t else unsure("unknown")
        system = len(names) > 1 and (any(len(alt) > 1 for alt in self.eq["orig"]["or"]) or len(self.eq["orig"]["or"]) > 1)
        if len(names) == 1:
            return self._one_unknown(i, raw, new, next(iter(names)), {})
        if system:
            return self._system(i, raw, new)
        return self._letters(i, raw, new)

    def _letters(self, i, raw, new):
        """One equation with several letters: fix all but one and compare, for each unknown."""
        names = self.eq["names"]
        unknowns = sorted(names - PARAMETERS, key=lambda n: ("xyztuvw".find(n) % 99, n)) or [self._isolated() or sorted(names)[0]]
        iso = self._isolated()
        main = set("xyztuvw") & names
        if main and not statement_names(new) & main and all(statement_names(q) & main for q in self.eq["trusted"]):
            # the unknown is gone and only a condition on the letters is left
            return self._letters_only(i, raw, new, main)
        if iso and iso not in unknowns:
            unknowns = [iso, *unknowns]
        notes, points = set(), 0
        doubt = None
        for x in unknowns[:3]:
            others = sorted(names - {x})
            for env, _ in _few(environments(others, self.assumptions), 4):
                if any(v == 0 for v in env.values()):
                    continue
                table = {k: _const(v) for k, v in env.items()}
                v = self._one_unknown(i, raw, new, x, env, table)
                if v.status == "wrong":
                    return v
                if v.status == "unsure":
                    doubt = v
                else:
                    notes |= set(v.d.get("notes", ()))
                    points += v.d.get("points", 0)
        if doubt or not points:
            return doubt or unsure("unknown")
        if names & PARAMETERS and any(T.has(e, "div") for r in relations(new) for e in r["e"]):
            notes.add("parameter")
        return right("solutions", points=points, notes=sorted(notes))

    def _join(self, stmt):
        """x + y = 3 and x - y = 1 typed on two lines are one system, not a wrong step."""
        eq = self.eq
        if not eq.get("open") or len(relations(stmt)) != 1 or len(stmt["or"]) != 1 or relations(stmt)[0]["o"] != ["="]:
            return False
        names = sorted(eq["names"] | statement_names(stmt))
        r = relations(stmt)[0]
        solved = r["e"][0]["t"] == "sym" and r["e"][0]["n"] not in T.free(r["e"][1])
        if len(names) < 2 or solved and not set(names) <= set("xyzwt"):
            return False  # a formula solved for another letter
        a = attempt(2, linear_rows, eq["orig"], names)
        b = attempt(2, linear_rows, stmt, names)
        if not a or not b or sum(1 for c in b[0][:-1] if c != 0) < 2 or sum(1 for c in a[0][:-1] if c != 0) < 2:
            return False
        if sp.Matrix([r[:-1] for r in [*a, *b]]).rank() != len(a) + 1:
            return False
        both = {**eq["orig"], "or": [[*eq["orig"]["or"][0], *stmt["or"][0]]]}
        eq.update(orig=both, prev=both, trusted=[both], names=set(names))
        eq.pop("points", None)
        return True

    def _letters_only(self, i, raw, new, main):
        """a x = b x to a = b: wrong when a solution with other letters is lost, otherwise not for us to say."""
        orig = self.eq["orig"]
        if len(relations(orig)) == 1 and len(relations(orig)[0]["e"]) == 2:
            for x in sorted(main):
                zero = map_statement(orig, lambda e: T.substitute(e, {x: T.num(0)}))
                left, right_ = relations(zero)[0]["e"]
                if not (T.free(left) | T.free(right_)) - (self.eq["names"] - main) and compare(left, right_, self.assumptions).kind == "same":
                    # x = 0 solves the problem for every choice of the letters
                    others = sorted(self.eq["names"] - {x})
                    env = {n: Fraction(k) for n, k in zip(others, (2, 3, 5, 7, 11))}
                    point = {**{n: to_mpf(v) for n, v in env.items()}, x: mpf(0)}
                    if truth(orig, point)[0] is True and truth(new, point)[0] is False:
                        at = [{"name": x, "value": "0"}] + [{"name": n, "value": show(v)} for n, v in env.items()]
                        return wrong("lost", proof={"type": "lost", "at": at, **self._sides(orig, new=new, env=point)}, kind="divided_by_zero", factor_tree=T.sym(x))
        return unsure("unrelated")

    def _isolated(self):
        for s in reversed(self.lines):
            if s and len(s["or"]) >= 1 and len(s["or"][0]) == 1 and s["or"][0][0]["o"] and s["or"][0][0]["e"][0]["t"] == "sym":
                n = s["or"][0][0]["e"][0]["n"].split("_")[0]
                if n in self.eq["names"]:
                    return n
        return None

    def _one_unknown(self, i, raw, new, x, others, table=None):
        eq = self.eq
        fix = (lambda q: map_statement(q, lambda e: T.substitute(e, table))) if table else (lambda q: q)
        orig, prev, cur = fix(eq["orig"]), fix(eq["prev"]), fix(new)
        base = {k: to_mpf(v) for k, v in others.items()}
        co, full_o, all_o = candidates(orig, x)
        cp, full_p, all_p = (co, full_o, all_o) if prev is orig else candidates(prev, x)
        cn, full_n, all_n = candidates(cur, x) if not cur["empty"] else ([], True, False)
        pool = []
        for c in [*co, *cp, *cn]:
            if not any(abs(c.value - d.value) < mpf(10) ** -20 * (1 + abs(c.value)) for d in pool):
                pool.append(c)
        if all_o or all_p or all_n:
            pool += [Cand(to_mpf(q), sp.Rational(q.numerator, q.denominator)) for q in NICE + ROUGH if not any(abs(c.value - to_mpf(q)) < 1e-9 for c in pool)]
        lost, added, kept, doubt = [], [], 0, False
        discarded = 0
        for c in sorted(pool, key=lambda c: (c.exact is None, abs(c.value), -c.value)):
            env = {**base, x: c.value}
            if any(rel_truth(r, env)[0] is False for r in self.assumptions if _names(r) <= set(env)):
                continue
            to, _ = truth(orig, env)
            tp, why_p = (to, _) if prev is orig else truth(prev, env)
            tn, why_n = truth(cur, env)
            if None in (to, tp, tn):
                doubt = True
                continue
            if to and tp and not tn:
                lost.append((c, why_n))
            elif tn and not tp:
                added.append((c, why_p, to))
            elif tn:
                kept += 1
                if not to:
                    added.append((c, None, False))
            elif tp and not to:
                discarded += 1
        final = i == self.last
        at = lambda c: [{"name": x, "value": self._cand(c)}] + [{"name": k, "value": show(v)} for k, v in others.items()]  # noqa: E731

        if lost and any(sum(1 for r in alt if "=" in r["o"]) > 1 for alt in raw["or"]):
            # x = 3 ve x = -3 : one unknown can't have two values at once, "or" is meant
            loose = {**raw, "or": [[r] for alt in raw["or"] for r in alt]}
            v = self._one_unknown(i, loose, {**new, "or": [[r] for alt in new["or"] for r in alt]}, x, others, table)
            if v.status == "right":
                v.d["notes"] = sorted({*v.d.get("notes", ()), "and_or"})
                self.loosened = {**new, "or": [[r] for alt in new["or"] for r in alt]}
            elif v.status == "wrong" and v.d["code"] == "lost" and len(v.d["eq"]["lost"]) == len(lost):
                v = None
            if v is not None:
                return v
        if lost and self._indexed(raw, x) and kept and not added:
            rest = [d for d, _ in lost if not self._covered(i, x, base, d, table)]
            self.cases.append(new)
            return right("case", points=kept, notes=["case"] if not rest else []) if not (final and rest) else unsure("cases")
        if lost:
            c, why = lost[0]
            near = [d for d in cn if abs(d.value - c.value) <= max(abs(c.value), 1) * mpf("0.012")]
            if near and any(rounded(c.value, d.value, e) for d in near for r in relations(raw) for e in r["e"]):
                return unsure("rounded")
            if all(self._covered(i, x, base, d, table) for d, _ in lost) and (kept or cn) and not added:
                self.cases.append(cur if table is None else new)
                return right("case", points=kept, notes=["case"])
            if kept and not added and self._only_turns(orig, [d for d, _ in lost], cn):
                return unsure("period")
            return wrong("lost", proof={"type": "lost", "at": at(c), **self._sides(orig, new=cur, env={**base, x: c.value})},
                         eq={"x": x, "lost": [d for d, _ in lost], "added": [d for d, _, _ in added], "prev": prev, "new": cur, "orig": orig})
        solved = self._is_solved(cur, x)
        fresh = [a for a in added if a[1] is not None]
        if final and solved and any(not a[2] for a in added):
            c = next(a[0] for a in added if not a[2])
            reason = truth(orig, {**base, x: c.value})[1]
            return wrong("added", proof={"type": "added", "at": at(c), **self._sides(orig, new=cur, env={**base, x: c.value}, undefined=reason)},
                         eq={"x": x, "lost": [], "added": [a[0] for a in added if not a[2]], "prev": prev, "new": cur, "orig": orig})
        notes = []
        if fresh:
            way = self._one_way(prev, cur, x, fresh)
            if way is None:
                if solved and not final and self._dropped_later(i, x, base, fresh[0][0], table):
                    return unsure("unknown")
                if self._plain(prev) or solved:
                    c = fresh[0][0]
                    return wrong("added", proof={"type": "added", "at": at(c), **self._sides(prev, new=cur, env={**base, x: c.value}, undefined=fresh[0][1])},
                                 eq={"x": x, "lost": [], "added": [a[0] for a in fresh], "prev": prev, "new": cur, "orig": orig})
                return unsure("one_way")
            notes.append(way)
        if discarded and not fresh:
            notes.append("discarded")
        if doubt:
            return unsure("unknown")
        if all_n and all_p:
            return right("solutions", points=len(pool), notes=notes)
        complete = (full_o or full_p) and full_n
        if not complete and kept == 0:
            if cur["empty"] and attempt(4, _no_solution, orig, x):
                return right("solutions", points=0, notes=notes)
            if not self._proportional(prev, cur, x, base):
                return unsure("unknown")
        return right("solutions", points=max(1, kept), notes=notes, solutions=kept, complete=complete)

    def _only_turns(self, orig, lost, found):
        """Every missing solution is a listed one after whole turns: the range may simply not have been typed."""
        fns = {m["n"] for r in relations(orig) for e in r["e"] for m in T.walk(e) if m["t"] == "fn"}
        if not fns & {"sin", "cos", "tan", "cot"}:
            return False
        turn = 2 * mp.pi
        return all(any(abs((d.value - c.value) / turn - mp.nint((d.value - c.value) / turn)) < mpf(10) ** -12 for c in found) for d in lost)

    def _indexed(self, raw, x):
        """x_1 = 2 on a line of its own names one root and leaves the others for later."""
        r = relations(raw)
        return len(r) == 1 and r[0]["e"][0]["t"] == "sym" and "_" in r[0]["e"][0]["n"] and r[0]["e"][0]["n"].split("_")[0] == x

    def _cand(self, c):
        if c.exact is not None:
            s = sp.latex(sp.radsimp(c.exact) if not c.exact.is_Rational else c.exact, ln_notation=True)
            if len(s) < 60:
                return s
        return show(c.value)

    def _sides(self, orig, new, env, undefined=None):
        """Both sides of the problem line and of the new line at this point, for the student to check."""
        def first(stmt):
            for r in relations(stmt):
                out = []
                for e in r["e"][:2]:
                    try:
                        out.append(show(ev(e, env)))
                    except Undefined as u:
                        out.append(None)
                        if u.part is not None:
                            return {"values": out, "undefined": u.why, "part": u.part}
                    except Unknown:
                        out.append(None)
                return {"values": out}
            return {"values": []}
        return {"before": first(orig), "after": first(new) if len(relations(new)) == 1 else {"values": []}}

    def _is_solved(self, stmt, x):
        if stmt["empty"]:
            return True
        return all(any(len(r["e"]) >= 2 and r["e"][0] == T.sym(x) and all(x not in T.free(e) for e in r["e"][1:]) for r in alt) for alt in stmt["or"])

    def _covered_later(self, i, x, base, c, table):
        """The other case is written on a later line."""
        for s in self.lines[i + 1:]:
            if not s or s["empty"] or any(not r["o"] for r in relations(s)):
                continue
            try:
                q = self._aliases(map_statement(s, self.expand))
            except (Unknown, Undefined):
                continue
            if table:
                q = map_statement(q, lambda e: T.substitute(e, table))
            if statement_names(q) - {x}:
                continue
            if truth(q, {**base, x: c.value})[0]:
                return True
        return False

    def _covered(self, i, x, base, c, table):
        """This solution belongs to another branch, written on a line of its own."""
        fix = (lambda q: map_statement(q, lambda e: T.substitute(e, table))) if table else (lambda q: q)
        return self._covered_later(i, x, base, c, table) or any(truth(fix(q), {**base, x: c.value})[0] for q in self.cases)

    def _dropped_later(self, i, x, base, c, table):
        return self.last > i and not self._covered_later(self.last - 1, x, base, c, table)

    def _plain(self, stmt):
        """Only sums, products and whole powers: nothing that could hide a one-way step."""
        for r in relations(stmt):
            for e in r["e"]:
                for m in T.walk(e):
                    if m["t"] in ("fn", "div") and T.free(m):
                        return False
                    if m["t"] == "pow":
                        q = T.rational(m["b"])
                        if T.free(m) and (q is None or q.denominator != 1 or q < 0):
                            return False
        return True

    def _one_way(self, prev, cur, x, fresh):
        """squared, multiplied or domain when the extra solutions come from such a step."""
        if all(why[0] == "undefined" for _, why, _ in fresh):
            return "domain"
        if len(relations(prev)) != 1 or len(prev["or"]) != 1:
            return None
        rel = relations(prev)[0]
        f = T.sub(rel["e"][0], rel["e"][1])
        norm = attempt(3, norm_polynomial, f, x)
        if norm is not None and norm[1]:
            X = symbol(x)
            if all(abs(sp.N(norm[0].as_expr().subs(X, sp.Float(mp.nstr(c.value, 45), 45)), 30)) < 1e-15 for c, _, _ in fresh):
                return "squared"
        if len(relations(cur)) != 1:
            return None
        r2 = relations(cur)[0]
        g = T.sub(r2["e"][0], r2["e"][1])
        for k in (2, 3, 4):
            h = T.sub(T.pow_(rel["e"][0], T.num(k)), T.pow_(rel["e"][1], T.num(k)))
            if _constant_ratio(g, h, x):
                return "squared"
        a = attempt(3, norm_polynomial, f, x)
        b = attempt(3, norm_polynomial, g, x)
        if a and b and not a[1] and not b[1] and a[0].degree() > 0 and not b[0].is_zero:
            if a[0].degree() < b[0].degree() and sp.rem(b[0], a[0]).is_zero:
                return "multiplied"
        return None

    def _proportional(self, prev, cur, x, base):
        if len(relations(prev)) != 1 or len(relations(cur)) != 1:
            return False
        p, c = relations(prev)[0], relations(cur)[0]
        return _constant_ratio(T.sub(c["e"][0], c["e"][1]), T.sub(p["e"][0], p["e"][1]), x)

    # ---- inequalities ------------------------------------------------------------------------------------------

    def _inequality(self, i, s):
        from .ranges import judge
        if s["or"] and not all(is_condition(r) for r in relations(s)):
            return unsure("unrelated")
        names = statement_names(s)
        if self.ranges is None:
            if len(names) != 1:
                return unsure("inequality")
            self.ranges = {"x": next(iter(names)), "orig": s, "prev": s}
            return given()
        if names - {self.ranges["x"]}:
            return unsure("new_symbol")
        others = [q for k, q in enumerate(self.lines) if q and k not in (i,) and k > 0 and q["or"] and all(is_condition(r) for r in relations(q)) and statement_names(q) <= names]
        d = judge(self.ranges["orig"], self.ranges["prev"], s, self.ranges["x"], i == self.last, others)
        if d["status"] == "right":
            self.ranges["prev"] = s
        return Verdict(d.pop("status"), d.pop("code"), **d)

    # ---- systems ------------------------------------------------------------------------------------------------

    def _system(self, i, raw, new):
        eq = self.eq
        names = sorted(eq["names"])
        if "points" not in eq:
            eq["points"] = attempt(6, system_points, eq["orig"], names)
        if eq["points"] is None:
            return unsure("unknown")
        pts, _ = eq["points"]
        good = 0
        for p in pts:
            env = {k: c.value for k, c in p.items()}
            if truth(eq["orig"], env)[0] is not True:
                continue
            if any(rel_truth(r, env)[0] is False for r in self.assumptions):
                continue
            t, why = truth(new, env)
            if t is None:
                return unsure("unknown")
            if t:
                good += 1
                continue
            if any(rounded(c.value, self._const_value(e), e) for r in relations(new) if r["e"][0]["t"] == "sym" for c in [p.get(r["e"][0]["n"])] if c for e in r["e"][1:2] if self._const_value(e) is not None):
                return unsure("rounded")
            if i != self.last and self._system_later(i, env):
                return unsure("cases")
            at = [{"name": k, "value": self._cand(c)} for k, c in p.items()]
            return wrong("lost", proof={"type": "lost", "at": at, **self._failing(new, env)}, eq={"system": True, "prev": eq["prev"], "new": new, "orig": eq["orig"], "points": pts})
        solved = self._system_solved(new, names)
        if solved:
            for env, at in solved:
                t, why = truth(eq["orig"], env)
                if t is False:
                    return wrong("added", proof={"type": "added", "at": at, **self._failing(eq["orig"], env, "before")}, eq={"system": True, "prev": eq["prev"], "new": new, "orig": eq["orig"], "points": pts})
        if new["empty"]:
            if pts:
                return unsure("unknown")
            return right("solutions", points=0, notes=[]) if attempt(4, _inconsistent, eq["orig"], names) else unsure("unknown")
        if good == 0:
            # nothing satisfies the problem: only accept plain combinations of the equations
            if attempt(4, self._combination, new, names):
                return right("solutions", points=0, notes=[])
            return unsure("unknown")
        return right("solutions", points=good, notes=[])

    def _const_value(self, e):
        try:
            v = ev(e, {})
            return v if isinstance(v, mpf) else None
        except (Undefined, Unknown):
            return None

    def _system_later(self, i, env):
        for s in self.lines[i + 1:]:
            if not s or s["empty"] or any(not r["o"] for r in relations(s)):
                continue
            try:
                q = map_statement(s, self.expand)
            except (Unknown, Undefined):
                continue
            if truth(q, env)[0] and statement_names(q) == self.eq["names"]:
                return True
        return False

    def _failing(self, stmt, env, key="after"):
        """The first equation of the statement that this point does not satisfy."""
        for r in relations(stmt):
            if rel_truth(r, env)[0] is False:
                vals = []
                for e in r["e"][:2]:
                    try:
                        vals.append(show(ev(e, env)))
                    except (Undefined, Unknown):
                        vals.append(None)
                return {key: {"values": vals, "rel": r}}
        return {}

    def _system_solved(self, stmt, names):
        out = []
        for alt in stmt["or"]:
            env, at = {}, []
            for r in alt:
                if len(r["e"]) >= 2 and r["e"][0]["t"] == "sym" and r["e"][0]["n"] in names and not T.free(r["e"][-1]):
                    try:
                        env[r["e"][0]["n"]] = ev(r["e"][-1], {})
                    except (Undefined, Unknown):
                        return []
                    at.append({"name": r["e"][0]["n"], "value": show(env[r["e"][0]["n"]])})
            if set(env) != set(names):
                return []
            out.append((env, at))
        return out

    def _combination(self, new, names):
        rows = []
        for q in self.eq["trusted"]:
            got = linear_rows(q, names)
            if got:
                rows += got
        more = linear_rows(new, names)
        if not rows or not more:
            return False
        a = sp.Matrix(rows)
        return a.rank() == sp.Matrix(rows + more).rank() and a[:, :-1].rank() == sp.Matrix(rows + more)[:, :-1].rank()

    # ---- matrices --------------------------------------------------------------------------------------------------

    def _as_matrix(self, n):
        v = ev(self.expand(n), {})
        if not isinstance(v, Mat):
            return None
        if self.expand(n)["t"] == "mat":
            return self.expand(n)
        return None

    def _row_step(self, i, s, e):
        v = judge_rows(self.rows, e, s["ops"])
        if self.gap and v["status"] == "wrong" and v["code"] == "row":
            # the operation may start from a matrix on a line we couldn't read
            again = judge_rows(self.rows, e, [])
            v = again if again["status"] == "wrong" else {"status": "unsure", "code": "after_gap"}
        if v["status"] == "right" or v["code"] == "after_gap":
            self.gap = False
        if v["status"] == "right" or v["code"] == "after_gap":
            self.rows, self.prev, self.prev_line = e, e, i
        return Verdict(v.pop("status"), v.pop("code"), **v)

    def _augmented(self, i, e):
        names = self._order()
        rows = matrix_rows(e)
        if rows is None or len(rows[0]) != len(names) + 1:
            return unsure("row_no_matrix")
        stmt = _rows_statement(rows, names)
        v = self._judge_equation(i, stmt, stmt, set())
        if v.status == "right":
            self.rows = e
            self.eq["trusted"].append(stmt)
        return v

    def _order(self):
        names = self.eq["names"] if self.eq else set()
        return sorted(names, key=lambda n: ("xyztuvw".find(n) % 99, n))

    def _from_rows(self, i, s):
        """x = 1, y = 2 read off a reduced augmented matrix."""
        if self.rows is None or (not s["empty"] and any(not r["o"] for r in relations(s))):
            return self._equation(i, s) if self.rows is None and not s["empty"] else unsure("unknown")
        rows = matrix_rows(self.rows)
        if rows is None:
            return unsure("unknown")
        width = len(rows[0]) - 1
        used = statement_names(s)
        for names in (["x", "y", "z", "t"][:width], ["x", "y", "z", "w"][:width], [f"x_{k + 1}" for k in range(width)], ["a", "b", "c", "d"][:width]):
            if used <= set(names) and len(names) == width:
                break
        else:
            return unsure("new_symbol")
        stmt = _rows_statement(rows, names)
        self.eq = {"orig": stmt, "raw": stmt, "prev": stmt, "trusted": [stmt], "names": set(names), "tail": None, "soft": False, "aliases": set(), "line": i, "lines": [i]}
        return self._judge_equation(i, s, s, set())

    # ---- proofs ------------------------------------------------------------------------------------------------------

    def _at(self, env):
        is_const = self._constants()
        return [{"name": k, "value": show(v)} for k, v in env.items() if not k.startswith("d_") and not (is_const(k) and self._origin_is_family())]

    def _value_proof(self, res):
        if isinstance(res.a, Mat) and isinstance(res.b, Mat):
            if res.a.shape != res.b.shape:
                return {"type": "shape", "left": f"{res.a.shape[0]} \\times {res.a.shape[1]}", "right": f"{res.b.shape[0]} \\times {res.b.shape[1]}"}
            for p, (r1, r2) in enumerate(zip(res.a.r, res.b.r)):
                for q, (x, y) in enumerate(zip(r1, r2)):
                    if same(x, y) is False:
                        return {"type": "entry", "row": p + 1, "col": q + 1, "at": self._at(res.env), "left": show(x), "right": show(y)}
        return {"type": "values", "at": self._at(res.env), "left": show(res.a), "right": show(res.b)}

    def _derivative_proof(self, res, db):
        return {"type": "derivative", "at": self._at(res.env), "left": show(res.a), "right": show(res.b), "derivative": db}


def _entries(stmt):
    """A x = b with matrices, written out as one equation per entry."""
    if not any(T.has(e, "mat") for r in relations(stmt) for e in r["e"]):
        return stmt
    out = []
    for alt in stmt["or"]:
        rels = []
        for r in alt:
            sides = [_symbolic_matrix(e) for e in r["e"]]
            if all(m is None for m in sides):
                rels.append(r)
                continue
            if any(m is None for m in sides) or len({(len(m), len(m[0])) for m in sides}) != 1:
                raise Unknown("matrix equation")
            for p in range(len(sides[0])):
                for q in range(len(sides[0][0])):
                    rels.append({"e": [m[p][q] for m in sides], "o": r["o"]})
        out.append(rels)
    return {**stmt, "or": out}


def _is_matrix(n):
    """det(A)/5 is a number although there is a matrix in it."""
    if n["t"] == "mat":
        return True
    if n["t"] == "fn" and n["n"] in ("det", "abs"):
        return False
    return any(_is_matrix(c) for c in T.children(n))


def _symbolic_matrix(n):
    """Entries of a product, sum or multiple of matrices as trees; None for a number."""
    t = n["t"]
    if t == "mat":
        return n["r"]
    if not _is_matrix(n):
        return None
    if t == "neg":
        return [[T.neg(c) for c in r] for r in _symbolic_matrix(n["a"])]
    if t == "add":
        parts = [_symbolic_matrix(c) for c in n["a"]]
        if any(m is None or len(m) != len(parts[0]) or len(m[0]) != len(parts[0][0]) for m in parts):
            raise Unknown("shape")
        return [[T.add(*[m[p][q] for m in parts]) for q in range(len(parts[0][0]))] for p in range(len(parts[0]))]
    if t == "mul":
        out, k = None, []
        for c in n["a"]:
            m = _symbolic_matrix(c)
            if m is None:
                k.append(c)
            elif out is None:
                out = m
            else:
                if len(out[0]) != len(m):
                    raise Unknown("shape")
                out = [[T.add(*[T.mul(x, y) for x, y in zip(row, col)]) for col in zip(*m)] for row in out]
        return [[T.mul(*k, c) for c in r] for r in out] if k else out
    raise Unknown("matrix equation")


def body_is_number(n):
    return not T.free(n) and not T.has(n, "mat", *SPECIAL)


def _unknown_constants(left, right, x, names):
    from .symbolic import from_sympy
    X = symbol(x)
    top = sp.fraction(sp.together(to_sympy(left) - to_sympy(right)))[0]
    eqs = sp.Poly(sp.expand(top), X).coeffs()
    U = [symbol(n) for n in names]
    sol = sp.solve(eqs, U, dict=True)
    if len(sol) != 1 or set(sol[0]) != set(U) or any(v.free_symbols for v in sol[0].values()):
        return None
    return {n: from_sympy(sol[0][u]) for n, u in zip(names, U)}


def _names(rel):
    out = set()
    for e in rel["e"]:
        out |= T.free(e)
    return out


def _worst(verdicts):
    order = {"wrong": 0, "unsure": 1, "right": 2, "given": 3}
    return min(verdicts, key=lambda v: order[v.status])


def _drop_dvar(n):
    if n["t"] == "dvar":
        return T.num(1)
    if n["t"] == "mul":
        return T.mul(*[_drop_dvar(c) for c in n["a"]])
    return T.rebuild(n, _drop_dvar)


def _const(q):
    return T.num(Fraction(q))


def _few(it, k):
    out = []
    for v in it:
        out.append(v)
        if len(out) >= k + 3:
            break
    return out


def _spread(stmt, names):
    """x = pi/6 + 2 pi k stands for all whole k; enough of them for the window we look at."""
    out = []
    for alt in stmt["or"]:
        used = set().union(*(_names(r) for r in alt)) & names
        if not used:
            out.append(alt)
            continue
        if len(used) > 1:
            raise Unknown("two integers")
        n = next(iter(used))
        for k in range(-14, 15):
            out.append([{**r, "e": [T.substitute(e, {n: T.num(k)}) for e in r["e"]]} for r in alt])
    return {**stmt, "or": out}


def _constant_ratio(f, g, x):
    ratio = None
    n = 0
    for q in ROUGH + NICE:
        try:
            a, b = ev(f, {x: to_mpf(q)}), ev(g, {x: to_mpf(q)})
        except (Undefined, Unknown):
            continue
        if not isinstance(a, mpf) or not isinstance(b, mpf) or is_inf(a) or is_inf(b):
            return False
        if abs(b) < mpf(10) ** -20 or abs(a) < mpf(10) ** -20:
            if (abs(b) < mpf(10) ** -20) != (abs(a) < mpf(10) ** -20):
                return False
            continue
        r = a / b
        if ratio is None:
            ratio = r
        elif same(r, ratio) is not True:
            return False
        n += 1
    return n >= 5


def _no_solution(stmt, x):
    X = symbol(x)
    for alt in stmt["or"]:
        ok = False
        for r in alt:
            for a, b, op in zip(r["e"], r["e"][1:], r["o"]):
                if op == "=" and sp.solveset(to_sympy(T.sub(a, b)), X, sp.S.Reals) == sp.S.EmptySet:
                    ok = True
        if not ok:
            return False
    return True


def _inconsistent(stmt, names):
    rows = linear_rows(stmt, names)
    if rows is None:
        return False
    a = sp.Matrix(rows)
    return a[:, :-1].rank() < a.rank()


def _rows_statement(rows, names):
    rels = []
    for r in rows:
        left = T.add(*[T.mul(_const(c), T.sym(n)) for c, n in zip(r, names)])
        rels.append({"e": [left, _const(r[-1])], "o": ["="]})
    return {"lead": None, "or": [rels], "empty": False, "ops": []}


def _exact(n):
    v = to_sympy(n)
    if v.has(sp.Integral, sp.Limit, sp.AccumBounds, sp.nan, sp.zoo):
        return None
    return v


def _sym_equal(a, b):
    if a.is_infinite or b.is_infinite:
        return a == b
    d = sp.N(a - b, 30)
    return d.is_number and abs(d) < 1e-20


def run(lines, stop=True, seconds=STEP_SECONDS):
    """lines: statements or None. Yields one Verdict per line; stops after the first wrong one."""
    old = mp.dps
    mp.dps = DPS
    clear_cache()
    try:
        c = Checker(lines)
        out = []
        for i, s in enumerate(lines):
            if s is None:
                out.append(unsure("unread"))
                c.gap = True
                continue
            try:
                with limit(seconds):
                    v = c.step(i)
            except TimeUp:
                v = unsure("time")
            except (Unknown, Undefined):
                v = unsure("unknown")
            except (RecursionError, MemoryError, OverflowError):
                v = unsure("too_big")
            except Exception as e:  # a bug of ours must never look like a mistake of the student
                v = unsure("internal", error=type(e).__name__ + ": " + str(e)[:80])
            out.append(v)
            if v.status == "wrong" and stop:
                break
        return out, c
    finally:
        mp.dps = old
