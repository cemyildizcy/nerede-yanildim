"""Modern algebra: judges lines about finite groups. The groups are small enough to try every element,
so "for all x, y" really means all of them. The rules are in docs/StepRules.md, "Groups"."""

from __future__ import annotations

from fractions import Fraction
from itertools import product
from math import gcd, lcm

from . import finite as F
from . import tree as T
from .checker import given, right, unsure, wrong
from .clock import TimeUp, limit
from .evaluate import Unknown

STEP_SECONDS = 8
COUNTING = {"ord", "phi", "gcd", "lcm", "sgn", "size", "index", "mod"}
MANY = 4000


class El:
    __slots__ = ("g", "x")

    def __init__(self, g, x):
        self.g, self.x = g, x


class Set:
    __slots__ = ("g", "s")

    def __init__(self, g, s):
        self.g, self.s = g, frozenset(s)


class Hom:
    def __init__(self, name, a, b):
        self.name, self.a, self.b, self.rule = name, a, b, None  # rule: (letter, tree)


class NoGroup(Unknown):
    pass


def number(v):
    if isinstance(v, Fraction) and v.denominator == 1:
        return int(v)
    raise Unknown("whole number")


def same_kind(g, h):
    return g is h or g.kind == h.kind and g.n == h.n and g.name == h.name


class Groups:
    def __init__(self, lines, hidden=0, model=False, traps=(), back=False):
        self.lines, self.hidden, self.model, self.traps = lines, hidden, model, list(traps)
        self.G = None
        self.defs = {}
        self.homs = {}
        self.sizes = {}        # |G| = 24 for a group we know nothing else about
        self.eqn = None        # (letter, statement): an equation to be solved in the group
        self.prev = None
        self.started = False
        self.back = back       # products read from left to right
        self.declared = hidden > 0 or back
        self.turned = False
        self.used_order = False
        self.last_group = None
        self.chain_counts = False
        self.counted = False
        biggest = 0
        for s in lines:
            for n in nodes(s):
                if n["t"] == "g" and n["k"] in ("paren", "tworow"):
                    for c in n["a"]:
                        if c["t"] == "num":
                            v = int(c["v"])
                            biggest = max(biggest, max(map(int, c["v"])) if len(n["a"]) == 1 and v > 9 else v)
        self.points = biggest
        for s in lines:
            for r in (r for alt in (s or {"or": []})["or"] for r in alt):
                v = r["e"][0].get("v") if r["e"][0]["t"] == "g" and r["e"][0]["k"] == "claim" else None
                if v in ("left_to_right", "right_to_left"):
                    self.declared, self.back = True, v == "left_to_right"

    # ---- values --------------------------------------------------------------------------

    def group(self):
        if self.G is None:
            if 2 <= self.points <= 9:
                self.G = F.symmetric(self.points)
            else:
                raise NoGroup("no group")
        return self.G

    def op(self, g, a, b):
        if g.kind in ("S", "A", "sub") and isinstance(a, tuple) and isinstance(g.one, tuple) and g.kind != "prod":
            base = g.parts[0].kind if g.kind == "sub" and g.parts else g.kind
            if base in ("S", "A"):
                if F.after(a, b) != F.after(b, a):
                    self.used_order = True
                return F.after(b, a) if self.back else F.after(a, b)
        return g.op(a, b)

    def as_el(self, v, g=None):
        g = g or self.group()
        if isinstance(v, El):
            if same_kind(v.g, g) or v.x in g:
                return El(g, v.x)
            raise Unknown("other group")
        if isinstance(v, Set):
            if g.kind == "quot" and v.s in g._set():
                return El(g, v.s)
            raise Unknown("set for element")
        if isinstance(v, Fraction):
            if g.kind == "Z":
                return El(g, number(v) % g.n)
            if g.kind == "U":
                k = number(v) % g.n
                if gcd(k, g.n) != 1:
                    raise Unknown("not in the group")
                return El(g, k)
            if g.kind == "Q" and v in (1, -1):
                return El(g, (int(v), "1"))
            if v == 1 and not g.additive or v == 0 and g.additive:
                return El(g, g.one)
        raise Unknown("element")

    def as_set(self, v, g=None):
        if isinstance(v, Set):
            return v
        if isinstance(v, F.Group):
            g = g or self.G
            if g is None or v is g:
                return Set(v, v.elems)
            if v.kind == "A" and g.kind == "S" and v.n == g.n or v.kind == g.kind and v.n == g.n:
                return Set(g, v.elems)
            return Set(v, v.elems)
        raise Unknown("set")

    def as_group(self, v):
        if isinstance(v, F.Group):
            return v
        if isinstance(v, Set):
            if v.g.closed(v.s):
                raise Unknown("not a subgroup")
            return F.restrict(v.g, v.s)
        raise Unknown("group")

    def value(self, n, env=None):
        env = env or {}
        f = lambda c: self.value(c, env)  # noqa: E731
        t = n["t"]
        if t == "num":
            return Fraction(int(n["v"]))
        if t == "sym":
            return self.name(n["n"], env)
        if t == "neg":
            v = f(n["a"])
            if isinstance(v, Fraction):
                return -v
            if isinstance(v, El):
                if v.g.kind == "Q":
                    return El(v.g, (-v.x[0], v.x[1]))
                return El(v.g, v.g.inverse(v.x))
            raise Unknown("minus")
        if t == "add":
            out = f(n["a"][0])
            for c in n["a"][1:]:
                out = self.plus(out, f(c))
            return out
        if t == "mul":
            last = n["a"][-1]
            if len(n["a"]) > 1 and all(c["t"] in ("sym", "pow") for c in n["a"][:-1]) and last["t"] == "g" and last["k"] == "paren" and len(last["a"]) == 1 and last["a"][0]["t"] == "num":
                maps = [f(c) for c in n["a"][:-1]]
                if all(isinstance(v, El) and v.g.kind in ("S", "A") for v in maps):
                    # sigma(3), sigma tau(3): where the point goes, not a product with the cycle (3)
                    out = maps[0]
                    for v in maps[1:]:
                        out = self.times(out, v)
                    k = int(last["a"][0]["v"])
                    if not 1 <= k <= len(out.x):
                        raise Unknown("point")
                    return Fraction(out.x[k - 1] + 1)
            vals = [f(c) for c in n["a"]]
            out = vals[0]
            for v in vals[1:]:
                out = self.times(out, v)
            return out
        if t == "div":
            a, b = f(n["a"]), f(n["b"])
            if isinstance(a, Fraction) and isinstance(b, Fraction):
                if not b:
                    raise Unknown("zero")
                return a / b
            if isinstance(a, (F.Group, Set)) and isinstance(b, (F.Group, Set)):
                g = self.as_group(a)
                return F.quotient(g, self.as_set(b, g).s)
            raise Unknown("quotient")
        if t == "pow":
            return self.power(f(n["a"]), number(f(n["b"])))
        if t == "call":
            return self.apply(n["n"], f(n["at"]))
        if t == "g":
            return self.special(n, f)
        raise Unknown(t)

    def name(self, x, env):
        if x in env:
            return env[x]
        if x in self.defs:
            return self.defs[x]
        g = self.G
        if x == "e" and g is not None or x == "e" and self.points:
            return El(self.group(), self.group().one)
        if g is not None:
            if g.kind == "C" and x == g.letter:
                return El(g, 1 % g.n)
            if g.kind == "D" and x in ("r", "s", "rho"):
                return El(g, (0, 1) if x == "s" else (1 % g.n, 0))
            if g.kind == "Q" and x in ("i", "j", "k"):
                return El(g, (1, x))
            if x == "G":
                return g
        raise Unknown("undefined " + x)

    def plus(self, a, b):
        if isinstance(a, Fraction) and isinstance(b, Fraction):
            return a + b
        if isinstance(a, Set) and isinstance(b, Set):
            return Set(a.g, [a.g.op(p, q) for p in a.s for q in self.as_set(b).s])
        if isinstance(a, Set) or isinstance(b, Set):
            s, x = (a, b) if isinstance(a, Set) else (b, a)
            if not s.g.additive:
                raise Unknown("plus")
            return Set(s.g, F.coset(s.g, self.as_el(x, s.g).x, s.s))
        g = a.g if isinstance(a, El) else b.g if isinstance(b, El) else None
        if g is None or not g.additive:
            raise Unknown("plus")
        return El(g, g.op(self.as_el(a, g).x, self.as_el(b, g).x))

    def times(self, a, b):
        if isinstance(a, Fraction) and isinstance(b, Fraction):
            return a * b
        if isinstance(a, F.Group) or isinstance(b, F.Group):
            if isinstance(a, F.Group) and isinstance(b, F.Group):
                raise Unknown("product of groups")
            a, b = (self.as_set(v, w.g if isinstance(w, (El, Set)) else None) if isinstance(v, F.Group) else v for v, w in ((a, b), (b, a)))
        if isinstance(a, Set) and isinstance(b, Set):
            return Set(a.g, [self.op(a.g, p, q) for p in a.s for q in b.s])
        if isinstance(a, Set) or isinstance(b, Set):
            s = a if isinstance(a, Set) else b
            g = s.g
            if g.additive:
                raise Unknown("times")
            x = self.as_el(b if s is a else a, g).x
            return Set(g, [self.op(g, h, x) if s is a else self.op(g, x, h) for h in s.s])
        g = a.g if isinstance(a, El) else b.g
        if g.additive:
            # 3x in Z_n, or the product of two residues
            if isinstance(a, El) and isinstance(b, El):
                if g.kind == "Z":
                    return El(g, a.x * b.x % g.n)
                raise Unknown("times")
            k, x = (a, b) if isinstance(b, El) else (b, a)
            return El(g, g.power(x.x, number(k)))
        return El(g, self.op(g, self.as_el(a, g).x, self.as_el(b, g).x))

    def power(self, a, k):
        if isinstance(a, Fraction):
            if k < 0:
                if self.G is not None and self.G.kind == "U":
                    return self.power(self.as_el(a), k)
                raise Unknown("inverse")
            if abs(a) > 1 and k > 4000:
                if self.G is not None and self.G.kind in ("U", "Z"):
                    return El(self.G, pow(number(a), k, self.G.n))
                raise Unknown("size")
            return a ** k
        if isinstance(a, El):
            if a.g.additive and a.g.kind == "Z" and k >= 0:
                return El(a.g, pow(a.x, k, a.g.n))
            return El(a.g, a.g.power(a.x, k))
        if isinstance(a, Set) and k == -1:
            return Set(a.g, [a.g.inverse(x) for x in a.s])
        if isinstance(a, Set) and 1 <= k <= 60:
            out = a  # (3H)^2 = 9H
            for _ in range(k - 1):
                out = Set(a.g, [self.op(a.g, p, q) for p in out.s for q in a.s])
            return out
        raise Unknown("power")

    def apply(self, name, v):
        h = self.homs.get(name)
        if h is None or h.rule is None:
            raise Unknown("undefined " + name)
        x = self.as_el(v, h.a)
        letter, body = h.rule
        g = h.a
        # x stands for its usual representative, so 3x can land in another group
        raw = Fraction(x.x) if g.kind in ("Z", "U") else x
        got = self.value(body, {letter: raw})
        return self.as_el(got, h.b) if not isinstance(got, El) or not same_kind(got.g, h.b) else got

    def permutation(self, nums, g):
        if len(nums) == 1 and nums[0] > 9:
            nums = [int(c) for c in str(nums[0])]
        if len(set(nums)) != len(nums) or min(nums) < 1 or max(nums) > g.n:
            raise Unknown("cycle")
        p = list(range(g.n))
        for a, b in zip(nums, nums[1:] + nums[:1]):
            p[a - 1] = b - 1
        return El(g, tuple(p))

    def special(self, n, f):
        k, a = n["k"], n["a"]
        if k == "group":
            return self.known(n["v"], number(f(a[0])) if a else 0)
        if k == "units":
            g = f(a[0])
            if isinstance(g, F.Group) and g.kind == "Z":
                return F.units(g.n)
            raise Unknown("units")
        if k == "times":
            vals = [f(c) for c in a]
            if all(isinstance(v, F.Group) for v in vals):
                return F.direct(vals)
            out = vals[0]
            for v in vals[1:]:
                out = self.times(out, v)
            return out
        if k in ("paren", "tworow"):
            return self.brackets(n, f)
        if k == "gen":
            g = self.group()
            return Set(g, g.generated([self.as_el(f(c)).x for c in a]))
        if k == "set":
            vals = [f(c) for c in a]
            if self.G is None and all(isinstance(v, Fraction) for v in vals):
                raise NoGroup("no group")
            g = next((v.g for v in vals if isinstance(v, El)), None) or self.group()
            if vals and isinstance(vals[0], Set) and g.kind != "quot":
                raise Unknown("set of sets")
            return Set(g, [self.as_el(v, g).x for v in vals])
        if k == "size":
            if a[0]["t"] == "sym" and a[0]["n"] in self.sizes:
                return self.sizes[a[0]["n"]]
            v = f(a[0])
            if isinstance(v, F.Group):
                return Fraction(len(v))
            if isinstance(v, Set):
                return Fraction(len(v.s))
            return Fraction(self.order(v))
        if k == "ord":
            return Fraction(self.order(f(a[0])))
        if k == "phi":
            m = number(f(a[0]))
            if not 0 < m <= 5000:
                raise Unknown("size")
            return Fraction(F.totient(m))
        if k in ("gcd", "lcm"):
            return Fraction((gcd if k == "gcd" else lcm)(*[number(f(c)) for c in a]))
        if k == "sgn":
            v = self.as_el(f(a[0]))
            if v.g.kind not in ("S", "A"):
                raise Unknown("sign")
            return Fraction(F.sign(v.x))
        if k in ("ker", "im"):
            h = self.homs.get(a[0].get("n"))
            if h is None:
                raise Unknown("undefined map")
            table = {x: self.apply(h.name, El(h.a, x)).x for x in h.a.elems}
            return Set(h.a, [x for x, y in table.items() if y == h.b.one]) if k == "ker" else Set(h.b, table.values())
        if k == "index":
            sizes = []
            for c in a:
                if c["t"] == "sym" and c["n"] in self.sizes:
                    sizes.append(self.sizes[c["n"]])
                else:
                    v = f(c)
                    sizes.append(Fraction(len(v) if isinstance(v, F.Group) else len(self.as_set(v).s)))
            return sizes[0] / sizes[1]
        if k == "mod":
            m, v = number(f(a[1])), f(a[0])
            if m < 1:
                raise Unknown("mod")
            return Fraction((v.x if isinstance(v, El) and v.g.kind == "Z" else number(v)) % m)
        raise Unknown(k)

    def known(self, kind, n):
        if kind == "Z" and not n:
            raise Unknown("infinite group")
        if not 1 <= n <= 5000:
            raise Unknown("size")
        if kind == "Z":
            return F.cyclic(n)
        if kind == "U":
            return F.units(n)
        if kind == "C":
            g = F.powers(n)
            g.letter = "a"
            return g
        if kind == "D":
            return F.dihedral(n)
        if kind == "Q" and n == 8:
            return F.quaternion()
        if kind in ("S", "A") and n <= 9:
            return F.symmetric(n) if kind == "S" else F.alternating(n)
        raise Unknown("group")

    def brackets(self, n, f):
        a = n["a"]
        plain = all(c["t"] == "num" for c in a)
        g = self.G
        if n["k"] == "tworow":
            nums = [int(c["v"]) for c in a]
            k = len(nums) // 2
            g = self.permuting()
            if sorted(nums[:k]) != sorted(nums[k:]) or max(nums) > g.n:
                raise Unknown("permutation")
            p = list(range(g.n))
            for x, y in zip(nums[:k], nums[k:]):
                p[x - 1] = y - 1
            return El(g, tuple(p))
        pairs = [q for q in (g, *(h.a for h in self.homs.values()), *(h.b for h in self.homs.values())) if q is not None and q.kind in ("prod", "quot") and (q.parts[0].kind == "prod" or q.kind == "prod") and n.get("v") == ","]
        if pairs:
            q = pairs[0] if pairs[0].kind == "prod" else pairs[0].parts[0]
            q = next((p for p in pairs if p.kind == "prod" and len(p.parts) == len(a)), q)
            if len(a) != len(q.parts):
                raise Unknown("pair")
            return El(q, tuple(self.as_el(f(c), h).x for c, h in zip(a, q.parts)))
        if plain and (n.get("v") == " " and len(a) > 1 or g is None and self.points and not self.homs or g is not None and self._permutes(g)):
            return self.permutation([int(c["v"]) for c in a], self.permuting())
        if len(a) == 1:
            return f(a[0])
        raise Unknown("brackets")

    def _permutes(self, g):
        return g.kind in ("S", "A") or g.kind == "quot" and g.parts[0].kind in ("S", "A")

    def permuting(self):
        g = self.group()
        if g.kind in ("S", "A"):
            return g if g.kind == "S" else F.symmetric(g.n)
        if g.kind == "quot" and g.parts[0].kind in ("S", "A"):
            return g.parts[0]
        raise Unknown("permutation")

    def order(self, v):
        if isinstance(v, F.Group):
            return len(v)
        if isinstance(v, Set):
            # a coset as an element of the quotient
            g = v.g
            n = frozenset(x for x in g.elems if F.coset(g, x, v.s) == v.s)
            if len(n) != len(v.s) or g.not_normal(n):
                raise Unknown("order of a set")
            x, k = next(iter(v.s)), 1
            y = x
            while y not in n:
                y, k = g.op(y, x), k + 1
            return k
        e = self.as_el(v)
        return e.g.order(e.x)

    # ---- the problem ----------------------------------------------------------------------------

    def give(self, s):
        """Reads a line of the problem. None when it claims something instead."""
        if len(s["or"]) != 1 or s["lead"]:
            return None
        out = None
        for r in s["or"][0]:
            got = self._give(r, s)
            if got is None:
                return None
            out = got
        return out

    def _give(self, r, s):
        e = r["e"]
        a = e[0]
        if a["t"] == "g" and a["k"] == "map":
            x, y = self.value(a["a"][0]), self.value(a["a"][1])
            if not isinstance(x, F.Group) or not isinstance(y, F.Group):
                return None
            self.homs[a["v"]] = Hom(a["v"], x, y)
            self.G = self.G or x
            return given("problem")
        if a["t"] == "g" and a["k"] == "claim":
            return given("assumption") if a["v"] in ("left_to_right", "right_to_left") else None
        if not r["o"]:
            v = self.value(a)
            if isinstance(v, F.Group):
                self.G = v
            elif isinstance(v, Set) and self.G is None:
                self.G = v.g
            self.prev = a
            return given("problem")
        if set(r["o"]) != {"="}:
            return None
        if a["t"] == "call" and a["n"] in self.homs and self.homs[a["n"]].rule is None and a["at"]["t"] in ("sym", "g"):
            return self._rule(a, e[1])
        if a["t"] == "g" and a["k"] in ("size", "ord") and a["a"][0]["t"] == "sym" and len(e) == 2:
            x, v = a["a"][0]["n"], self.value(e[1])
            if x not in self.defs and not (x == "G" and self.G is not None) and isinstance(v, Fraction):
                return self._size(x, number(v), a["k"])
            return None
        if a["t"] == "sym" and a["n"] not in self.defs:
            b = e[1]
            if b["t"] == "g" and b["k"] == "gen" and len(b["a"]) == 1 and b["a"][0]["t"] == "sym" and self.G is None:
                self.sizes["<" + a["n"]] = b["a"][0]["n"]  # G = <a>, the order comes next
                if len(e) == 2:
                    return given("problem")
                return self._size(b["a"][0]["n"], number(self.value(e[2])), "ord")
            free = self.letters([b])
            if free - {a["n"]}:
                return None
            if a["n"] in ("x", "y") and not isinstance(self.value(b), (Set, F.Group)):
                return None
            v = self.value(b)
            self.defs[a["n"]] = v
            if isinstance(v, F.Group) and (a["n"] == "G" or self.G is None):
                self.G = v
            self.prev = b
            return given("problem")
        return self._equation(r, s)

    def _size(self, x, n, how):
        if n < 1 or n > 5000:
            raise Unknown("size")
        if self.G is None and (how == "ord" or "<" + x in self.sizes or x not in ("G", "H", "K", "N")):
            letter = self.sizes.get("<" + x, x if how == "ord" or x.islower() else None)
            if letter:
                self.G = F.powers(n, letter)
                self.G.letter = letter
                if x != letter:
                    self.defs[x] = self.G
                for k in [k for k in self.sizes if self.sizes[k] == letter]:
                    self.defs[k[1:]] = self.G
                return given("problem")
        whole = self.sizes.get("G")
        if whole is not None and x != "G" and whole % n:
            raise Unknown("no subgroup of this order")  # not a line to build on
        self.sizes[x] = Fraction(n)
        return given("problem")

    def _rule(self, call, body):
        h = self.homs[call["n"]]
        at = call["at"]
        if at["t"] != "sym":
            return None  # f(x, y) = ... on a product is not read
        h.rule = (at["n"], body)
        try:
            for x in h.a.elems[:200]:
                self.apply(h.name, El(h.a, x))
        except Unknown:
            h.rule = None
            raise
        return given("problem")

    def _equation(self, r, s):
        free = self.letters(r["e"])
        if len(free) != 1 or self.G is None or len(r["e"]) != 2:
            return None
        x = next(iter(free))
        if x not in ("x", "y", "z", "k", "n", "m"):
            return None
        got = self.solutions(s, x)
        if 0 < len(got) < len(self.G) or not got:
            self.eqn = (x, got)
            return given("problem")
        return None

    def letters(self, trees):
        out = set()
        for e in trees:
            for n in walk(e):
                if n["t"] == "sym":
                    try:
                        self.name(n["n"], {})
                    except Unknown:
                        out.add(n["n"])
        return out - set(self.homs) - set(self.sizes)

    # ---- comparing ---------------------------------------------------------------------------------

    def match(self, a, b, count):
        """True or False. `count`: the line is about whole numbers, not residues."""
        if isinstance(a, Fraction) and isinstance(b, Fraction):
            if a == b:
                return True
            if not count and self.G is not None and self.G.kind in ("Z", "U") and a.denominator == b.denominator == 1:
                return (a - b) % self.G.n == 0
            return False
        if isinstance(a, F.Group) and isinstance(b, F.Group):
            if a.kind == b.kind == "prod" and frozenset(a.elems) != frozenset(b.elems) and F.isomorphic(a, b):
                raise Unknown("isomorphic, not the same set")  # Z2 x Z3 = Z3 x Z2
            return F.isomorphic(a, b) and (a.kind == b.kind or frozenset(a.elems) == frozenset(b.elems))
        if isinstance(a, (Set, F.Group)) and isinstance(b, (Set, F.Group)):
            g = a.g if isinstance(a, Set) else b.g
            return self.as_set(a, g).s == self.as_set(b, g).s
        if isinstance(a, Set) and isinstance(b, El) and b.g.kind == "quot" or isinstance(b, Set) and isinstance(a, El) and a.g.kind == "quot":
            return (a.s if isinstance(a, Set) else a.x) == (b.s if isinstance(b, Set) else b.x)
        if isinstance(a, El) or isinstance(b, El):
            if isinstance(a, (Set, F.Group)) or isinstance(b, (Set, F.Group)):
                raise Unknown("shape")
            g = a.g if isinstance(a, El) else b.g
            return self.as_el(a, g).x == self.as_el(b, g).x
        raise Unknown("shape")

    def counting(self, *trees):
        return any(n["t"] == "g" and n["k"] in COUNTING for e in trees for n in walk(e))

    def both_ways(self, f):
        """f() read right to left; a product read the other way is accepted when nobody said which."""
        self.used_order = False
        out = f()
        if not self.used_order:
            return out
        if out[0]:
            if not self.declared and not self.turned:
                self.back = not self.back
                try:
                    self.turned = not f()[0]  # only one direction fits: from here on it is settled
                finally:
                    self.back = not self.back
            return out
        self.back = not self.back
        try:
            other = f()
        finally:
            self.back = not self.back
        if other[0]:
            if self.declared or self.turned:
                return (*out[:-1], "other_way")
            if not self.turned:
                self.back, self.turned = not self.back, True
                return other
            return None, *out[1:]
        return out

    def pair(self, a, b, count=None):
        count = self.counting(a, b) if count is None else count
        free = sorted(self.letters([a, b]))
        if free:
            return self.for_all(a, b, free, count)

        def test():
            home = self.G
            try:
                u = self.value(a)
                if self.homs and isinstance(u, (El, Set)):
                    self.G = u.g  # {0, 3} next to im f means elements of the target
                v = self.value(b)
                if self.homs and isinstance(v, (El, Set)) and isinstance(u, (Fraction, Set)):
                    self.G = v.g
                    u = self.value(a)
                self.last_group = self.G
                return self.match(u, v, count), u, v, None
            finally:
                self.G = home
        ok, u, v, way = self.both_ways(test)
        if ok:
            note = ["left_to_right"] if self.turned and self.back and self.used_order else []
            return right("same", points=1, notes=note)
        if ok is None:
            return unsure("direction")
        if self._maybe_mod(a, b, u, v, count):
            return unsure("unknown")
        d = wrong("differs", proof=self.proof(a, u, v), kind="composition" if way == "other_way" else self.diagnose(a, u, v))
        d.d = {k: w for k, w in d.d.items() if w is not None}
        d.d["truth"] = self.show(u)
        return d

    def _maybe_mod(self, a, b, u, v, count):
        """625 = 1 in U(12), 35 = 11 mod 12: whole numbers that agree for a modulus that is in play."""
        if not (isinstance(u, Fraction) and isinstance(v, Fraction) and u.denominator == v.denominator == 1):
            return False
        written = [n for e in (a, b) for n in walk(e) if n["t"] == "g" and n["k"] == "mod"]
        if not (count or written or self.homs or self.chain_counts):
            return False
        moduli = [number(self.value(n["a"][1])) for n in written]
        for g in (self.G, *(q for h in self.homs.values() for q in (h.a, h.b))):
            if g is not None and g.kind in ("Z", "U"):
                moduli.append(g.n)
        if count and not (written or self.chain_counts) and any(n["t"] == "g" and n["k"] in ("ord", "phi", "size", "index", "gcd") for e in (a, b) for n in walk(e)):
            return False  # an order or a count is a plain whole number
        return any(m > 1 and (u - v) % m == 0 for m in moduli)

    def for_all(self, a, b, free, count):
        """x and y run through the whole group."""
        h = next(iter(self.homs.values()), None)
        g = h.a if h else self.group()
        if any(x in ("n", "m", "k") for x in free):
            raise Unknown("whole numbers")
        if len(g) ** len(free) > MANY:
            raise Unknown("many")

        def test():
            for xs in product(g.elems, repeat=len(free)):
                env = {x: El(g, v) for x, v in zip(free, xs)}
                u, v = self.value(a, env), self.value(b, env)
                if not self.match(u, v, count):
                    return False, u, v, env
            return True, None, None, None
        self.used_order = False
        ok, u, v, env = test()
        if ok:
            return right("for_all", points=len(g) ** len(free), notes=[])
        inside = {n["n"] for e in (a, b) for m in walk(e) if m["t"] == "call" and m["n"] in self.homs for n in walk(m["at"]) if n["t"] == "sym"}
        if self.letters([a]) != self.letters([b]) or not (set(free) <= inside or set(free) <= set("abghxy")):
            raise Unknown("undefined " + free[0])  # sigma^-1 = (1 2 3) is about one sigma that nobody introduced
        return wrong("differs", proof={"type": "for_all", "at": [{"name": x, "value": g.show(env[x].x)} for x in free], "left": self.show(u), "right": self.show(v)})

    # ---- showing --------------------------------------------------------------------------------------

    def show(self, v):
        if isinstance(v, Fraction):
            return str(v.numerator) if v.denominator == 1 else f"\\frac{{{v.numerator}}}{{{v.denominator}}}"
        if isinstance(v, El):
            return v.g.show(v.x)
        if isinstance(v, F.Group):
            return v.name
        if len(v.s) > 16:
            return f"\\{{{', '.join(v.g.show(x) for x in self.sort(v)[:8])}, \\dots\\}}"
        return "\\{" + ", ".join(v.g.show(x) for x in self.sort(v)) + "\\}"

    def sort(self, v):
        try:
            return sorted(v.s, key=lambda x: (x != v.g.one, x))
        except TypeError:
            return sorted(v.s, key=lambda x: (x != v.g.one, v.g.show(x)))

    def proof(self, raw, u, v):
        if raw["t"] == "g" and raw["k"] in ("ord", "size") and isinstance(u, Fraction) and isinstance(v, Fraction) and v.denominator == 1:
            try:
                x = self.value(raw["a"][0])
                if not isinstance(x, (F.Group, Set)):
                    x = self.as_el(x)
                    k = int(v)
                    if 0 < k <= 5000:
                        y = x.g.power(x.x, k)
                        return {"type": "order", "a": x.g.show(x.x), "value": str(int(u)), "right": str(k), "left": x.g.show(y), "why": "sum" if x.g.additive else "power", "expected": [x.g.show(x.g.one)], "same": y == x.g.one}
            except Unknown:
                pass
        if isinstance(u, (Set, F.Group)) and isinstance(v, (Set, F.Group)):
            g = u.g if isinstance(u, Set) else v.g if isinstance(v, Set) else None
            p, q = self.as_set(u, g), self.as_set(v, g)
            gone, more = p.s - q.s, q.s - p.s
            pick = lambda s: p.g.show(self.sort(Set(p.g, s))[0]) if s else None  # noqa: E731
            return {"type": "set", "missing": pick(gone), "extra": pick(more), "left": self.show(p)}
        if isinstance(u, El) and u.g.kind in ("S", "A") and isinstance(v, El) and len(u.x) == len(v.x):
            i = next(i for i in range(len(u.x)) if u.x[i] != v.x[i])
            return {"type": "permutation", "at": [], "a": str(i + 1), "left": str(u.x[i] + 1), "right": str(v.x[i] + 1), "back": self.back}
        return {"type": "values", "at": [], "left": self.show(u), "right": self.show(v), "truth": True}

    def diagnose(self, raw, u, v):
        k = raw.get("k") if raw["t"] == "g" else None
        if k in ("ord", "size") and isinstance(v, Fraction) and isinstance(u, Fraction):
            x = self.value(raw["a"][0])
            if isinstance(x, (F.Group, Set)):
                return None
            x = self.as_el(x)
            g = x.g
            if g.kind in ("Z", "C") and v == gcd(int(x.x), g.n):
                return "order_gcd"
            if g.kind == "Z" and v == x.x:
                return "order_itself"
            if g.kind in ("S", "A"):
                lens = [len(c) for c in F.cycles(x.x)]
                p = 1
                for q in lens:
                    p *= q
                if v == p or v == sum(lens):
                    return "order_product"
            if v.denominator == 1 and v > 0 and v % u == 0:
                return "order_least"
            if g.kind == "prod" and v == max(1, _prod(h.order(c) for h, c in zip(g.parts, x.x))):
                return "order_product"
        if k == "phi" and isinstance(v, Fraction):
            m = number(self.value(raw["a"][0]))
            return "phi_minus_one" if v == m - 1 else None
        if k == "sgn":
            return "sign_length"
        if k == "gen" and isinstance(v, Set) and u.g.one not in v.s:
            return "no_identity"
        if k in ("ker", "im"):
            other = self.value({**raw, "k": "im" if k == "ker" else "ker"})
            if isinstance(v, Set) and other.s == v.s:
                return "kernel_image"
            if k == "ker" and isinstance(v, Set) and v.g.one not in v.s:
                return "no_identity"
        if isinstance(u, Set) and isinstance(v, Set) and u.s and raw["t"] in ("add", "mul"):
            return "coset"
        if isinstance(u, El) and u.g.kind in ("S", "A") and isinstance(v, El) and raw["t"] == "pow" and v.x == u.g.inverse(u.x):
            return "wrong_inverse"
        return None

    # ---- judging -----------------------------------------------------------------------------------------

    def step(self, i, s):
        if any(n["t"] == "g" and n["k"] == "map" and n.get("v") == "phi" for n in nodes(s)) or "phi" in self.homs:
            s = {**s, "or": [[{**r, "e": [_phi_as_map(e) for e in r["e"]]} for r in alt] for alt in s["or"]]}
        readable = [k for k, q in enumerate(self.lines) if q]
        final = i == readable[-1]
        if i < self.hidden:
            v = self.give(s)
            if v is None:
                raise Unknown("problem")
            self.prev = None
            return v
        if not self.started and not self.hidden and (i == 0 or self._more(s)):
            keep = self.G, dict(self.defs), dict(self.homs), self.prev
            try:
                v = self.give(s)
            except NoGroup:
                raise
            except Unknown:
                v = None
            if v is not None:
                return v
            self.G, self.defs, self.homs, self.prev = keep
            if i == 0 and s["or"] and self.G is None:
                self._place(s)
                if s["or"][0][0]["e"][0].get("k") == "claim":
                    return given("problem")
        self.started = True
        if self.model and i == self.hidden:
            k = self.trapped(s)
            if k is not None:
                return wrong("model", trap=k, proof={"type": "model"})
        v = self.judge(s, final)
        if v.status == "wrong" and self._open_to_reading(s, v):
            v = unsure("unknown")
            for alt in s["or"]:
                for r in alt:
                    if r["e"][0]["t"] == "sym":
                        self.defs.pop(r["e"][0]["n"], None)  # which value it has now is not known
        if v.status == "wrong" and self.traps:
            k = self.trapped(s)
            if k is not None:
                v.d["trap"] = k
        return v

    def _open_to_reading(self, s, v):
        """The line may mean something else than what was checked."""
        kind = v.d.get("proof", {}).get("type")
        if self.G is not None and self.G.kind == "D" and kind == "values":
            return True  # D_8 of order 8 or of order 16, both are written
        two = any(h.a.kind != h.b.kind or h.a.n != h.b.n for h in self.homs.values())
        bare = any(not any(m["t"] == "call" and m["n"] in self.homs for m in walk(e)) for alt in s["or"] for r in alt for e in r["e"])
        if two and (kind == "order" or kind == "for_all" and bare or any(n["t"] == "g" and n["k"] == "gen" for n in nodes(s))):
            return True  # which of the two groups is meant is not written
        for alt in s["or"]:
            for r in alt:
                a = r["e"][0]
                # a letter given a second value: d = gcd(9, 12) after d = gcd(8, 12)
                if len(r["e"]) > 1 and a["t"] == "sym" and a["n"] in self.defs and r["e"][1]["t"] == "g" and (r["e"][1]["k"] in ("gcd", "lcm", "ord") or r["e"][1]["k"] == "gen" and r["e"][1]["a"][0]["t"] == "num"):
                    return True
        return False

    def _place(self, s):
        """A claim as the first line still tells which group we are in."""
        for n in nodes(s):
            if n["t"] == "g" and n["k"] in ("group", "times"):
                v = self.value(n)
                if isinstance(v, F.Group) and self.G is None:
                    self.G = v
                    return

    def _more(self, s):
        """Another line of the problem: a map, its rule, a subgroup, an order, an equation when nothing is asked yet."""
        if self.eqn or len(s["or"]) != 1:
            return False
        for r in s["or"][0]:
            a = r["e"][0]
            if a["t"] == "g" and a["k"] == "map":
                continue
            if a["t"] == "call" and a["n"] in self.homs and self.homs[a["n"]].rule is None:
                continue
            if a["t"] == "g" and a["k"] in ("size", "ord") and a["a"][0]["t"] == "sym" and self.G is None and a["a"][0]["n"] not in self.sizes:
                continue
            if a["t"] == "g" and a["k"] == "claim" and a["v"] in ("left_to_right", "right_to_left"):
                continue
            if len(r["e"]) == 2 and r["o"] == ["="] and self.prev is not None and self.prev["t"] == "g" and self.prev["k"] in ("group", "times") and len(self.letters(r["e"]) & {"x", "y"}) == 1 and a["t"] != "sym":
                continue
            return False
        return True

    def judge(self, s, final):
        if s["empty"]:
            if self.eqn:
                return right("solutions", points=len(self.G), notes=[]) if not self.eqn[1] else wrong("lost", proof={"type": "solves", "at": [{"name": self.eqn[0], "value": self.G.show(min(self.eqn[1]))}]})
            return unsure("unknown")
        if self.eqn and self.eqn[0] in set().union(*(self.letters(r["e"]) for alt in s["or"] for r in alt)):
            return self.solving(s, final)
        if len(s["or"]) != 1:
            return unsure("unknown")
        verdicts = [self.relation(s, r) for r in s["or"][0]]
        return worst(verdicts)

    def relation(self, s, r):
        e = r["e"]
        a = e[0]
        if a["t"] == "g" and a["k"] == "claim":
            return self.claim(a)
        if a["t"] == "g" and a["k"] == "map":
            return self._give(r, s) or unsure("unknown")
        if r["o"] and set(r["o"]) != {"="}:
            if len(e) == 2:
                got = self.pair(e[0], e[1])
                if got.status == "unsure":
                    return got
                return right("same", points=1, notes=[]) if got.status == "wrong" else wrong("equal", proof={"type": "equal", "left": self.show(self.value(e[0]))})
            return unsure("mixed")
        if s["lead"] != "=":
            self.counted = False
        if s["lead"] == "=":
            if self.prev is None:
                return unsure("unrelated")
            return self.chain(self.prev, e, 0)
        if not r["o"]:
            old, self.prev = self.prev, a
            if old is not None and not self.letters([a, old]) and self._same_safely(old, a):
                return right("same", points=1, notes=[])
            self.value(a) if not self.letters([a]) else None
            return given("expression")
        if a["t"] == "call" and a["n"] in self.homs and self.homs[a["n"]].rule is None:
            return self._rule(a, e[1]) or unsure("unknown")
        new = a["t"] == "sym" and a["n"] not in self.defs and a["n"] in self.letters([a])
        if a["t"] == "g" and a["k"] in ("size", "ord") and a["a"][0]["t"] == "sym" and a["a"][0]["n"] in self.letters([a["a"][0]]):
            raise Unknown("undefined")
        if new:
            if self.letters(e[1:]):
                raise Unknown("undefined")
            self.defs[a["n"]] = self.value(e[1])
            if len(e) == 2:
                self.prev = e[1]
                return given("definition")
            was = self.back
            got = self.chain(e[1], e[2:], 1)
            if self.back != was:
                self.defs[a["n"]] = self.value(e[1])  # the line itself settled which way products read
            return got
        return self.chain(a, e[1:], 0)

    def _same_safely(self, a, b):
        try:
            return self.pair(a, b).status == "right"
        except Unknown:
            return False

    def chain(self, a, segments, start):
        count = self.counting(a, *segments) or self.counted
        self.counted = count
        self.chain_counts = count and (len(segments) > 1 or any(n["t"] == "g" and n["k"] == "mod" for e in (a, *segments) for n in walk(e)))
        last, home = None, self.G
        try:
            return self._chain(a, segments, start, count, last)
        finally:
            self.G = home

    def _chain(self, a, segments, start, count, last):
        for k, b in enumerate(segments):
            v = self.pair(a, b, count)
            if self.homs and v.status == "right" and self.last_group is not None:
                self.G = self.last_group  # f(3) + f(3) = 6 = 2 goes on in the target group
            v.d["segment"] = k + start
            if v.status != "right":
                return v
            a, last = b, v
        self.prev = segments[-1]
        return last

    # ---- equations in the group ------------------------------------------------------------------------------

    def solutions(self, s, x):
        g = self.group()
        out = set()
        for v in g.elems:
            env = {x: El(g, v)}
            for alt in s["or"]:
                if all(self._true(r, env) for r in alt):
                    out.add(v)
                    break
        return out

    def _true(self, r, env):
        if r["e"][0]["t"] == "g" and r["e"][0]["k"] == "claim":
            if r["e"][0]["v"] != "cong":
                raise Unknown("claim")
            *sides, m = r["e"][0]["a"]
            m = number(self.value(m))
            vals = [self.value(c, {k: Fraction(v.x) for k, v in env.items()}) for c in sides]
            if self.G.kind != "Z" or self.G.n % m:
                raise Unknown("other modulus")
            return all((number(a) - number(b)) % m == 0 for a, b in zip(vals, vals[1:]))
        vals = [self.value(e, env) for e in r["e"]]
        return all(self.match(a, b, False) == (o == "=") for a, b, o in zip(vals, vals[1:], r["o"]))

    def solving(self, s, final):
        x, good = self.eqn
        if any(self.letters(r["e"]) - {x} for alt in s["or"] for r in alt):
            raise Unknown("undefined")
        got = self.solutions(s, x)
        g = self.G
        lost, more = good - got, got - good
        at = lambda v: [{"name": x, "value": g.show(v)}]  # noqa: E731
        if lost:
            v = min(lost)
            others = [self._try(q, x) for q in self.lines[max(1, self.hidden):] if q and q is not s and q["or"]]
            cases = set().union(*(t for t in others if t < good))
            if got & good and lost <= cases:
                return right("case", points=len(g), notes=["case"])
            return wrong("lost", kind="cancelled_mod" if good & got else None, proof={"type": "solves", "at": at(v)})
        if more and final:
            return wrong("added", proof={"type": "solves_not", "at": at(min(more))})
        return right("solutions", points=len(g), notes=["multiplied"] if more else [])

    def _try(self, s, x):
        try:
            return self.solutions(s, x)
        except Unknown:
            return set()

    # ---- claims ------------------------------------------------------------------------------------------------

    def claim(self, n):
        v, a = n["v"], n["a"]
        no = v.startswith("not_")
        v = v.removeprefix("not_")
        if v in ("left_to_right", "right_to_left"):
            return given("assumption")
        if v in ("left_cosets", "right_cosets"):
            got = self.listing("cosets" if v == "left_cosets" else v, a) if v == "right_cosets" else self.listing(v, a)
            return got
        if v in ("generators", "subgroups", "cosets", "order_elements"):
            return self.listing(v, a)
        true, proof, kind = self.holds(v, a)
        if true != no:
            return right("claim", points=1, notes=[])
        out = {"proof": {"type": "claim", "why": v, **(proof or {})}}
        if no:
            out["proof"] = {"type": "claim_true", "why": v, "a": self.show(self.value(a[0])) if v not in ("hom", "injective", "surjective", "isomorphism") else a[0].get("n", "f")}
        if kind and not no:
            out["kind"] = kind
        return wrong("claim", **out)

    def holds(self, v, a):
        """(true, proof when false, kind)"""
        if v == "cong":
            *sides, m = a
            m = number(self.value(m))
            if self.letters(a):
                raise Unknown("undefined")
            vals = [number(self.value(c)) for c in sides]
            bad = next(((p, q) for p, q in zip(vals, vals[1:]) if (p - q) % m), None)
            return bad is None, bad and {"left": str(bad[0] % m), "right": str(bad[1] % m), "value": str(m)}, None
        if v in ("hom", "injective", "surjective", "isomorphism"):
            return self.map_claim(v, a[0])
        if v in ("even", "odd"):
            p = self.as_el(self.value(a[0]))
            if p.g.kind not in ("S", "A"):
                raise Unknown("sign")
            k = sum(len(c) - 1 for c in F.cycles(p.x))
            return (k % 2 == 0) == (v == "even"), {"a": self.show(p), "value": str(k)}, "sign_length"
        first = self.value(a[0])
        if v == "in":
            s = self.as_set(self.value(a[1]))
            return self.as_el(first, s.g).x in s.s, {"a": self.show(first), "left": self.show(s)}, None
        if v == "iso":
            g, h = self.as_group(first), self.as_group(self.value(a[1]))
            if F.isomorphic(g, h):
                return True, None, None
            p, q = g.profile(), h.profile()
            if len(g) != len(h):
                return False, {"case": "size", "left": str(len(g)), "right": str(len(h))}, "iso_order"
            k = max((k for k in set(p) | set(q) if p.get(k, 0) != q.get(k, 0)), default=None)
            if k is None:
                return False, {"case": "other"}, "iso_order"
            return False, {"case": "orders", "value": str(k), "left": str(p.get(k, 0)), "right": str(q.get(k, 0))}, "iso_order"
        if v in ("cyclic", "abelian"):
            g = self.as_group(first)
            if v == "abelian":
                got = g.not_commuting()
                return got is None, got and {"a": g.show(got[0]), "b": g.show(got[1]), "left": g.show(g.op(*got)), "right": g.show(g.op(got[1], got[0]))}, None
            top = max(g.profile())
            return top == len(g), {"value": str(top), "left": str(len(g))}, "not_cyclic"
        if v in ("subgroup", "normal", "subset"):
            big = self.value(a[1]) if len(a) == 2 else self.group()
            s = self.as_set(first, big if isinstance(big, F.Group) else big.g)
            whole = self.as_set(big, s.g)
            out = s.s - whole.s
            if out:
                return False, {"case": "outside", "a": s.g.show(next(iter(out)))}, None
            if v == "subset":
                return True, None, None
            bad = s.g.closed(s.s)
            if bad:
                why, p, q, c = bad
                return False, {"case": why, **({} if p is None else {"a": s.g.show(p), "b": s.g.show(q), "left": s.g.show(c)})}, "not_subgroup"
            if v == "normal":
                g = F.restrict(s.g, whole.s) if len(a) == 2 and isinstance(big, Set) else s.g
                got = g.not_normal(s.s)
                if got:
                    return False, {"case": "conjugate", "a": g.show(got[0]), "b": g.show(got[1]), "left": g.show(got[2])}, "not_normal"
            return True, None, None
        raise Unknown(v)

    def map_claim(self, v, a):
        h = self.homs.get(a.get("n"))
        if h is None or h.rule is None:
            raise Unknown("undefined map")
        table = {x: self.apply(h.name, El(h.a, x)).x for x in h.a.elems}
        if v in ("hom", "isomorphism"):
            for x in h.a.elems:
                for y in h.a.elems:
                    p, q = table[h.a.op(x, y)], h.b.op(table[x], table[y])
                    if p != q:
                        return False, {"why": "hom", "a": h.a.show(x), "b": h.a.show(y), "left": h.b.show(p), "right": h.b.show(q), "additive": [h.a.additive, h.b.additive], "name": h.name}, "not_hom"
        if v in ("injective", "isomorphism"):
            seen = {}
            for x, y in table.items():
                if y in seen:
                    return False, {"why": "injective", "a": h.a.show(seen[y]), "b": h.a.show(x), "left": h.b.show(y), "name": h.name}, None
                seen[y] = x
        if v in ("surjective", "isomorphism"):
            gone = set(h.b.elems) - set(table.values())
            if gone:
                return False, {"why": "surjective", "a": h.b.show(min(gone, key=h.b.show)), "name": h.name}, None
        return True, None, None

    def listing(self, v, a):
        """üreteçler: 1, 5, 7, 11 : exactly these."""
        side = v
        about = None if a[0].get("k") == "none" else a[0]
        items = a[1:]
        if v == "order_elements":
            g, k = self.group(), number(self.value(about)) if about else None
            if k is None:
                raise Unknown("elements")
            want, got = {x for x in g.elems if g.order(x) == k}, {self.as_el(self.value(c), g).x for c in items}
        elif v == "generators":
            g = self.as_group(self.value(about)) if about else self.group()
            want, got = {x for x in g.elems if g.order(x) == len(g)}, {self.as_el(self.value(c), g).x for c in items}
        elif v == "subgroups":
            g = self.as_group(self.value(about)) if about else self.group()
            want, got = g.subgroups(), {frozenset(self.as_set(self.value(c), g).s) if not isinstance(self.value(c), Fraction) else None for c in items}
            bad = next((s for s in got if s is not None and g.closed(s)), None)
            if bad is not None:
                why = g.closed(bad)
                return wrong("claim", kind="not_subgroup", proof={"type": "claim", "why": "subgroup", "case": why[0], **({} if why[1] is None else {"a": g.show(why[1]), "b": g.show(why[2]), "left": g.show(why[3])})})
        else:
            named = [d for d in self.defs.values() if isinstance(d, Set) and not d.g.closed(d.s)]
            if not about and len({d.s for d in named}) > 1:
                raise Unknown("cosets of which subgroup")
            s = self.as_set(self.value(about)) if about else next(iter(named), None)
            if s is None:
                raise Unknown("cosets")
            g = s.g
            want = {F.coset(g, x, s.s) for x in g.elems}
            other = {frozenset(g.op(h, x) for h in s.s) for x in g.elems}
            got = {frozenset(self.as_set(self.value(c), g).s) for c in items}
            if side == "right_cosets" or side == "cosets" and got == other:
                want = other
        if None in got:
            raise Unknown("items")
        if want == got:
            return right("list", points=len(want), notes=[])
        text = lambda q: self.show(Set(g, q)) if isinstance(q, frozenset) and v != "generators" else g.show(q)  # noqa: E731
        first = lambda s: min((text(q) for q in s), key=lambda t: (len(t), t)) if s else None  # noqa: E731
        return wrong("list", kind="list_" + v, proof={"type": "list", "why": v, "missing": first(want - got), "extra": first(got - want), "value": str(len(want)), "right": str(len(got))})

    def trapped(self, s):
        """Which known wrong set-up this line is: the same list, the same equation, or the same value for the same thing."""
        for k, t in enumerate(self.traps):
            if t["or"] == s["or"]:
                return k
            for alt in t["or"]:
                for q in alt:
                    for mine in (r for m in s["or"] for r in m):
                        try:
                            if self.letters(q["e"]) or self.letters(mine["e"]):
                                if self.eqn and self.solutions(t, self.eqn[0]) == self.solutions(s, self.eqn[0]) != self.eqn[1]:
                                    return k
                                continue
                            a, b = q["e"][0], mine["e"][0]
                            if len(q["e"]) > 1 and a["t"] == "g" and a["k"] in COUNTING and (b.get("k") != a["k"] or len(mine["e"]) < 2):
                                continue
                            if a["t"] == b["t"] == "g" and a["k"] == b["k"] == "claim":
                                continue
                            if self.match(self.value(q["e"][-1]), self.value(mine["e"][-1]), True):
                                return k
                        except Unknown:
                            continue
        return None


def _phi_as_map(n):
    """phi is Euler's function unless the problem gave a map that name."""
    n = T.rebuild(n, _phi_as_map)
    return {"t": "call", "n": "phi", "at": n["a"][0]} if n["t"] == "g" and n["k"] == "phi" else n


def _prod(vals):
    out = 1
    for v in vals:
        out *= v
    return out


def walk(n):
    yield n
    for c in T.children(n):
        yield from walk(c)


def nodes(s):
    if s:
        for alt in s["or"]:
            for r in alt:
                for e in r["e"]:
                    yield from walk(e)


def worst(verdicts):
    order = {"wrong": 0, "unsure": 1, "right": 2, "given": 3}
    return min(verdicts, key=lambda v: order[v.status])


def run(lines, hidden=0, model=False, traps=(), stop=True, seconds=STEP_SECONDS, back=False):
    c = Groups(lines, hidden, model, traps, back)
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
        except NoGroup:
            v = unsure("no_group")
        except Unknown as u:
            v = unsure("new_symbol" if "undefined" in str(u) else "unknown")
        except (RecursionError, MemoryError, OverflowError):
            v = unsure("too_big")
        except Exception as e:  # a bug of ours must never look like a mistake of the student
            v = unsure("internal", error=type(e).__name__ + ": " + str(e)[:80])
        if v.status == "unsure" and s["lead"] != "=":
            c.prev = None
        out.append(v)
        if v.status == "wrong" and stop:
            break
    return out, c
