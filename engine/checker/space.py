"""Analysis III: curves, frames, partial derivatives, tangent lines and planes, constrained extrema.

The usual checker compares a line with the line before it. Here the problem fixes everything there is
to know (a curve, a function, a point, a constraint), so every line is compared with the truth itself.
The rules are in docs/StepRules.md, "Analysis III".
"""

from __future__ import annotations

import re
from fractions import Fraction

import sympy as sp
from mpmath import mp, mpf

from . import tree as T
from . import vectors as V
from .calculus import clear_cache
from .checker import given, is_condition, right, unsure, wrong
from .clock import TimeUp, attempt, limit
from .compare import compare, show, to_mpf
from .evaluate import CONV, DNE, DPS, Undefined, Unknown, ev, is_inf, same
from .solve import rel_truth
from .symbolic import symbol, to_sympy

COORDS = ("x", "y", "z")
MULTIPLIER = "lambda"
STEP_SECONDS = 8
ONE, ZERO = T.num(1), T.num(0)
AUTO = {"T", "N", "B", "kappa", "tau", "a_T", "a_N"}
LINES, PLANES = ("tangent_line", "normal_line"), ("tangent_plane", "normal_plane", "osculating_plane")
KINDS_OF_POINT = ("saddle", "local_min", "local_max")


def limit_in_plane(n, env):
    """lim f as (x, y) -> (a, b): the same value on ever smaller circles, or two paths that disagree."""
    old = mp.dps
    try:
        mp.dps = 120
        return _in_plane(n, env)
    finally:
        mp.dps = old


def _in_plane(n, env):
    a = [ev(c, env) for c in n["to"]]
    if len(a) != 2 or any(is_inf(c) for c in a):
        raise Unknown("limit")
    x, y = n["xs"]

    def f(p, q):
        try:
            v = ev(n["a"], {**env, x: a[0] + p, y: a[1] + q})
        except Undefined:
            return None
        return v if isinstance(v, mpf) and not mp.isinf(v) else None
    # straight lines and parabolas, from both sides
    paths = [lambda h, m=m: (h, m * h) for m in (0, 1, -1, 2, mpf(1) / 3)] + [lambda h: (mpf(0), h)]
    paths += [lambda h, m=m: (h, m * h * h) for m in (1, -1, 2)] + [lambda h, m=m: (m * h * h, h) for m in (1, -1, 2)]
    paths += [lambda h, m=m, k=k: (h, m * h ** k) for m in (1, -1) for k in (3, 4, 5, 6)]
    paths += [lambda h, m=m, k=k: (m * h ** k, h) for m in (1, -1) for k in (3, 4, 5, 6)]
    ends = []
    for p in paths:
        for s in (1, -1):
            vals = [f(*p(s * mpf(10) ** -k)) for k in (6, 8, 10)]
            if None in vals:
                continue
            if abs(vals[2] - vals[1]) < mpf(10) ** -5 * (1 + abs(vals[2])):
                ends.append(vals[2])
            elif all(abs(c) > 10 ** 3 for c in vals[1:]) and abs(vals[2]) > 5 * abs(vals[1]):
                ends.append(mp.inf)
    if len(ends) < 8:
        raise Unknown("limit")
    for v in ends[1:]:
        if is_inf(v) != is_inf(ends[0]) or not is_inf(v) and abs(v - ends[0]) > mpf("0.001"):
            return DNE
    if is_inf(ends[0]):
        raise Unknown("limit")
    # all paths agree: the largest distance from that value on a circle has to shrink
    guess = _nice(ends[0])
    worst = []
    for k in (2, 4, 6):
        r = mpf(10) ** -k
        d = [f(r * mp.cos(w), r * mp.sin(w)) for w in (mp.pi * 2 * mpf(j) / 97 + mpf("0.013") for j in range(97))]
        d = [abs(v - guess) for v in d if v is not None]
        if len(d) < 60:
            raise Unknown("limit")
        worst.append(max(d))
    if worst[2] < mpf("0.001") and worst[2] <= worst[1] <= worst[0] or worst[2] < mpf(10) ** -20:
        return guess
    raise Unknown("limit")


def _nice(v):
    q = Fraction(int(mp.nint(v * 10 ** 12)), 10 ** 12).limit_denominator(60)
    return to_mpf(q) if abs(to_mpf(q) - v) < mpf(10) ** -4 else v


def constant_value(v):
    try:
        return ev(v, {})
    except (Unknown, Undefined):
        return None


class Space:
    def __init__(self, lines, hidden=0, model=False, traps=(), also=()):
        self.lines = lines
        self.hidden = hidden      # lines at the top the student has not written
        self.model = model        # the hidden lines are the model the student has to find
        self.traps = list(traps)
        self.also = list(also)    # other functions with the same extrema, such as the distance and its square
        self.funcs = {}           # name -> (parameters, tree or list)
        self.vals = {}            # name -> tree or list
        self.curve = None         # (variable, components)
        self.conds = []           # (left, right) in x, y, z
        self.only = None          # (variable, lo, hi) as trees
        self.assume = []
        self.t0 = None
        self.point = None
        self.goal = None
        self.goals = []
        self.prev = None
        self.started = False
        self.unit = any(m == {"t": "const", "n": "i"} for s in lines if s for alt in s["or"] for r in alt for e in r["e"] for m in T.walk(e))
        self._frame = None
        self._points = "new"
        self.flips = [lambda v: v, lambda v: -v, lambda v: 1 / v, lambda v: -1 / v]  # ways to write the multiplier
        self.fresh = set()        # names the student has introduced
        self.path = None          # (x, y, body): the limit is taken along y = body
        self.plane_limit = None
        self.surfaces = False
        self.known = {}           # x = 1 + cos t, y = sin t while a curve of intersection is being built
        self.main = None          # name of the function whose extrema are asked for
        self.modelled = set()

    # ---- values ------------------------------------------------------------------------

    def frame(self):
        if self.curve is None:
            raise Unknown("no curve")
        if self._frame is None:
            self._frame = V.frame(self.curve[1], self.curve[0])
        return self._frame

    def auto(self, name):
        got = self.frame().get(name)
        if got is None:
            raise Unknown("undefined " + name)
        return got

    def lookup(self, name, own=False):
        """(parameters or None, value) of a name, or None. own: only what was written down."""
        if name in self.funcs:
            return self.funcs[name]
        if name in self.vals:
            return None, self.vals[name]
        if name in AUTO and self.curve:
            return [self.curve[0]], self.auto(name)
        if name == "f" and self.main in COORDS and self.main in self.funcs and not own:
            return self.funcs[self.main]  # z = x^2 + y^2 and then f_x
        if name in ("g", "F") and len(self.conds) == 1 and not own:
            g = V.sub(*self.conds[0])
            return self.coords(T.free(g) | set(self.funcs[self.main][0] if self.main in self.funcs else ())), g
        return None

    def value(self, n, depth=0):
        """The tree with everything known put in: a scalar tree, or a list for a vector."""
        if depth > 40:
            raise Unknown("depth")
        f = lambda c: self.value(c, depth + 1)  # noqa: E731
        t = n["t"]
        if t == "const" and n["n"] == "i":
            return [ONE, ZERO, ZERO]
        if t in ("num", "const", "dne", "conv", "dvar"):
            return n
        if t == "sym":
            got = self.lookup(n["n"])
            if got and not (n["n"] in COORDS and got[0]):
                return got[1]  # z stays a coordinate even when a surface is written as z = f(x, y)
            if self.unit and n["n"] in ("j", "k"):
                return [ZERO, ONE, ZERO] if n["n"] == "j" else [ZERO, ZERO, ONE]
            if n["n"] in ("t_0",) and self.t0 is not None:
                return self.t0
            return n
        if t == "vec":
            cells = [f(c) for c in n["a"]]
            if any(isinstance(c, list) for c in cells):
                raise V.Shape("shape")
            return cells
        if t == "mat":
            if len(n["r"]) == 1 or len(n["r"][0]) == 1:
                return [f(c) for r in n["r"] for c in r]
            raise Unknown("matrix")
        if t == "add":
            out = f(n["a"][0])
            for c in n["a"][1:]:
                out = V.add(out, f(c))
            return out
        if t == "neg":
            return V.neg(f(n["a"]))
        if t == "mul":
            out = f(n["a"][0])
            for c in n["a"][1:]:
                out = V.times(out, f(c))
            return out
        if t == "cross":
            return V.cross(f(n["a"]), f(n["b"]))
        if t == "div":
            a, b = f(n["a"]), f(n["b"])
            if isinstance(b, list):
                raise V.Shape("shape")
            return V.over(a, b)
        if t == "pow":
            a, b = f(n["a"]), f(n["b"])
            if isinstance(b, list):
                raise V.Shape("shape")
            if isinstance(a, list):
                if T.rational(b) == 2:
                    return V.square(a)
                raise V.Shape("shape")
            return T.pow_(a, b)
        if t == "fn":
            if n["n"] == "det":
                return self.determinant(n["a"][0], f)
            a = f(n["a"][0])
            if isinstance(a, list):
                if n["n"] == "abs":
                    return V.norm(a)
                raise V.Shape("shape")
            return T.fn(n["n"], a, *[f(c) for c in n["a"][1:]])
        if t == "call":
            return self.call(n, f)
        if t == "prime":
            return self.primed(n, f)
        if t == "partial":
            return self.partial(n, f)
        if t == "grad":
            got = self.lookup(n["a"]["n"]) if n["a"]["t"] == "sym" else None
            if got and got[0]:
                params, body = got
            else:
                body = f(n["a"])
                if isinstance(body, list) or n["a"]["t"] == "sym" and not got:
                    raise Unknown("undefined")
                params = got[0] if got and got[0] else self.coords(V.free(body))
            if isinstance(body, list):
                raise V.Shape("shape")
            params = [p for p in params if p != MULTIPLIER] if not n.get("at") else params
            return self.placed([V.diff(body, p) for p in params], params, n.get("at"), f)
        if t == "ddir":
            u = f(n["u"])
            g = f({"t": "grad", "a": n["a"], "at": n["at"]})
            if not isinstance(u, list):
                raise Unknown("direction")
            return V.dot(g, V.over(u, V.norm(u)))
        if t == "diff":
            a = f(n["a"])
            x = n["x"] or self._variable(a)
            return V.diff(a, x, n["k"])
        if t in ("int", "lim", "bar", "sum"):
            return self.bound(n, f, depth)
        if t == "lim2":
            hidden = {k: self.vals.pop(k) for k in n["xs"] if k in self.vals}
            try:
                a = f(n["a"])
            finally:
                self.vals.update(hidden)
            if isinstance(a, list):
                raise Unknown("limit")
            return {**n, "a": a, "to": [f(c) for c in n["to"]]}
        raise Unknown(t)

    def determinant(self, m, f):
        if m["t"] != "mat" or len(m["r"]) != len(m["r"][0]) or len(m["r"]) > 3:
            raise Unknown("matrix")
        first = m["r"][0]
        if len(first) == 3 and first[0] == {"t": "const", "n": "i"} and [c.get("n") for c in first[1:]] == ["j", "k"]:
            return V.cross([f(c) for c in m["r"][1]], [f(c) for c in m["r"][2]])
        r = [[f(c) for c in q] for q in m["r"]]
        if any(isinstance(c, list) for q in r for c in q):
            raise V.Shape("shape")
        if len(r) == 1:
            return r[0][0]
        if len(r) == 2:
            return T.sub(T.mul(r[0][0], r[1][1]), T.mul(r[0][1], r[1][0]))
        return V.dot(r[0], V.cross(r[1], r[2]))

    def bound(self, n, f, depth):
        x = n.get("x")
        if n["t"] == "bar" and not x:
            x = self.curve[0] if self.curve and self.curve[0] in T.free(n["a"]) else T.bar_var(n)
        hidden = self.vals.pop(x, None)
        try:
            a = f(n["a"])
        finally:
            if hidden is not None:
                self.vals[x] = hidden
        ends = {}
        for k in ("lo", "hi", "to"):
            if n.get(k):
                ends[k] = f(n[k])
                if isinstance(ends[k], list):
                    raise V.Shape("shape")
        if n["t"] == "int" and not n["lo"]:
            raise Unknown("indefinite")
        make = lambda c: {**n, **ends, "a": c, "x": x}  # noqa: E731
        return [make(c) for c in a] if isinstance(a, list) else make(a)

    def coords(self, names):
        return [c for c in (*COORDS, "u", "v", "w", "t") if c in names] or sorted(names)

    def _variable(self, v):
        names = V.free(v)
        if self.curve and self.curve[0] in names:
            return self.curve[0]
        if len(names) == 1:
            return next(iter(names))
        raise Unknown("variable")

    def placed(self, v, params, at, f):
        if not at:
            return v
        p = f(at)
        p = p if isinstance(p, list) else [p]
        if len(p) != len(params):
            if len(p) == 3 and len(params) == 2:
                p = p[:2]  # grad f at the point of the graph
            else:
                raise Unknown("arguments")
        return V.swap(v, dict(zip(params, p)))

    def call(self, n, f):
        name, at = n["n"], n["at"]
        got = self.lookup(name)
        if got is None:
            if at["t"] == "vec" and name in ("s", "t", "u", "k", "m", "r", "c", "a", "b", "l"):
                return V.scale(T.sym(name), f(at))
            if name == "f" or name not in ("v", "a", "s") or not self.curve:
                raise Unknown("undefined " + name)
            v = self.frame()["r1" if name == "v" else "r2" if name == "a" else "none"] if name != "s" else None
            if v is None:
                raise Unknown("undefined " + name)
            return self.placed(v, [self.curve[0]], at, f)
        params, body = got
        if params is None:
            names = V.free(body)
            params = self.funcs[self.main][0] if self.main in self.funcs and names <= set(self.funcs[self.main][0]) else self.coords(names)
        return self.placed(body, params, at, f)

    def primed(self, n, f):
        got = self.lookup(n["n"])
        if got is None and n["n"] in ("v",) and self.curve:
            got = [self.curve[0]], self.frame()["r1"]
        if got is None and n["n"] == "s" and self.curve:
            got, k = ([self.curve[0]], self.frame()["speed"]), n["k"] - 1
            v = V.diff(got[1], self.curve[0], k) if k else got[1]
            return self.placed(v, got[0], n.get("at"), f)
        if got is None:
            raise Unknown("undefined " + n["n"])
        params, body = got
        params = params or [self._variable(body)]
        if len(params) != 1:
            raise Unknown("prime of several variables")
        x = params[0]
        v = body
        for _ in range(n["k"]):
            v = V.diff(v, x)
            if n["x"] == "s" and x != "s":
                v = V.over(v, self.frame()["speed"])  # with respect to arc length
        if n["x"] not in (None, x, "s"):
            raise Unknown("variable")
        return self.placed(v, params, n.get("at"), f)

    def partial(self, n, f):
        if n["n"]:
            got = self.lookup(n["n"])
            if got is None:
                raise Unknown("undefined " + n["n"])
            params, v = got
            params = params or self.coords(V.free(v))
            if not set(n["xs"]) <= set(params):
                raise Unknown("variable")
        else:
            v = f(n["a"])
            params = self.coords(V.free(v))
        for x in n["xs"]:
            v = V.diff(v, x)
        return self.placed(v, params, n.get("at"), f)

    # ---- the problem -----------------------------------------------------------------------

    def problem(self, s):
        """Everything the first lines give. None when the line is not a statement of a problem."""
        if s.get("ask"):
            self.goal = s["ask"]
            self.goals = s.get("asks") or [s["ask"]]
        if not s["or"] and s.get("ask"):
            return given("problem")
        if s["empty"] or len(s["or"]) != 1:
            return None
        rels = s["or"][0]
        self.surfaces = len([r for r in rels if r["o"] == ["="] and not any(m["t"] in ("vec", "call") for e in r["e"] for m in T.walk(e))]) > 1
        together = self._parametric(rels)
        if together:
            return together
        out = None
        for r in rels:
            v = self._given(r)
            if v is None:
                return None
            out = v
        return out

    def _parametric(self, rels):
        """x = cos t, y = sin t, z = t"""
        rows = [r for r in rels if r["o"] == ["="] and r["e"][0]["t"] in ("sym", "call") and r["e"][0]["n"] in COORDS]
        names = [r["e"][0]["n"] for r in rows]
        if len(rows) < 2 or names != list(COORDS[: len(rows)]) or self.curve:
            return None
        try:
            comps = [self.value(r["e"][1]) for r in rows]
        except Unknown:
            return None
        var = V.free(comps)
        if any(isinstance(c, list) for c in comps) or len(var) != 1 or var & set(COORDS):
            return None
        self.curve = (next(iter(var)), comps)
        self.funcs["r"] = ([self.curve[0]], comps)
        for r in rels:
            if r not in rows and self._given(r) is None:
                return None
        return given("problem")

    def _given(self, r):
        e, o = r["e"], r["o"]
        if o and is_condition(r):
            return self._condition(r)
        if not o:
            left = e[0]
            if left["t"] == "call" and re.match(r"^[PQAM](_\d)?$", left["n"]) and left["at"]["t"] == "vec" and self.point is None:
                v = self.value(left["at"])
                if isinstance(v, list) and not V.free(v):
                    self.point = v
            self.prev = e[0]
            return given("problem")
        left = e[0]
        if set(o) != {"="}:
            return None
        name = left.get("n") if left["t"] in ("sym", "call") else None
        params = self._params(left)
        if left["t"] == "vec" and all(c["t"] == "sym" for c in left["a"]) and [c["n"] for c in left["a"]] == list(COORDS[: len(left["a"])]):
            v = self.value(e[-1])
            if isinstance(v, list) and not V.free(v):
                self.point = v
                return given("problem")
            if isinstance(v, list) and len(V.free(v)) == 1 and not self.curve:
                self.curve = (next(iter(V.free(v))), v)
                self.funcs["r"] = ([self.curve[0]], v)
                return given("problem")
            return None
        if params is not None and name not in self.funcs and not (name in AUTO and self.curve):
            return self._function(name, params, e)
        if left["t"] != "sym":
            return self._constraint(e)
        v = self.value(e[-1])
        if name in ("t", "t_0", "s", "theta", "u") and not isinstance(v, list) and not V.free(v) and (self.curve or name in ("t", "t_0")):
            self.t0 = v
            return given("problem")
        if isinstance(v, list):
            if not V.free(v):
                self.vals[name] = v
                if re.match(r"^[PQAM](_\d)?$", name) and self.point is None:
                    self.point = v
                return given("problem")
            if len(V.free(v)) == 1 and self.curve is None:
                self.curve = (next(iter(V.free(v))), v)
                self.funcs[name] = ([self.curve[0]], v)
                self.funcs.setdefault("r", self.funcs[name])
                return given("problem")
            return None
        names = V.free(v)
        if name in ("z", "w") and not (self.conds and not self.main) and names and names <= {"x", "y", "z"} - {name}:
            self.funcs[name] = (self.coords(names | {"x", "y"}), v)
            self.main = self.main or name
            return given("problem")
        if name in COORDS and (names & set(COORDS) or not names) and len(e) == 2:
            if name == "y" and names == {"x"} and not self.funcs and not self.conds and not self.surfaces:
                self.curve = ("x", [T.sym("x"), v])  # y = x^2 as a curve
            return self._constraint(e)
        if name in COORDS:
            return None
        if names and names <= set(COORDS) and name not in self.vals:
            self.funcs[name] = (self.coords(names), v)
            self.main = self.main or name
            return given("problem")
        self.vals[name] = v
        return given("problem")

    def _params(self, left):
        """[x, y] for f(x, y)"""
        if left["t"] != "call":
            return None
        cells = left["at"]["a"] if left["at"]["t"] == "vec" else [left["at"]]
        return [c["n"] for c in cells] if all(c["t"] == "sym" for c in cells) else None

    def _function(self, name, params, e):
        body = self.value(e[1])
        if not V.free(body) <= set(params) | {"a", "b", "c"}:
            return None
        self.funcs[name] = (params, body)
        if isinstance(body, list) and len(params) == 1 and self.curve is None:
            self.curve = (params[0], body)
        elif not isinstance(body, list) and len(params) > 1:
            if len(e) == 3 and not V.free(self.value(e[2])):
                self.conds.append((body, self.value(e[2])))  # g(x, y) = x^2 + y^2 = 1
            else:
                self.main = self.main or name
        elif not isinstance(body, list) and params == ["x"] and self.curve is None:
            self.curve = ("x", [T.sym("x"), body])
        return given("problem")

    def _constraint(self, e):
        if len(e) != 2:
            return None
        a, b = self.value(e[0]), self.value(e[1])
        if isinstance(a, list) or isinstance(b, list):
            return None
        names = V.free(a) | V.free(b)
        if not names or not names <= set(COORDS) | {"a", "b", "c", "r", "h"}:
            return None
        self.conds.append((a, b))
        return given("problem")

    def _condition(self, r):
        names = set().union(*(T.free(x) for x in r["e"]))
        if len(names) != 1:
            return None
        x = next(iter(names))
        ends = {}
        for a, b, o in zip(r["e"], r["e"][1:], r["o"]):
            if a == T.sym(x):
                ends["lo" if o in (">", ">=") else "hi"] = b
            elif b == T.sym(x):
                ends["hi" if o in (">", ">=") else "lo"] = a
        if "lo" in ends and "hi" in ends:
            self.only = (x, ends["lo"], ends["hi"])
        self.assume.append(r)
        return given("problem")

    # ---- comparing --------------------------------------------------------------------------

    def interval(self, names):
        if not self.only or self.only[0] not in names:
            return None
        lo, hi = constant_value(self.only[1]), constant_value(self.only[2])
        if lo is None or hi is None or is_inf(lo) or is_inf(hi):
            return None
        q = lambda v: Fraction(int(mp.nint(v * 10 ** 6)), 10 ** 6)  # noqa: E731
        return self.only[0], q(lo), q(hi)

    def equal(self, a, b, positive=()):
        """('same' | 'differs' | 'unknown', result, component)"""
        if isinstance(a, list) != isinstance(b, list):
            if isinstance(b, dict) and b["t"] == "dne":
                raise Unknown("shape")
            raise V.Shape("shape")
        if isinstance(a, list):
            if len(a) != len(b):
                if {len(a), len(b)} == {2, 3}:
                    a, b = V.pad(a), V.pad(b)
                else:
                    raise V.Shape("shape")
            state, last = "same", None
            for k, (p, q) in enumerate(zip(a, b)):
                s, res, _ = self.equal(p, q, positive)
                if s == "differs":
                    return s, res, k
                if s == "unknown":
                    state, last = s, res
            return state, last, None
        if a == b:
            return "same", None, None
        only = self.interval(T.free(a) | T.free(b))
        res = compare(a, b, [r for r in self.assume if not (only and only[0] in T.free(r["e"][0]) | T.free(r["e"][-1]))], only, positive, strict_domain=False)
        return ("same" if res.kind == "same" else "differs" if res.kind == "differs" else "unknown"), res, None

    def pair(self, raw_a, raw_b):
        a, b = self.value(raw_a), self.value(raw_b)
        loose = V.free(b) - V.free(a) - set(COORDS) - {self.curve[0] if self.curve else "t", "t", MULTIPLIER}
        if any(n not in self.fresh for n in loose):
            return unsure("new_symbol", name=sorted(loose)[0])
        state, res, k = self.equal(a, b)
        if state == "same":
            return right("same", points=res.points if res else 1, notes=[])
        if state == "unknown":
            return unsure("rounded" if res.why == "rounded" else "unknown")
        if any(m.get("n") in ("g", "F") and self.lookup(m["n"], own=True) is None for m in T.walk(raw_a)) and self._multiple(a, b):
            return unsure("unknown")  # x^2 + 4y^2 - 4 for the constraint x^2/4 + y^2 = 1
        if any(m.get("n") in ("g", "F") and self.lookup(m["n"], own=True) is None for m in T.walk(raw_a)) and self.equal(V.neg(a), b)[0] == "same":
            return right("same", points=5, notes=[])  # nobody said whether F is left minus right or right minus left
        names = V.free(a) | V.free(b)
        if not self.interval(names) and len(names) == 1 and self.equal(a, b, positive=tuple(names))[0] == "same":
            return unsure("sign", name=next(iter(names)))  # sqrt(t^2) = t holds for t >= 0 only
        v = wrong("differs", proof=self.proof(res, k), pair=(a, b), env=res.env)
        kind = self.diagnose(raw_a, a, b)
        if kind:
            v.d["kind"] = kind
        if k is not None:
            v.d["component"] = k
        fix = self.short(raw_a, a)
        if fix is not None:
            v.d["fix"] = fix
        return v

    def _multiple(self, a, b):
        """Is b a constant times a?"""
        rows = list(zip(a, b)) if isinstance(a, list) and isinstance(b, list) and len(a) == len(b) else [(a, b)]
        if any(isinstance(p, list) or isinstance(q, list) for p, q in rows):
            return False
        return any(self.equal(q, T.mul(p, c))[0] == "same" for c in (T.num(2), T.num(4), T.num(3), T.num(6), T.num(8), T.num(9), T.num(12), T.num(36), T.div(T.num(1), T.num(2)), T.div(T.num(1), T.num(4)), T.num(-1)) for p, q in [rows[0]] if all(self.equal(y, T.mul(x, c))[0] == "same" for x, y in rows))

    def proof(self, res, k=None):
        at = [{"name": n, "value": show(q)} for n, q in sorted(res.env.items())]
        p = {"type": "component" if k is not None else "values", "at": at, "left": show(res.a), "right": show(res.b), "truth": True}
        if k is not None:
            p["row"] = k + 1
        return p

    def short(self, raw, v):
        """The right value of the side, when it is short enough to be read."""
        parts = v if isinstance(v, list) else [v]
        out = []
        for c in parts:
            s = attempt(2, _tidy_value, c)
            if s is None:
                return None
            out.append(s)
        got = V.tree(out) if isinstance(v, list) else out[0]
        return got if sum(1 for _ in T.walk(got)) <= 60 else None

    def diagnose(self, raw, a, b):
        """The name of a well known mistake that gives exactly this result."""
        def same_as(v):
            try:
                return self.equal(v, b)[0] == "same"
            except Unknown:
                return False
        tests = []
        t = raw["t"]
        whole = raw
        if t == "fn" and raw["n"] == "abs":
            v = self.value(raw["a"][0])
            if isinstance(v, list):
                tests.append(("norm_no_root", V.square(v)))
                tests += [("norm_component", V.norm(v[:k] + v[k + 1:])) for k in range(len(v)) if len(v) > 1]
                tests.append(("norm_sum", T.add(*v)))
        name = raw.get("n") if t in ("call", "sym", "prime", "partial") else None
        at = lambda v: self.placed(v, [self.curve[0]], raw.get("at"), self.value) if raw.get("at") else v  # noqa: E731
        if self.curve and name in ("T", "N", "B") and t != "prime" and name not in self.funcs:
            fr = self.frame()
            if name == "T":
                tests.append(("not_unit", at(fr["r1"])))
            if name == "N":
                tests += [("not_unit", at(V.diff(fr["T"], self.curve[0]))), ("not_unit", at(fr["r2"])), ("normal_from_second", at(V.over(fr["r2"], V.norm(fr["r2"]))))]
            if name == "B" and "cross" in fr:
                tests += [("not_unit", at(fr["cross"])), ("cross_order", at(V.neg(fr["B"])))]
        if self.curve and name == "kappa":
            fr = self.frame()
            c = V.norm(fr["cross"])
            tests += [("curvature_power", at(T.div(c, T.pow_(fr["speed"], T.num(k))))) for k in (1, 2)] + [("curvature_power", at(c)), ("curvature_second", at(V.norm(fr["r2"])))]
            tests.append(("curvature_speed", at(V.norm(V.diff(fr["T"], self.curve[0])))))
        if t == "cross" and isinstance(a, list) and len(a) == 3:
            tests += [("cross_sign", [a[0], T.neg(a[1]), a[2]]), ("cross_order", V.neg(a))]
            p, q = self.value(raw["a"]), self.value(raw["b"])
            if isinstance(p, list) and isinstance(q, list):
                tests.append(("cross_products", [T.mul(c, d) for c, d in zip(V.pad(p), V.pad(q))]))
        if t == "grad" and isinstance(a, list):
            tests.append(("gradient_order", a[::-1]))
        if t == "partial":
            tests += self._partial_slips(raw)
        if t == "ddir":
            u, g = self.value(raw["u"]), self.value({"t": "grad", "a": raw["a"], "at": raw["at"]})
            if isinstance(u, list):
                tests.append(("direction_unit", V.dot(g, u)))
        if t == "int" and self.curve:
            pass
        for kind, v in tests:
            if attempt(2, same_as, v, default=False):
                return kind
        del whole
        return None

    def _partial_slips(self, raw):
        """f_x with y treated as if it moved along, or the other variable's derivative."""
        got = self.lookup(raw["n"]) if raw["n"] else None
        if not got:
            return []
        params, body = got[0] or self.coords(V.free(got[1])), got[1]
        put = lambda v: self.placed(v, params, raw.get("at"), self.value)  # noqa: E731
        out = []
        if len(raw["xs"]) == 1:
            x = raw["xs"][0]
            out += [("partial_other", put(V.diff(body, y))) for y in params if y != x]
            out.append(("partial_constant", put(T.add(*[V.diff(body, y) for y in params]))))
            if body["t"] == "add":
                # a term without x kept instead of dropped
                for c in body["a"]:
                    if x not in T.free(c):
                        out.append(("partial_constant", put(T.add(V.diff(body, x), c))))
                        out += [("partial_constant", put(T.add(V.diff(body, x), V.diff(c, y)))) for y in params if y in T.free(c)]
        elif len(set(raw["xs"])) > 1:
            out += [("partial_mixed", put(V.diff(V.diff(body, y), y))) for y in set(raw["xs"])]
        return out

    # ---- points where the gradient condition holds ---------------------------------------------

    def points(self):
        """[(values of the letters, multiplier or None)], complete, or None when we can't find them all."""
        if self._points == "new":
            self._points = attempt(6, self._find_points)
        return self._points

    def _find_points(self):
        name = self.main
        if name is None or name not in self.funcs:
            return None
        params, body = self.funcs[name]
        xs = [symbol(p) for p in params]
        f = to_sympy(body)
        gs = [to_sympy(a) - to_sympy(b) for a, b in self.conds]
        lams = [sp.Symbol(f"m{k}", real=True) for k in range(len(gs))]
        eqs = [sp.diff(f, x) - sum(m * sp.diff(g, x) for m, g in zip(lams, gs)) for x in xs] + gs
        eqs = [sp.together(e).as_numer_denom()[0] for e in eqs]
        if not all(e.is_polynomial(*xs, *lams) for e in eqs) or any(e.free_symbols - set(xs) - set(lams) for e in eqs):
            return None
        if gs and len(gs) == 1:
            # points where the constraint itself has no direction would be extra candidates
            flat = sp.solve([sp.diff(gs[0], x) for x in xs] + gs, xs, dict=True)
            if flat:
                return None
        found = sp.solve(eqs, [*xs, *lams], dict=True)
        out = []
        for sol in found:
            vals = [sol.get(x) for x in (*xs, *lams)]
            if any(v is None or v.free_symbols for v in vals):
                return None
            nums = [sp.N(v, 40) for v in vals]
            if any(abs(sp.im(v)) > sp.Float("1e-25") for v in nums):
                continue
            nums = [mpf(sp.Float(sp.re(v), 40)._mpf_) for v in nums]
            env = dict(zip(params, nums))
            if any(rel_truth(r, env)[0] is False for r in self.assume if set().union(*(T.free(e) for e in r["e"])) <= set(params)):
                continue
            exact = dict(zip(params, [sp.nsimplify(v) if v.is_Float else v for v in vals]))
            out.append((env, nums[len(xs)] if len(gs) == 1 else None, exact))
        return out

    def extremal(self):
        """critical points are what the lines are about"""
        return self.main is not None and self.main in self.funcs and (self.goal in ("extrema", "critical") or bool(self.conds) or self.goal is None and self.curve is None)

    def _env(self, p, flip):
        env, m, _ = p
        if m is None:
            return dict(env)
        try:
            return {**env, MULTIPLIER: flip(m)}
        except ZeroDivisionError:
            return dict(env)

    def _alternative_holds(self, alt, env):
        out = True
        for r in alt:
            try:
                sides = [self.value(e) for e in r["e"]]
            except Unknown:
                return None
            if len(sides) == 1:
                if not isinstance(sides[0], list):
                    return None
                sides = [[T.sym(c) for c in self.funcs[self.main][0]], sides[0]]
                r = {"e": sides, "o": ["="]}
            if any(isinstance(q, list) for q in sides):
                if not all(isinstance(q, list) and len(q) == len(sides[0]) for q in sides) or set(r["o"]) != {"="}:
                    return None
                rows = [{"e": list(c), "o": r["o"]} for c in zip(*sides)]
            else:
                rows = [{"e": sides, "o": r["o"]}]
            for q in rows:
                got = rel_truth(q, env)[0]
                if got is False:
                    return False
                if got is None:
                    out = None
        return out

    def _holds_at(self, s, env):
        got = [self._alternative_holds(alt, env) for alt in s["or"]]
        return True if True in got else None if None in got else False

    def by_points(self, i, s):
        """The line must be true at every point that solves the problem."""
        pts = self.points()
        if not pts:
            return unsure("unknown" if pts is None else "no_points")
        names = set()
        for alt in s["or"]:
            for r in alt:
                for e in r["e"]:
                    names |= V.free(self.value(e))
        params = set(self.funcs[self.main][0])
        if names - params - {MULTIPLIER}:
            return unsure("new_symbol", name=sorted(names - params - {MULTIPLIER})[0])
        flips = self.flips if MULTIPLIER in names else self.flips[:1]
        if MULTIPLIER in names and len(self.conds) != 1:
            return unsure("unknown")
        table = [[self._holds_at(s, self._env(p, f)) for p in pts] for f in flips]
        if None in table[0]:
            return unsure("unknown")
        table = [[v is True for v in row] for row in table]  # 1/m does not exist for m = 0
        good = [f for f, row in zip(flips, table) if all(row)]
        extra = self._not_a_point(s, i)
        if extra:
            return extra
        if good:
            if MULTIPLIER in names:
                self.flips = good
            return right("at_points", points=len(pts), notes=[])
        best = max(range(len(flips)), key=lambda k: sum(table[k]))
        row = table[best]
        lost = [p for p, ok in zip(pts, row) if not ok]
        if any(row):
            kept = [p for p, ok in zip(pts, row) if ok]
            if self._covered(i, lost, flips[best]):
                return right("case", points=len(kept), notes=["case"])
            if {self._height(p) for p in lost} <= {self._height(p) for p in kept}:
                return unsure("other_point", at=self._where(lost[0]))
            return wrong("lost", kind="lost_point", proof={"type": "lost_point", "at": self._where(lost[0]), "value": self._height(lost[0])})
        p = min(pts, key=lambda q: sum(len(str(v)) for v in q[2].values()))
        return wrong("differs", proof={"type": "point_fails", "at": self._where(p), **self._sides(s, self._env(p, flips[best]))})

    def _height(self, p):
        try:
            return show(ev(self.funcs[self.main][1], p[0]))
        except (Unknown, Undefined):
            return "?"

    def _where(self, p):
        return [{"name": k, "value": sp.latex(v) if len(str(v)) < 24 else show(p[0][k])} for k, v in p[2].items()]

    def _sides(self, s, env):
        """What the two sides of the first relation are worth at a point."""
        for r in s["or"][0]:
            for a, b in zip(r["e"], r["e"][1:]):
                try:
                    p, q = self.value(a), self.value(b)
                    for x, y in zip(*(v if isinstance(v, list) else [v] for v in (p, q))):
                        u, w = ev(x, env), ev(y, env)
                        if same(u, w) is False:
                            return {"left": show(u), "right": show(w)}
                except (Unknown, Undefined):
                    continue
        return {}

    def _covered(self, i, lost, flip):
        """Every lost point is treated on some other line that is about single cases."""
        pts = self.points()
        for p in lost:
            for k, s in enumerate(self.lines):
                if k == i or not s or s["empty"] or k < self.hidden:
                    continue
                try:
                    got = [self._holds_at(s, self._env(q, flip)) for q in pts]
                    if got[pts.index(p)] is True and False in got:
                        break
                    if any(r["e"][0]["t"] == "call" and self._is_at(r["e"][0], p) for alt in s["or"] for r in alt):
                        break  # f(2, -2) = -4
                except Unknown:
                    continue
            else:
                return False
        return True

    def _is_at(self, call, p):
        try:
            at = self.value(call["at"])
            return isinstance(at, list) and all(same(ev(c, {}), p[0][n]) is True for c, n in zip(at, self.funcs[self.main][0]))
        except (Unknown, Undefined, KeyError):
            return False

    def _full_points(self, s):
        """[(values, alternative)] for alternatives that fix every coordinate."""
        params = self.funcs[self.main][0]
        out = []
        for alt in s["or"]:
            env = {}
            for r in alt:
                sides = [self.value(e) for e in r["e"]]
                if len(sides) == 1 and isinstance(sides[0], list):
                    env.update(zip(params, sides[0]))
                elif len(sides) == 2 and isinstance(sides[0], list) and isinstance(sides[1], list):
                    env.update({a["n"]: b for a, b in zip(*sides) if a["t"] == "sym"})
                elif len(sides) == 2 and not isinstance(sides[0], list) and sides[0]["t"] == "sym":
                    env[sides[0]["n"]] = sides[1]
                else:
                    env = None
                    break
            if env and set(params) <= set(env):
                nums = {p: constant_value(env[p]) for p in params}
                if all(isinstance(v, mpf) for v in nums.values()):
                    out.append((nums, {p: env[p] for p in params}))
        return out

    def _not_a_point(self, s, i):
        pts = self.points()
        try:
            full = self._full_points(s)
        except Unknown:
            return None
        for nums, trees in full:
            if any(all(same(nums[n], p[0][n]) is True for n in nums) for p in pts):
                continue
            at = [{"name": n, "value": show(v)} for n, v in nums.items()]
            for a, b in self.conds:
                u, w = ev(a, nums), ev(b, nums)
                if same(u, w) is False:
                    return wrong("added", kind="off_constraint", proof={"type": "off_constraint", "at": at, "left": show(u), "right": show(w)})
            if i == self.last_line and not any(rel_truth(r, nums)[0] is False for r in self.assume):
                g = [ev(V.diff(self.funcs[self.main][1], n), nums) for n in nums]
                return wrong("added", proof={"type": "not_critical", "at": at, "vector": [show(c) for c in g], "constrained": bool(self.conds)})
        return None

    # ---- lines and planes --------------------------------------------------------------------------

    def aim(self):
        """(a point, a direction or a normal) that the wanted line or plane has. Raises Unknown when the problem doesn't fix it."""
        goal = self.goal
        if self.curve and goal in ("tangent_line", "normal_plane", "osculating_plane") or self.curve and goal == "normal_line" and len(self.curve[1]) == 2:
            x, comps = self.curve
            t0 = self.t0 if self.t0 is not None else self._parameter()
            put = {x: t0}
            fr = self.frame()
            p = V.swap(comps, put)
            d = V.swap(fr["cross"] if goal == "osculating_plane" else fr["r1"], put)
            if goal == "normal_line":
                return p, [T.neg(d[1]), d[0]], d
            if goal == "tangent_line" and len(d) == 2:
                return p, d, [T.neg(d[1]), d[0]]
            return p, d, d
        if goal in ("tangent_plane", "normal_line", "tangent_line"):
            if self.point is None:
                raise Unknown("point")
            p = list(self.point)
            if len(self.conds) == 1 and (self.main is None or len(p) == len(V.free(self.conds[0][0]) | V.free(self.conds[0][1]))):
                g = V.sub(*self.conds[0])
                params = list(COORDS[: len(p)])
            elif self.main:
                params, body = self.funcs[self.main]
                if len(params) == 2 and goal != "tangent_line":
                    height = V.swap(body, dict(zip(params, p[:2])))
                    p = [*p[:2], height]
                    g, params = T.sub(body, T.sym("z")), [*params, "z"]
                else:
                    g = body
            else:
                raise Unknown("surface")
            n = V.swap([V.diff(g, c) for c in params], dict(zip(params, p)))
            if goal == "tangent_line" and len(n) == 2:
                return p, [T.neg(n[1]), n[0]], n
            if goal == "tangent_line":
                raise Unknown("tangent line of a surface")
            return p, n, n
        raise Unknown("goal")

    def _parameter(self):
        """The parameter value of the given point on the curve."""
        if self.point is None:
            raise Unknown("point")
        x, comps = self.curve
        tries = [T.num(k) for k in range(-6, 7)] + [T.num(Fraction(k, 2)) for k in (-3, -1, 1, 3)]
        tries += [T.div(T.mul(T.num(k), {"t": "const", "n": "pi"}), T.num(m)) for m in (1, 2, 3, 4, 6) for k in range(-6, 13) if k]
        hits = []
        for t in tries:
            try:
                if all(same(ev(T.substitute(c, {x: t}), {}), ev(p, {})) is True for c, p in zip(comps, self.point)):
                    hits.append(t)
            except (Unknown, Undefined):
                continue
        lo = self.interval({x})
        hits = [h for h in hits if not lo or to_mpf(lo[1]) - mpf("1e-5") <= ev(h, {}) <= to_mpf(lo[2]) + mpf("1e-5")]
        if not hits:
            raise Unknown("point")
        return min(hits, key=lambda h: abs(ev(h, {})))

    def _numbers(self, v):
        return [ev(c, {}) for c in v]

    def shape(self, s):
        """Judges an equation of a line or a plane, or None when the statement is not one."""
        if s["empty"] or len(s["or"]) != 1:
            return None
        rels = s["or"][0]
        p, d, n = self.aim()
        p, d, n = self._numbers(p), self._numbers(d), self._numbers(n)
        # x, y, z are the coordinates of a point of the plane here, not the height f(x, y)
        away = {c: self.funcs.pop(c) for c in COORDS if c in self.funcs}
        try:
            return self._shape(rels, p, d, n)
        finally:
            self.funcs.update(away)

    def _shape(self, rels, p, d, n):
        if all(same(c, mpf(0)) is True for c in n):
            raise Unknown("no direction")
        dim = len(p)
        param = self._line_parts(rels, dim)
        if param is not None:
            if self.goal in PLANES:
                return None
            q, w = param
            if all(same(c, mpf(0)) is True for c in w):
                return None
            if not _parallel(w, d):
                kind = "tangent_uses_curve" if _parallel(w, p) else None
                return wrong("direction", kind=kind or "line_direction", proof={"type": "direction", "expected": [show(c) for c in d], "vector": [show(c) for c in w], "goal": self.goal})
            if not _parallel([a - b for a, b in zip(q, p)], d, zero=True):
                return wrong("point", kind="line_point", proof={"type": "off_line", "expected": [show(c) for c in p], "goal": self.goal, "vector": [show(c) for c in q]})
            return right("aim", points=2, notes=[])
        rows = [(a, b) for r in rels if r["o"] and set(r["o"]) == {"="} for a, b in zip(r["e"], r["e"][1:])]
        if not rows:
            return None
        names = list(COORDS[:dim])
        planes = []
        for a, b in rows:
            a, b = self.value(a), self.value(b)
            if isinstance(a, list) or isinstance(b, list):
                return None
            g = V.sub(a, b)
            if not T.free(g) or not T.free(g) <= set(names):
                return None
            grad = [V.diff(g, c) for c in names]
            # flat: the derivative does not move
            here, there = {c: mpf("0.37") * (k + 1) for k, c in enumerate(names)}, {c: mpf("-1.9") - k for k, c in enumerate(names)}
            try:
                m, m2 = [ev(c, here) for c in grad], [ev(c, there) for c in grad]
                value = ev(g, dict(zip(names, p)))
            except (Undefined, Unknown):
                return None
            if any(same(u, w) is not True for u, w in zip(m, m2)) or all(same(c, mpf(0)) is True for c in m):
                return None
            planes.append((m, value, a, b))
        flat = self.goal in PLANES or dim == 2
        if flat:
            if len(planes) != 1:
                return None
            m, value, a, b = planes[0]
            if not _parallel(m, n):
                return wrong("direction", kind=self._normal_slip(m, n), proof={"type": "normal", "expected": [show(c) for c in n], "vector": [show(c) for c in m], "goal": self.goal})
            if same(value, mpf(0)) is not True:
                at = dict(zip(names, p))
                return wrong("point", kind="plane_point", proof={"type": "off_plane", "at": [{"name": c, "value": show(v)} for c, v in at.items()], "left": show(ev(a, at)), "right": show(ev(b, at)), "goal": self.goal})
            return right("aim", points=2, notes=[])
        # (x-1)/1 = (y-1)/2 = (z-1)/3 : every equality has to contain the whole line
        for m, value, a, b in planes:
            along = mp.fsum(u * w for u, w in zip(m, d))
            if same(value, mpf(0)) is not True:
                at = dict(zip(names, p))
                return wrong("point", kind="line_point", proof={"type": "off_plane", "at": [{"name": c, "value": show(v)} for c, v in at.items()], "left": show(ev(a, at)), "right": show(ev(b, at)), "goal": self.goal})
            if same(along, mpf(0)) is not True:
                return wrong("direction", kind="line_direction", proof={"type": "direction", "expected": [show(c) for c in d], "goal": self.goal})
        return right("aim", points=2, notes=[]) if len(planes) >= dim - 1 else unsure("half_line")

    def _normal_slip(self, m, n):
        if len(m) == 3 and _parallel([m[0], m[1], -m[2]], n):
            return "plane_sign"
        return "plane_normal"

    def _line_parts(self, rels, dim):
        """(point, direction) of (1, 2, 3) + s(4, 5, 6), of l(s) = ... or of x = 1 + 4s, y = ..., z = ..."""
        v = None
        names = [r["e"][0].get("n") if r["o"] == ["="] and r["e"][0]["t"] == "sym" else None for r in rels]
        if len(rels) == dim and names == list(COORDS[:dim]):
            v = [self.value(r["e"][1]) for r in rels]
            if any(isinstance(c, list) for c in v):
                return None
        elif len(rels) == 1:
            r = rels[0]
            left = r["e"][0]
            named = left["t"] == "vec" and all(c["t"] == "sym" for c in left["a"]) or left["t"] in ("call", "sym")
            if r["o"] and not named:
                return None
            if left["t"] in ("call", "sym") and r["o"] and (left["n"] in self.funcs or left["n"] in AUTO or left["n"] in self.vals):
                return None
            v = self.value(r["e"][-1])
        if not isinstance(v, list) or len(v) != dim or len(V.free(v)) != 1:
            return None
        s = next(iter(V.free(v)))
        if s in COORDS:
            return None
        try:
            a, b, c = ([ev(q, {s: mpf(k)}) for q in v] for k in (0, 1, 3))
        except (Undefined, Unknown):
            return None
        d = [q - p for p, q in zip(a, b)]
        if any(same(p + 3 * w, q) is not True for p, w, q in zip(a, d, c)):
            return None
        return a, d

    # ---- arc length -----------------------------------------------------------------------------------

    def arc(self):
        if not self.curve or not self.only or self.only[0] != self.curve[0]:
            raise Unknown("no interval")
        x, lo, hi = self.only
        speed = self.frame()["speed"]
        short = attempt(1.5, _short_root, V.square(self.frame()["r1"]))
        if short is not None and self.equal(speed, short)[0] == "same":
            speed = short
        return {"t": "int", "a": speed, "x": x, "lo": lo, "hi": hi}

    def length(self, raw, answer):
        """raw is claimed to be the arc length."""
        want = self.arc()
        got = self.value(raw)
        if isinstance(got, list):
            return wrong("differs", kind="length_vector", proof={"type": "length_vector"}) if T.has(raw, "int") else unsure("shape")
        if V.free(got):
            return unsure("unknown")
        state, res, _ = self.equal(want, got)
        if state == "same":
            return right("aim", points=1, notes=[])
        if state == "unknown":
            return unsure("rounded" if res.why == "rounded" else "unknown")
        if getattr(self, "last_line", None) is not None and self.step_at < self.last_line and any(self.equal(want, T.mul(got, T.num(k)))[0] == "same" for k in (4, 8)):
            return unsure("unknown")  # one quarter of a symmetric curve, to be multiplied afterwards
        x, lo, hi = self.only
        kind = None
        for name, body in (("length_position", V.norm(self.curve[1])), ("length_no_root", V.square(self.frame()["r1"]))):
            if attempt(2, lambda b=body: self.equal({**want, "a": b}, got)[0] == "same", default=False):
                kind = name
        if raw["t"] == "int" and raw["lo"] and kind is None:
            ends = [self.value(raw[k]) for k in ("lo", "hi")]
            if any(self.equal(p, q)[0] == "differs" for p, q in zip(ends, (lo, hi))):
                kind = "length_bounds"
        return wrong("differs", kind=kind, proof={"type": "length", "left": show(res.a), "right": show(res.b)}, fix=want)

    # ---- the student's model ----------------------------------------------------------------------------

    def modelling(self, s):
        """Word problems: the first equations are compared with the model we know."""
        if s["empty"] or len(s["or"]) != 1:
            return None
        verdicts = []
        for r in s["or"][0]:
            if not r["o"] or set(r["o"]) != {"="}:
                return None
            left, sides = r["e"][0], r["e"]
            name = left.get("n") if left["t"] in ("call", "sym") else None
            body = None
            if self.main and len(sides) == 2 and (left["t"] == "sym" and name == self.main or left["t"] == "call" and (name not in self.funcs or name == self.main) and self._params(left) == self.funcs[self.main][0]):
                body, want = sides[1], self.funcs[self.main][1]
                got = self.value(body)
                if isinstance(got, list):
                    return None
                state, res, _ = self.equal(want, got)
                key = "main"
                for q in self.also if state != "same" else ():
                    other = self.value(q["or"][0][0]["e"][-1])
                    if self.equal(other, got)[0] == "same":
                        state = "same"
                        self.funcs[self.main] = (self.funcs[self.main][0], other)
                        self._points = "new"
            elif len(sides) == 2 and self.conds:
                a, b = self.value(sides[0]), self.value(sides[1])
                if isinstance(a, list) or isinstance(b, list) or not (V.free(a) | V.free(b)) <= set(COORDS) | {"r", "h"} or not V.free(a) | V.free(b):
                    return None
                state, res, key = "unknown", None, "conds"
                for p, q in self.conds:
                    if _same_equation(T.sub(a, b), T.sub(p, q)):
                        state = "same"
            else:
                return None
            if state == "same":
                self.modelled.add(key)
                if key == "main" and name:
                    self.fresh.add(name)
                    self.funcs[name] = self.funcs[self.main]
                verdicts.append(right("model", points=1, notes=[]))
                continue
            trap = self.trapped(r)
            if trap is not None:
                verdicts.append(wrong("model", trap=trap, proof={"type": "model"}))
            elif key == "main" and state == "differs":
                verdicts.append(wrong("model", proof={"type": "model_function", **{k: v for k, v in self.proof(res).items() if k != "type"}}))
            elif key == "conds":
                return None  # not a set-up but a step; judged like any other
            else:
                verdicts.append(unsure("model"))
        return _worst(verdicts)

    def _known_sides(self, r):
        """V(x, y) = xy counts as xy when V is only a name for it."""
        e = r["e"]
        if len(e) > 1 and (e[0]["t"] == "call" and self._params(e[0]) or e[0]["t"] == "sym" and self.lookup(e[0]["n"]) is None and e[0]["n"] not in COORDS):
            e = e[1:]
        return [self.value(c) for c in e]

    def trapped(self, r):
        """Which of the known wrong set-ups this line is, or None."""
        try:
            mine = self._known_sides(r)
        except Unknown:
            return None
        for k, s in enumerate(self.traps):
            for alt in s["or"]:
                for q in alt:
                    try:
                        theirs = self._known_sides(q)
                        if len(theirs) == 1:
                            if any(type(m) is type(theirs[0]) and self.equal(theirs[0], m)[0] == "same" for m in mine[-2:]):
                                return k
                        elif not any(isinstance(v, list) for v in (*mine, *theirs)) and len(mine) >= 2 and _same_equation(T.sub(mine[0], mine[1]), T.sub(theirs[0], theirs[1])):
                            return k
                    except Unknown:
                        continue
        return None

    # ---- judging -----------------------------------------------------------------------------------------

    def step(self, i, s):
        readable = [k for k, q in enumerate(self.lines) if q]
        self.last_line = readable[-1]
        self.step_at = i
        if i < self.hidden:
            v = self.problem(s)
            if v is None:
                raise Unknown("problem")
            if self.funcs or self.curve or self.conds:
                self.prev = None
            return v
        if not self.started and not self.hidden:
            keep = i > 0 and not self._adds(s) or self._claims_known(s)
            v = None if keep else self.problem(s)
            if v is not None:
                return v
            if i == 0 and self.goal is None and not s["empty"] and s["or"] and s["or"][0][0]["o"]:
                self.started = True
                r = s["or"][0][0]
                if set(r["o"]) == {"="}:
                    self.prev = r["e"][0]
                    return self.chain(r["e"][0], r["e"][1:])
        self.started = True
        if self.model and i == self.hidden:
            for r in (r for alt in s["or"] for r in alt):
                k = self.trapped(r)
                if k is not None:
                    return wrong("model", trap=k, proof={"type": "model"})
        v = self.judge(i, s)
        if v.status == "wrong" and "trap" not in v.d and self._open_to_reading(i, s, v):
            v = unsure("unknown")
            for r in (r for alt in s["or"] for r in alt):
                if r["e"][0]["t"] == "sym" and r["e"][0]["n"] in self.vals:
                    del self.vals[r["e"][0]["n"]]  # it has a new value we did not check
            if s["lead"] == "=":
                self.prev = None
        if v.status in ("given", "right") and self._not_what_the_name_says(s):
            v = unsure("unknown")
        if v.status == "wrong" and self.traps and "trap" not in v.d and s["or"]:
            for alt in s["or"]:
                for r in alt:
                    k = self.trapped(r)
                    if k is not None:
                        v.d["trap"] = k
        return v

    def _open_to_reading(self, i, s, v):
        """True when the line is right under a reading we did not try, so it must not be called wrong."""
        try:
            return self._readings(i, s, v)
        except (Unknown, Undefined, V.Shape, TypeError, ValueError, ZeroDivisionError, KeyError, IndexError):
            return True

    def _given_point(self):
        put = {}
        if self.point is not None:
            put.update(zip(COORDS, self.point))
        if self.t0 is not None:
            put[self.curve[0] if self.curve else "t"] = self.t0
        if self.curve and self.t0 is not None and self.point is None:
            for c, e in zip(COORDS, self.curve[1]):
                if self.curve[0] not in COORDS:
                    put[c] = T.substitute(e, {self.curve[0]: self.t0})
        if self.main in self.funcs and "x" in put and "y" in put and self.funcs[self.main][0] == ["x", "y"]:
            put.setdefault("z", T.substitute(self.funcs[self.main][1], put))
        return put

    def _substitutions(self, i):
        """x = 5 - 2y written by the student: from then on things hold on the constraint."""
        put = dict(self.known)
        for q in self.lines[self.hidden: i]:
            for r in (r for alt in (q or {"or": []})["or"] for r in alt):
                left = r["e"][0]
                if r["o"] == ["="] and left["t"] == "sym" and left["n"] in COORDS:
                    try:
                        body = self.value(r["e"][1])
                    except (Unknown, Undefined, V.Shape):
                        continue
                    if not isinstance(body, list) and V.free(body) and left["n"] not in V.free(body):
                        put[left["n"]] = body
        return put if self.conds else {}

    def _same(self, p, q):
        return self.equal(p, q)[0] == "same"

    def _link(self, a, b, point, puts):
        """Is a = b right: as it stands, at the given point, or on the constraint?"""
        a, b = self.value(a), self.value(b)
        rows = list(zip(a, b)) if isinstance(a, list) and isinstance(b, list) and len(a) == len(b) else [(a, b)]
        for p, q in rows:
            if isinstance(p, list) or isinstance(q, list):
                return False
            if self._same(p, q):
                continue
            # a formula set equal to its value at the given point
            if point and (not V.free(p) or not V.free(q)) and self._same(T.substitute(p, point), T.substitute(q, point)):
                continue
            if puts and self._same(T.substitute(p, puts), T.substitute(q, puts)):
                continue
            return False
        return True

    def _readings(self, i, s, v):
        proof = v.d.get("proof") or {}
        kind = proof.get("type")
        rels = [r for alt in s["or"] for r in alt]
        point = self._given_point()
        if (self.point is not None or self.t0 is not None) and self.goal is None and kind in ("point_fails", "lost_point", "not_critical"):
            return True  # a question about one point, not a search for extrema
        if kind == "off_constraint" and i != self.last_line and any(str(q["value"]) == "0" for q in proof["at"]):
            return True  # x = 0 => y = 0: a case being ruled out
        if any(e["t"] == "call" and self.main and e["n"] == self.main and not V.free(self.value(r["e"][-1])) for r in rels for e in r["e"][:1]) and kind == "point_fails":
            return True  # f(x, y) = 0 is a level set, not a claim about the extrema
        if s["lead"] == "=" and any(T.has(e, "int", "lim") for r in rels for e in r["e"]) and self.prev is not None and not T.has(self.prev, "int", "lim", "lim2"):
            return True  # the line before was a substitution, not the start of this chain
        if any(e["t"] == "add" and any(m["t"] == "lim2" for m in e["a"]) for e in ([self.prev] if self.prev is not None else []) + [e for r in rels for e in r["e"]]):
            return True  # lim x^2 + y^2: how far the limit reaches
        puts = self._substitutions(i)
        equalities = bool(rels) and all(r["o"] and set(r["o"]) == {"="} for r in rels)
        if equalities and (point or puts) and not (s.get("label") and kind in ("direction", "normal", "off_plane", "off_line")):
            try:
                if all(self._link(a, b, point, puts) for r in rels for a, b in zip(r["e"], r["e"][1:])):
                    return True
            except (Unknown, Undefined, V.Shape):
                pass
        if (self.point is not None or self.t0 is not None) and kind in ("direction", "normal") and not s.get("label") and self._restates(rels, point):
            return True  # x = 1, y = 1, z = 1 is the point itself
        if self.curve and any(r["e"][0]["t"] == "call" and r["e"][0]["n"] in ("r", "T", "N") and r["e"][0]["at"]["t"] == "sym" and r["e"][0]["at"]["n"] != self.curve[0] for r in rels):
            return True  # r(s) = ...: a line or a new parameter under an old name
        if kind == "lost_point" and self.conds and any(len(r["e"]) > 2 and all(c["t"] == "sym" and c["n"] in COORDS for c in r["e"]) for q in self.lines[: i + 1] for alt in (q or {"or": []})["or"] for r in alt) and any(str(q["value"]) == "0" for q in proof["at"]):
            return True  # the points with a zero coordinate are often excluded without saying so
        parameters = {m for r in rels for c in r["e"] for m in T.free(c)} & {"a", "b", "c", "R"}
        if parameters and all(r["o"] and set(r["o"]) == {"="} for r in rels) and all(self.equal(self.value(a), self.value(b), positive=tuple(sorted(V.free(self.value(a)) | V.free(self.value(b)))))[0] == "same" for r in rels for a, b in zip(r["e"], r["e"][1:])):
            return True  # sqrt(a^2) = a for a radius
        # z - 3 = 4(x - 2) - 2(y - 1): a plane or surface through the given point, nobody said which was asked
        if point and self.goal is None and "z" in point and len(rels) == 1 and rels[0]["o"] == ["="]:
            a, b = (self.value(c) for c in rels[0]["e"])
            if not isinstance(a, list) and not isinstance(b, list) and "z" in V.free(a) | V.free(b) and V.free(a) | V.free(b) & {"x", "y"} and self._same(T.substitute(a, point), T.substitute(b, point)):
                return True
        for r in rels:
            cut = next((k for k, o in enumerate(r["o"]) if o != "="), len(r["o"]))
            e = r["e"][: cut + 1]
            name = e[0].get("n") if e[0]["t"] in ("sym", "call") else None
            if len(e) < 2:
                continue
            # A = f_xx(1, 1) = 6 after A = f_xx(0, 0) = 0, or N = r'(1) as the name of a plane's normal
            if len(e) > 2 and name and (name in self.vals and name in ("A", "B", "C", "D", "H", "Delta") or name in AUTO and self.goal in LINES + PLANES):
                if all(self._link(a, b, point, puts) for a, b in zip(e[1:], e[2:])):
                    return True
            # u = (3, 4) and later u = (3/5, 4/5)
            if name in self.vals and isinstance(self.vals[name], list):
                new = self.value(e[-1])
                if isinstance(new, list) and len(new) == len(self.vals[name]) and self._same(V.dot(new, new), ONE) and _parallel(self._numbers(new), self._numbers(self.vals[name])):
                    return True
        if self.conds and (len(rels) > 1 or any(m["t"] == "pow" and MULTIPLIER in T.free(m["a"]) for r in rels for c in r["e"] for m in T.walk(c))) and MULTIPLIER in {n for r in rels for c in r["e"] for n in T.free(c)}:
            return self._other_multiplier(rels)
        return False

    def _restates(self, rels, point):
        try:
            return bool(rels) and all(r["o"] == ["="] and r["e"][0]["t"] == "sym" and r["e"][0]["n"] in point and self._same(self.value(r["e"][1]), point[r["e"][0]["n"]]) for r in rels)
        except (Unknown, Undefined):
            return False

    def _other_multiplier(self, rels):
        """The constraint was divided by a number first, so lambda is that many times ours."""
        pts = self.points()
        if not pts:
            return True
        ratios = []
        for p in pts:
            env = self._env(p, self.flips[0])
            theirs = None
            for r in rels:
                for a, b in zip(r["e"], r["e"][1:]):
                    d = V.sub(self.value(a), self.value(b))
                    try:
                        at0, at1, at2 = (ev(d, {**env, MULTIPLIER: mpf(k)}) for k in (0, 1, 2))
                    except (Undefined, ZeroDivisionError):
                        return False  # x = 1/lambda: nothing to rescale
                    if abs(at2 - 2 * at1 + at0) > mpf(10) ** -20:
                        return True  # lambda^2 = 1: not linear, and whose lambda is not known
                    if abs(at1 - at0) < mpf(10) ** -20:
                        if abs(at0) > mpf(10) ** -20:
                            return False
                        continue
                    root = -at0 / (at1 - at0)
                    if theirs is not None and abs(root - theirs) > mpf(10) ** -20 * (1 + abs(root)):
                        return False
                    theirs = root
            if theirs is not None and abs(env[MULTIPLIER]) > mpf(10) ** -20:
                ratios.append(theirs / env[MULTIPLIER])
        return all(abs(q - ratios[0]) < mpf(10) ** -15 * (1 + abs(q)) for q in ratios[1:])

    def _not_what_the_name_says(self, s):
        """D = 13 for the Hessian test, v = (...) for the velocity, when the value is something else."""
        for r in (r for alt in s["or"] for r in alt):
            e = r["e"]
            if len(e) != 2 or e[0]["t"] != "sym" or r["o"] != ["="]:
                continue
            name = e[0]["n"]
            try:
                new = self.value(e[1])
                if name == "D" and self.main in self.funcs and self.funcs[self.main][0] == ["x", "y"]:
                    f = self.funcs[self.main][1]
                    fxx, fyy, fxy = V.diff(V.diff(f, "x"), "x"), V.diff(V.diff(f, "y"), "y"), V.diff(V.diff(f, "x"), "y")
                    hess = T.sub(T.mul(fxx, fyy), T.mul(fxy, fxy))
                    point = self._given_point()
                    if not self._same(new, hess) and not (point and self._same(new, T.substitute(hess, point))):
                        return V.free(new) != set() or not V.free(hess)
                if name == "v" and self.curve and isinstance(new, list) and V.free(new) == {self.curve[0]}:
                    speed = [V.diff(c, self.curve[0]) for c in self.curve[1]]
                    if len(speed) == len(new) and not all(self._same(p, q) for p, q in zip(new, speed)):
                        return True
            except (Unknown, Undefined, V.Shape, TypeError, ValueError):
                continue
        return False

    def _adds(self, s):
        """A later line that still belongs to the problem: a range, a point, a constraint, the first function."""
        if self.goal is not None or len(s["or"]) != 1:
            return False
        nothing = not (self.funcs or self.curve or self.conds or self.vals or self.prev)
        for r in s["or"][0]:
            e = r["e"]
            if not r["o"] or nothing or is_condition(r) or s.get("ask"):
                continue
            left = e[0]
            coords = left["t"] == "vec" and all(c["t"] == "sym" for c in left["a"])
            if len(e) == 2 and (coords or left["t"] == "sym" and (left["n"] in ("t", "t_0") or re.match(r"^[PQAM](_\d)?$", left["n"]))) and self.point is None and self.t0 is None:
                continue
            if left["t"] == "call" and self.lookup(left["n"]) is None and self.main and not self.conds and left["at"]["t"] == "vec":
                continue  # g(x, y) = x^2 + y^2 = 1 under f(x, y)
            names = set().union(*(T.free(c) for c in e))
            if self._slope(e):
                return False
            plain = not any(m["t"] in ("call", "prime", "partial", "grad", "dne", "vec", "int") for c in e for m in T.walk(c))
            if len(e) == 2 and plain and names and names <= set(COORDS) and not self.curve and len(self.conds) < 2 and (self.main and not self.conds or self.conds and not self.main):
                continue
            return False
        return True

    def _slope(self, e):
        """2x - 4 = 0 is f_x = 0, not a constraint."""
        if len(e) != 2 or self.main not in self.funcs:
            return False
        params, f = self.funcs[self.main]
        try:
            d = V.sub(self.value(e[0]), self.value(e[1]))
            return isinstance(d, dict) and any(_same_equation(d, V.diff(f, x)) for x in params)
        except Unknown:
            return False

    def _claims_known(self, s):
        """The line talks about things that can be worked out already: r'(t), f_x, T(t), |v|, f(1, 2)."""
        for alt in s["or"]:
            for r in alt:
                e = r["e"][0]
                if any(m["t"] in ("prime", "partial", "grad", "ddir", "cross", "lim2") for m in T.walk(e)):
                    return bool(self.funcs or self.curve or self.vals)
                if e["t"] == "call" and self.lookup(e["n"]):
                    return True
                if e["t"] == "sym" and e["n"] in AUTO and self.curve:
                    return True
        return s["lead"] == "=" or s.get("label") is not None

    def judge(self, i, s):
        if s.get("label") in KINDS_OF_POINT:
            return self.nature(s)
        if s.get("label"):
            self.goal = s["label"] if self.goal is None or s["label"] in LINES + PLANES else self.goal
        if s["empty"]:
            return unsure("unknown")
        if self.model:
            v = self.modelling(s)
            if v is not None:
                return v
        if s.get("label") or self.goal in LINES + PLANES or any(g in LINES + PLANES for g in self.goals):
            got = []
            for g in [self.goal] if s.get("label") else dict.fromkeys([*self.goals, self.goal]):
                if g not in LINES + PLANES:
                    continue
                self.goal = g
                try:
                    v = self.shape(s)
                except Unknown:
                    v = unsure("aim") if s.get("label") else None
                if v is not None:
                    got.append(v)
            if got:
                return next((v for v in got if v.status == "right"), None) or next((v for v in got if v.status == "unsure"), None) or got[0]
        if (len(self.conds) > 1 or self.conds and self.main in COORDS) and (self.curve is None or self.known) and len(s["or"]) == 1:
            v = self.components(s["or"][0])
            if v is not None:
                return v
        if len(self.conds) > 1 and self.main is None and s["or"] and not s.get("label"):
            try:
                v = self.on_both(s)
            except Unknown:
                v = None
            if v is not None:
                return v
        if len(s["or"]) == 1:
            verdicts = []
            for r in s["or"][0]:
                verdicts.append(self.relation(i, s, r))
            if any(v is None for v in verdicts):
                return self.by_points(i, s) if self.extremal() else unsure("unrelated")
            return _worst(verdicts)
        if all(r["o"] for alt in s["or"] for r in alt) and all(not V.free(self.value(e)) - {"max", "min"} for alt in s["or"] for r in alt for e in r["e"]):
            # f(±1, 0) = 1 : both have to be true
            return _worst([self.relation(i, {**s, "or": [alt]}, r) or unsure("unrelated") for alt in s["or"] for r in alt])
        return self.by_points(i, s) if self.extremal() else unsure("unrelated")

    def components(self, rels):
        """x = 1 + cos t, y = sin t : a parametrisation written one coordinate at a time."""
        found = {}
        for r in rels:
            if not r["o"] or set(r["o"]) != {"="} or r["e"][0]["t"] != "sym" or r["e"][0]["n"] not in COORDS:
                return None
            sides = [self.value(e) for e in r["e"][1:]]
            if any(isinstance(v, list) for v in sides):
                return None
            put = {**self.known, **found}
            sides = [T.substitute(v, put) for v in sides]
            if r["e"][0]["n"] in self.known:
                sides = [self.known[r["e"][0]["n"]], *sides]  # said again in another form
            if len(V.free(sides[-1]) - set(COORDS)) != 1 or V.free(sides[-1]) & set(COORDS):
                return None
            found[r["e"][0]["n"]] = sides[-1]
            for p, q in zip(sides, sides[1:]):
                if not V.free(p) & set(COORDS):
                    state, res, _ = self.equal(p, q)
                    if state != "same":
                        return wrong("differs", proof=self.proof(res)) if state == "differs" else unsure("unknown")
        put = {**self.known, **found}
        names = [c for c in COORDS if c in put]
        heights = [(T.sym(c), self.funcs[c][1]) for c in COORDS if c in self.funcs]
        # y = z and y = sin t also give z, so the other surfaces can be checked
        full = dict(put)
        for _ in COORDS:
            for a, b in self.conds:
                for p, q in ((a, b), (b, a)):
                    if p["t"] == "sym" and p["n"] in COORDS and p["n"] not in full and V.free(q) <= set(full):
                        full[p["n"]] = T.substitute(q, full)
        checked = 0
        for a, b in self.conds + heights:
            if V.free(a) | V.free(b) <= set(full):
                checked += 1
                state, res, _ = self.equal(T.substitute(a, full), T.substitute(b, full))
                if state == "unknown":
                    return unsure("unknown")
                if state == "differs":
                    x, t = next(iter(res.env.items()))
                    return wrong("off_surface", kind="off_surface", proof={"type": "off_surface", "at": [{"name": x, "value": show(t)}], "vector": [show(ev(put[c], {x: to_mpf(t)})) for c in names], "left": show(res.a), "right": show(res.b), "rel": {"e": [a, b], "o": ["="]}})
        if (self.conds or heights) and not checked:
            return unsure("unknown")  # nothing could be compared, so nothing may be called right
        self.known = put
        if len(names) == 3 and self.curve is None:
            self.curve = (next(iter(V.free([put[c] for c in names]))), [put[c] for c in names])
            self.funcs["r"] = ([self.curve[0]], self.curve[1])
        return right("on_surface", points=5, notes=[])

    def relation(self, i, s, r):
        """A verdict, or None when the relation is an equation about the wanted points."""
        e, o = r["e"], r["o"]
        if o and is_condition(r):
            return self.compared(i, s, r)
        if o and set(o) != {"="}:
            return self.compared(i, s, r)
        if self.path and e[0]["t"] == "lim" and s["lead"] != "=":
            v = self.along_path(e[0], self.plane_limit)
            self.prev = e[0]
            return v if v.status != "right" or len(e) == 1 else self.chain(e[0], e[1:])
        if s["lead"] == "=":
            if self.prev is None:
                return unsure("unrelated")
            if self.plane_limit is not None and e[0]["t"] == "dne":
                return self.pair(self.plane_limit, e[0])  # after the paths: the double limit itself
            return self.chain(self.prev, e)
        if not o:
            return self.expression(i, e[0])
        left = e[0]
        name = left.get("n") if left["t"] in ("sym", "call") else None
        if name in ("max", "min") and left["t"] == "sym":
            return self.extreme(name, e)
        if left["t"] == "vec" and [c.get("n") for c in left["a"]] == list(COORDS[: len(left["a"])]):
            return None if self.extremal() else self.new_curve(e) or unsure("unrelated")
        if self.prev is not None and self.prev["t"] == "lim2" or self.path:
            limit2 = self.plane_limit or self.prev
            if left["t"] == "sym" and name in limit2["xs"] and len(e) == 2 and len(limit2["xs"]) == 2:
                other = next(x for x in limit2["xs"] if x != name)
                body = self.value(e[1])
                if not isinstance(body, list) and name not in T.free(body) and constant_value(T.substitute(T.sub(body, limit2["to"][limit2["xs"].index(name)]), {other: limit2["to"][limit2["xs"].index(other)], **{q: ONE for q in T.free(body) - {other}}})) == 0:
                    self.path, self.plane_limit = (other, name, body), limit2
                    self.fresh |= T.free(body) - {other}
                    return given("path")
        if self._is_new(left, name):
            return self.definition(i, left, name, e)
        if name in ("v", "a") and self.lookup(name) is None and self.curve and left["t"] == "call":
            v = self.value(e[1])
            if not isinstance(v, list):
                left = T.fn("abs", {**left})
                return self.chain(left, e[1:]) if name == "v" else unsure("new_symbol", name=name)
        # a chain f_x = 2x + y = 0 : claims first, then an equation
        good = None
        for k, (a, b) in enumerate(zip(e, e[1:])):
            v = self.claim(a, b)
            if v is None:
                if good is not None and k:
                    tail = {**s, "or": [[{"e": [a, b], "o": ["="]}]]}
                    return self.by_points(i, tail) if self.extremal() else unsure("equation")
                return None
            v.d["segment"] = k
            if v.status != "right":
                return v
            good = v
        self.prev = e[-1]
        return good

    def compared(self, i, s, r):
        """D = 4 > 0: the equalities as usual, the sign by its value."""
        e, o = r["e"], r["o"]
        if all(q in ("=", "<", ">", "<=", ">=", "!=") for q in o) and not is_condition(r):
            cut = next(k for k, q in enumerate(o) if q != "=")
            if cut:
                v = self.relation(i, {**s, "or": [[{"e": e[: cut + 1], "o": o[:cut]}]]}, {"e": e[: cut + 1], "o": o[:cut]})
                if v is None or v.status not in ("right", "given"):
                    return v or unsure("mixed")
            r = {"e": e[cut:], "o": o[cut:]}
        sides = [self.value(c) for c in r["e"]]
        if any(isinstance(c, list) for c in sides):
            return unsure("shape_vector")
        if set().union(*(V.free(c) for c in sides)):
            return given("assumption") if is_condition(r) and len(e) == len(r["e"]) else unsure("mixed")
        ok, why = rel_truth({"e": sides, "o": r["o"]}, {})
        if ok is None:
            return unsure("unknown")
        if ok:
            return right("same", points=1, notes=[])
        return wrong("differs", proof={"type": "sign", "left": show(why[1]), "right": show(why[2])} if why[0] == "values" else None)

    def claim(self, raw_a, raw_b):
        """right, wrong or unsure for a = b as a statement, or None when it is an equation to be solved."""
        a, b = self.value(raw_a), self.value(raw_b)
        names = V.free(a) | V.free(b)
        if MULTIPLIER in names and self.lookup(MULTIPLIER) is None:
            return None
        v = self.pair(raw_a, raw_b)
        if v.status != "wrong" or not names:
            return v
        known = lambda n: any(m["t"] in ("prime", "partial", "grad", "ddir", "call", "cross", "diff") or m["t"] == "sym" and self.lookup(m["n"]) for m in T.walk(n))  # noqa: E731
        settled = not V.free(b)
        if self.extremal() and names <= set(self.funcs[self.main][0]):
            zero = isinstance(b, dict) and T.rational(b) == 0 or isinstance(b, list) and all(T.rational(c) == 0 for c in b)
            if not known(raw_a) or settled and (zero or not self.conds) or known(raw_a) and known(raw_b):
                return None
            return v
        if not known(raw_a):
            return unsure("unrelated")
        if settled and not isinstance(b, list) and V.free(a) and self._asked_later(names):
            return unsure("equation")
        return v

    def _asked_later(self, names):
        """t = pi/2 further down: the line before was an equation for t."""
        for s in self.lines:
            if s:
                for alt in s["or"]:
                    for r in alt:
                        if r["o"] == ["="] and r["e"][0]["t"] == "sym" and r["e"][0]["n"] in names and not T.free(r["e"][1]):
                            return True
        return False

    def chain(self, start, segments):
        a, last = start, None
        for k, b in enumerate(segments):
            v = self.pair(a, b)
            v.d["segment"] = k
            if v.status != "right":
                return v
            a, last = b, v
        self.prev = segments[-1] if segments else start
        return last or given("definition")

    def expression(self, i, e):
        if self.extremal() and e["t"] == "vec":
            return None
        if self.goal == "length" or T.has(e, "int") and self.only and self.curve:
            try:
                v = self.length(e, False)
                if v.status == "right" or T.has(e, "int") and v.status == "wrong" and self.goal == "length":
                    self.prev = e
                    return v
            except Unknown:
                pass
        old, self.prev = self.prev, e
        if e["t"] == "lim" and self.path:
            return self.along_path(e, self.plane_limit)
        try:
            if old is not None and self.pair(old, e).status == "right":
                return right("same", points=1, notes=[])
        except Unknown:
            pass
        return given("expression")

    def _is_new(self, left, name):
        if name is None or self.lookup(name, own=True) is not None or name in (MULTIPLIER, *COORDS, "t"):
            return False
        if left["t"] == "call":
            if self._params(left) is None:
                return False
            return not (self.curve and name in ("v", "a") and self._params(left) == [self.curve[0]])
        return not (self.extremal() and name in self.funcs[self.main][0])

    def definition(self, i, left, name, e):
        body = self.value(e[1])
        params = self._params(left)
        if name in ("L", "s", "l", "S", "ell") and not isinstance(body, list) and left["t"] == "sym" and self.curve and self.only and (self.goal in ("length", None)):
            v = self.length(e[1], True)
            if v.status != "right":
                return v
            self.vals[name] = body
            return self._rest(e, v)
        if name == "n" and self.goal in PLANES and isinstance(body, list) and not V.free(body):
            _, _, n = self.aim()
            if not _parallel(self._numbers(body), self._numbers(n)):
                kind = self._normal_slip(self._numbers(body), self._numbers(n))
                return wrong("direction", kind=kind, proof={"type": "normal", "expected": [show(c) for c in self._numbers(n)], "vector": [show(c) for c in self._numbers(body)], "goal": self.goal})
            self.vals[name] = body
            return self._rest(e, right("aim", points=1, notes=[]))
        if isinstance(body, list) and self.curve is None and self.conds and len(V.free(body)) == 1 and not V.free(body) & set(COORDS):
            return self.new_curve(e)
        if name in ("L", "F", "Lambda") and params and MULTIPLIER in params and self.extremal():
            return self.lagrangian(name, params, body)
        if params:
            if not V.free(body) <= set(params) | self.fresh:
                return unsure("new_symbol")
            self.funcs[name] = (params, body)
        else:
            self.vals[name] = body
        self.fresh.add(name)
        return self._rest(e, given("definition"))

    def _rest(self, e, v):
        self.prev = e[-1]
        if len(e) == 2:
            return v
        out = self.chain(e[1], e[2:])
        out.d["segment"] = out.d.get("segment", 0) + 1
        return out

    def new_curve(self, e):
        """A parametrisation of the curve in which the given surfaces meet."""
        v = self.value(e[-1])
        if not self.conds or not isinstance(v, list) or len(V.free(v)) != 1 or self.curve:
            return None
        x = next(iter(V.free(v)))
        put = dict(zip(COORDS, v))
        heights = [(T.sym(c), self.funcs[c][1]) for c in COORDS if c in self.funcs]
        for a, b in self.conds + heights:
            if not V.free(a) | V.free(b) <= set(COORDS[: len(v)]):
                return unsure("unknown")
            state, res, _ = self.equal(V.swap(a, put), V.swap(b, put))
            if state == "unknown":
                return unsure("unknown")
            if state == "differs":
                t = res.env.get(x, Fraction(0))
                at = [show(ev(c, {x: to_mpf(t)})) for c in v]
                return wrong("off_surface", kind="off_surface", proof={"type": "off_surface", "at": [{"name": x, "value": show(t)}], "vector": at, "left": show(res.a), "right": show(res.b), "rel": {"e": [a, b], "o": ["="]}})
        self.curve = (x, v)
        self.funcs["r"] = ([x], v)
        return right("on_surface", points=5, notes=[])

    def meeting(self):
        """Some points where the given surfaces meet, found numerically."""
        names = sorted(set().union(*(V.free(a) | V.free(b) for a, b in self.conds)), key=COORDS.index)
        names = list(COORDS) if len(self.conds) > 1 or "z" in names else names
        eqs = [V.sub(a, b) for a, b in self.conds]
        k, out = len(eqs), []
        if k >= len(names):
            return out
        for free in ([names[0]], [names[1]], [names[-1]]):
            solve = [n for n in names if n not in free][:k]
            fixed = [n for n in names if n not in solve]
            for start in (mpf("0.4"), mpf("-0.7"), mpf("1.1"), mpf("-1.3")):
                env = {n: start + mpf(j) / 5 for j, n in enumerate(fixed)}
                for guess in (mpf("0.9"), mpf("-0.9"), mpf("2.3")):
                    try:
                        got = mp.findroot(lambda *v: [ev(e, {**env, **dict(zip(solve, v))}) for e in eqs], [guess + mpf(j) / 7 for j in range(k)], tol=mpf(10) ** -30, maxsteps=30)
                        out.append({**env, **dict(zip(solve, list(got) if isinstance(got, mp.matrix) else [got]))})
                    except (ValueError, ZeroDivisionError, Undefined, Unknown, TypeError):
                        continue
        return out

    def on_both(self, s):
        """An equation in x, y, z that follows from the given ones, such as x^2 + y^2 = 3 from a sphere and z = 1."""
        if len(s["or"]) != 1:
            return None
        for r in s["or"][0]:
            if set(r["o"]) != {"="}:
                return None
            for e in r["e"]:
                v = self.value(e)
                if isinstance(v, list) or not V.free(v) <= set(COORDS):
                    return None
            if not any(V.free(self.value(e)) for e in r["e"]):
                return None
        if self.curve and len(self.curve[1]) == 3:
            pts = []
            for q in ("0.3", "-0.8", "1.7", "2.9", "-2.2", "4.1", "0.9"):
                try:
                    pts.append(dict(zip(COORDS, [ev(c, {self.curve[0]: mpf(q)}) for c in self.curve[1]])))
                except (Undefined, Unknown):
                    continue
        else:
            pts = attempt(4, self.meeting) or []
        if len(pts) < 5:
            return unsure("unknown")
        bad = []
        for p in pts:
            for r in s["or"][0]:
                vals = [ev(self.value(e), p) for e in r["e"]]
                gap = max(abs(a - b) for a, b in zip(vals, vals[1:]))
                if gap > mpf(10) ** -12:
                    bad.append((p, vals))
                    break
        if not bad:
            return right("on_surface", points=len(pts), notes=[])
        if len(bad) < len(pts):
            return unsure("case")
        p, vals = min(bad, key=lambda q: sum(len(show(v)) for v in q[0].values()))
        return wrong("differs", proof={"type": "point_fails", "at": [{"name": n, "value": show(p[n])} for n in sorted(p)], "left": show(vals[0]), "right": show(vals[-1])})

    def lagrangian(self, name, params, body):
        """L = f - m(g - c), with either sign"""
        f = self.funcs[self.main][1]
        rest = T.sub(body, f)
        if len(self.conds) != 1:
            return unsure("unknown")
        g = V.sub(*self.conds[0])
        for sign, flip in ((T.neg, 0), (lambda q: q, 1)):
            if self.equal(rest, sign(T.mul(T.sym(MULTIPLIER), g)))[0] == "same":
                self.funcs[name] = (params, body)
                self.flips = [self.flips[flip]] if len(self.flips) == 4 else self.flips
                return right("lagrangian", points=5, notes=[])
        return unsure("lagrangian")

    def along_path(self, e, old):
        x, y, body = self.path
        want = {"t": "lim", "a": T.substitute(old["a"], {y: body}), "x": x, "to": old["to"][old["xs"].index(x)], "dir": 0}
        state, res, _ = self.equal(self.value(want), self.value(e))
        if state == "same":
            return right("path", points=1, notes=[])
        return wrong("differs", proof=self.proof(res), kind="path_wrong") if state == "differs" and e["x"] == x else unsure("unknown")

    # ---- largest and smallest values --------------------------------------------------------------------------

    def extreme(self, name, e):
        if not self.extremal():
            return unsure("new_symbol", name=name)
        pts = self.points()
        got = constant_value(self.value(e[-1]))
        if got is None or not isinstance(got, mpf):
            return unsure("unknown")
        for a, b in zip(e[1:], e[2:]):
            v = self.pair(a, b)
            if v.status != "right":
                return v
        if not pts or not self.conds:
            return unsure("no_points")
        heights = [(ev(self.funcs[self.main][1], p[0]), p) for p in pts]
        want, where = (max if name == "max" else min)(heights, key=lambda q: q[0])
        if not (self.hidden or self._closed() or self._bowl(name)):
            return unsure("open_set")  # does a largest value exist at all? the problem has to say so
        if same(got, want) is True:
            return right("extreme", points=len(pts), notes=[])
        if same(got, want) is None:
            return unsure("unknown")
        return wrong("extreme", kind="extreme_swapped" if any(same(got, h) is True for h, _ in heights) else None, proof={"type": "extreme", "at": self._where(where), "value": show(want), "right": show(got), "a": name})

    def _closed(self):
        """One quadratic constraint that is an ellipse or a sphere: the largest and smallest values exist."""
        if len(self.conds) != 1:
            return False
        g = V.sub(*self.conds[0])
        params = self.funcs[self.main][0]
        try:
            h = [[ev(V.diff(V.diff(g, a), b), {p: mpf("0.7") for p in params}) for b in params] for a in params]
            h2 = [[ev(V.diff(V.diff(g, a), b), {p: mpf("-1.3") for p in params}) for b in params] for a in params]
        except (Unknown, Undefined):
            return False
        if any(same(p, q) is not True for r, w in zip(h, h2) for p, q in zip(r, w)):
            return False
        minors = [mp.det(mp.matrix([row[:k] for row in h[:k]])) for k in range(1, len(h) + 1)]
        return all(m > 0 for m in minors) or all((m > 0) == (k % 2 == 0) and m != 0 for k, m in enumerate(minors, 1))

    def _bowl(self, name):
        """A quadratic function that opens upwards, on a line or a plane, has a smallest value."""
        if len(self.conds) != 1:
            return False
        params, f = self.funcs[self.main]
        try:
            flat = all(not T.free(V.diff(V.sub(*self.conds[0]), p)) for p in params)
            h = [[V.diff(V.diff(f, a), b) for b in params] for a in params]
            if not flat or any(T.free(c) for r in h for c in r):
                return False
            m = mp.matrix([[ev(c, {}) for c in r] for r in h]) * (1 if name == "min" else -1)
            return all(mp.det(m[:k, :k]) > 0 for k in range(1, len(params) + 1))
        except (Unknown, Undefined):
            return False

    def nature(self, s):
        """(0, 0) is a saddle point, by the second derivatives."""
        if self.main is None or self.conds or len(self.funcs[self.main][0]) != 2:
            return unsure("unknown")
        params, f = self.funcs[self.main]
        for k, alt in enumerate(s["or"]):
            label = (s.get("labels") or [s["label"]] * len(s["or"]))[k]
            for r in alt:
                p = self.value(r["e"][-1])
                if not isinstance(p, list) or len(p) < 2 or V.free(p):
                    return unsure("unknown")
                env = dict(zip(params, self._numbers(p)))
                at = [{"name": k, "value": show(v)} for k, v in env.items()]
                g = [ev(V.diff(f, x), env) for x in params]
                if any(same(c, mpf(0)) is False for c in g):
                    return wrong("nature", kind="not_critical", proof={"type": "not_critical", "at": at, "vector": [show(c) for c in g], "constrained": False})
                a, b, c = (ev(V.diff(V.diff(f, x), y), env) for x, y in ((params[0], params[0]), (params[0], params[1]), (params[1], params[1])))
                d = a * c - b * b
                if same(d, mpf(0)) is not False:
                    return unsure("second_test")
                true = "saddle" if d < 0 else "local_min" if a > 0 else "local_max"
                if true != label:
                    return wrong("nature", kind="second_derivative", proof={"type": "nature", "at": at, "value": show(d), "left": show(a), "a": true})
        return right("nature", points=1, notes=[])


def _parallel(a, b, zero=False):
    """a = k b for a number k that is not zero (or any k)."""
    if all(same(c, mpf(0)) is True for c in a):
        return zero
    if all(same(c, mpf(0)) is True for c in b):
        return False
    return all(same(a[i] * b[j], a[j] * b[i]) is True for i in range(len(a)) for j in range(i))


def _same_equation(f, g):
    """f = 0 and g = 0 say the same because f / g is a constant."""
    names = sorted(T.free(f) | T.free(g))
    if T.free(f) != T.free(g):
        return False
    ratio = None
    for k in range(6):
        env = {n: mpf("0.37") + mpf("0.61") * ((k + 1) * (j + 2) % 7) + mpf(k) / 9 for j, n in enumerate(names)}
        try:
            p, q = ev(f, env), ev(g, env)
        except (Unknown, Undefined):
            return False
        if same(q, mpf(0)) is not False or same(p, mpf(0)) is not False:
            return False
        if ratio is not None and same(p / q, ratio) is not True:
            return False
        ratio = p / q
    return True


def _tidy_value(n):
    """A short exact form, through SymPy, for showing the right answer."""
    from .symbolic import from_sympy
    v = to_sympy(n)
    if v.has(sp.Integral, sp.Limit):
        return None
    w = sp.trigsimp(sp.simplify(v))
    return T.tidy(from_sympy(w if sp.count_ops(w) <= sp.count_ops(v) else v))


def _short_root(n):
    """sqrt(9 sin^2 t + 9 cos^2 t + 16) as 5, for integrals that then come out exactly."""
    from .symbolic import from_sympy
    v = sp.expand(to_sympy(n))
    w = v if v.is_number else sp.factor(sp.expand(v.rewrite(sp.cos).subs({}) if not v.has(sp.sin) else sp.trigsimp(v)))
    return T.tidy(from_sympy(sp.sqrt(w)))


def _worst(verdicts):
    order = {"wrong": 0, "unsure": 1, "right": 2, "given": 3}
    return min(verdicts, key=lambda v: order[v.status])


def run(lines, hidden=0, model=False, traps=(), also=(), stop=True, seconds=STEP_SECONDS):
    old = mp.dps
    mp.dps = DPS
    clear_cache()
    try:
        c = Space(lines, hidden, model, traps, also)
        out = []
        for i, s in enumerate(lines):
            if s is None:
                out.append(unsure("unread"))
                continue
            try:
                with limit(seconds):
                    v = c.step(i, s)
            except TimeUp:
                v = unsure("time")
            except V.Shape:
                v = unsure("shape_vector")
            except Unknown as u:
                v = unsure("new_symbol" if "undefined" in str(u) else "unknown")
            except Undefined:
                v = unsure("unknown")
            except (RecursionError, MemoryError, OverflowError):
                v = unsure("too_big")
            except Exception as e:  # a bug of ours must never look like a mistake of the student
                v = unsure("internal", error=type(e).__name__ + ": " + str(e)[:80])
            if v.status == "unsure":
                c.prev = None if s["lead"] != "=" else c.prev
            out.append(v)
            if v.status == "wrong" and stop:
                break
        return out, c
    finally:
        mp.dps = old


__all__ = ["run", "limit_in_plane", "CONV"]
