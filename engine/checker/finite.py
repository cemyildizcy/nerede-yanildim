"""Finite groups, element by element. Everything is computed; nothing is looked up."""

from __future__ import annotations

from itertools import permutations, product
from math import gcd

from .evaluate import Unknown

LARGEST = 800


class Group:
    """name, the operation, the identity and a way to print elements. Elements are hashable Python values."""

    def __init__(self, kind, name, elems, op, one, show, additive=False, n=0, parts=(), sub=None):
        self.kind, self.name, self._elems, self.op, self.one, self.show = kind, name, elems, op, one, show
        self.additive, self.n, self.parts, self.sub = additive, n, parts, sub
        self._list = None

    @property
    def elems(self):
        if self._list is None:
            self._list = list(self._elems())
            if len(self._list) > LARGEST:
                raise Unknown("large group")
        return self._list

    def __bool__(self):
        return True  # never list a large group only to ask whether there is one

    def __len__(self):
        return len(self.elems)

    def __contains__(self, x):
        return x in self._set()

    def _set(self):
        if not hasattr(self, "_as_set"):
            self._as_set = frozenset(self.elems)
        return self._as_set

    def power(self, x, k):
        if k < 0:
            x, k = self.inverse(x), -k
        out = self.one
        while k:
            if k & 1:
                out = self.op(out, x)
            x = self.op(x, x)
            k >>= 1
        return out

    def order(self, x):
        y, k = x, 1
        while y != self.one:
            y, k = self.op(y, x), k + 1
            if k > 5000:
                raise Unknown("order")
        return k

    def inverse(self, x):
        return self.power(x, self.order(x) - 1)

    def generated(self, xs):
        out, new = {self.one}, [self.one]
        while new:
            y = new.pop()
            for x in xs:
                z = self.op(y, x)
                if z not in out:
                    out.add(z)
                    new.append(z)
                    if len(out) > LARGEST:
                        raise Unknown("large group")
        return frozenset(out)

    def closed(self, s):
        """None when s is a subgroup, otherwise what breaks it."""
        if self.one not in s:
            return "identity", None, None, None
        for a in s:
            for b in s:
                c = self.op(a, b)
                if c not in s:
                    return "closed", a, b, c
        return None

    def not_normal(self, s):
        """(g, h, g h g^-1) outside s, or None."""
        for g in self.elems:
            back = self.inverse(g)
            for h in s:
                c = self.op(self.op(g, h), back)
                if c not in s:
                    return g, h, c
        return None

    def not_commuting(self, s=None):
        s = list(s if s is not None else self.elems)
        for a in s:
            for b in s:
                if self.op(a, b) != self.op(b, a):
                    return a, b
        return None

    def profile(self, s=None):
        """{order: how many elements}"""
        out = {}
        for x in (s if s is not None else self.elems):
            k = self.order(x)
            out[k] = out.get(k, 0) + 1
        return out

    def subgroups(self):
        """All of them, for small groups."""
        if len(self) > 60:
            raise Unknown("large group")
        cyclic = {self.generated([x]) for x in self.elems}
        found, new = set(cyclic), list(cyclic)
        while new:
            s = new.pop()
            for c in cyclic:
                if not c <= s:
                    t = self.generated(list(s | c))
                    if t not in found:
                        found.add(t)
                        new.append(t)
        return found


def _sub_name(k):
    return f"_{{{k}}}"


def cyclic(n):
    return Group("Z", f"\\mathbb{{Z}}{_sub_name(n)}", lambda: range(n), lambda a, b: (a + b) % n, 0, str, additive=True, n=n)


def units(n):
    return Group("U", f"U({n})", lambda: [k for k in range(1, max(n, 2)) if gcd(k, n) == 1], lambda a, b: a * b % n, 1 % n if n > 1 else 0, str, n=n)


def powers(n, letter="a"):
    """C_n = <a>, elements a^k"""
    show = lambda k: "e" if k == 0 else letter if k == 1 else f"{letter}^{{{k}}}"  # noqa: E731
    return Group("C", f"\\langle {letter}\\rangle", lambda: range(n), lambda a, b: (a + b) % n, 0, show, n=n)


def after(p, q):
    """p q: first q, then p"""
    return tuple(p[i] for i in q)


def cycles(p):
    out, seen = [], set()
    for i in range(len(p)):
        if i in seen or p[i] == i:
            continue
        c, j = [i], p[i]
        while j != i:
            c.append(j)
            j = p[j]
        seen |= set(c)
        out.append(tuple(k + 1 for k in c))
    return out


def show_perm(p):
    return "".join("(" + "\\;".join(map(str, c)) + ")" for c in cycles(p)) or "e"


def sign(p):
    return -1 if sum(len(c) - 1 for c in cycles(p)) % 2 else 1


def symmetric(n):
    return Group("S", f"S{_sub_name(n)}", lambda: permutations(range(n)) if n <= 6 else _large(), after, tuple(range(n)), show_perm, n=n)


def alternating(n):
    return Group("A", f"A{_sub_name(n)}", lambda: [p for p in permutations(range(n)) if sign(p) == 1] if n <= 6 else _large(), after, tuple(range(n)), show_perm, n=n)


def _large():
    raise Unknown("large group")


def dihedral(n):
    """(k, f) is r^k s^f with s r = r^-1 s; it has 2n elements."""
    def op(a, b):
        return ((a[0] + (-b[0] if a[1] else b[0])) % n, a[1] ^ b[1])

    def show(x):
        r = "" if x[0] == 0 else "r" if x[0] == 1 else f"r^{{{x[0]}}}"
        return (r + ("s" if x[1] else "")) or "e"
    return Group("D", f"D{_sub_name(n)}", lambda: [(k, f) for f in (0, 1) for k in range(n)], op, (0, 0), show, n=n)


_Q = {("i", "j"): (1, "k"), ("j", "k"): (1, "i"), ("k", "i"): (1, "j"), ("j", "i"): (-1, "k"), ("k", "j"): (-1, "i"), ("i", "k"): (-1, "j")}


def quaternion():
    def op(a, b):
        s = a[0] * b[0]
        if a[1] == "1":
            return s, b[1]
        if b[1] == "1":
            return s, a[1]
        if a[1] == b[1]:
            return -s, "1"
        t, c = _Q[a[1], b[1]]
        return s * t, c
    return Group("Q", "Q_{8}", lambda: [(s, c) for c in "1ijk" for s in (1, -1)], op, (1, "1"), lambda x: ("-" if x[0] < 0 else "") + x[1], n=8)


def direct(gs):
    names = " \\times ".join(g.name for g in gs)
    return Group("prod", names, lambda: product(*(g.elems for g in gs)), lambda a, b: tuple(g.op(p, q) for g, p, q in zip(gs, a, b)), tuple(g.one for g in gs),
                 lambda x: "(" + ",".join(g.show(c) for g, c in zip(gs, x)) + ")", additive=all(g.additive for g in gs), parts=tuple(gs))


def coset(g, x, s):
    return frozenset(g.op(x, h) for h in s)


def quotient(g, s):
    if g.closed(s) or g.not_normal(s):
        raise Unknown("not normal")

    def show(c):
        x = min(c, key=lambda q: (q != g.one, g.show(q)))
        return ("" if x == g.one else g.show(x) + ("+" if g.additive else "")) + "N"
    out = Group("quot", f"{g.name}/N", lambda: {coset(g, x, s) for x in g.elems}, lambda a, b: frozenset(coset(g, next(iter(a)), b)), frozenset(s), show, additive=g.additive, parts=(g,), sub=frozenset(s))
    return out


def restrict(g, s):
    """A subgroup as a group of its own."""
    return Group("sub", g.name, lambda: list(s), g.op, g.one, g.show, additive=g.additive, n=g.n, parts=(g,))


def isomorphic(g, h):
    if len(g) != len(h):
        return False
    if g.profile() != h.profile():
        return False
    a, b = g.not_commuting() is None, h.not_commuting() is None
    if a != b:
        return False
    if a:
        return True  # finite abelian groups with the same number of elements of every order
    if len(g) > 60:
        raise Unknown("large group")
    gens, made = [], frozenset([g.one])
    for x in sorted(g.elems, key=g.order, reverse=True):
        if x not in made:
            gens.append(x)
            made = g.generated(gens)
        if len(made) == len(g):
            break
    choices = [[y for y in h.elems if h.order(y) == g.order(x)] for x in gens]
    return any(_extends(g, h, dict(zip(gens, pick))) for pick in product(*choices))


def _extends(g, h, images):
    """Does sending the generators to these images give a bijective homomorphism?"""
    f, new = {g.one: h.one}, [g.one]
    while new:
        x = new.pop()
        for a, b in images.items():
            y, z = g.op(x, a), h.op(f[x], b)
            if y in f:
                if f[y] != z:
                    return False
            else:
                f[y] = z
                new.append(y)
    return len(set(f.values())) == len(g)


def totient(n):
    return sum(1 for k in range(1, n + 1) if gcd(k, n) == 1)
