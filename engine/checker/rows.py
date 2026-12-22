"""Row operations on matrices with rational entries."""

from __future__ import annotations

from fractions import Fraction

from . import tree as T
from .compare import show


def matrix_rows(m):
    out = []
    for r in m["r"]:
        row = [T.rational(c) for c in r]
        if any(c is None for c in row):
            return None
        out.append(row)
    return out


def rref(rows):
    rows = [list(r) for r in rows]
    lead = 0
    for c in range(len(rows[0])):
        p = next((i for i in range(lead, len(rows)) if rows[i][c] != 0), None)
        if p is None:
            continue
        rows[lead], rows[p] = rows[p], rows[lead]
        f = rows[lead][c]
        rows[lead] = [x / f for x in rows[lead]]
        for i in range(len(rows)):
            if i != lead and rows[i][c] != 0:
                g = rows[i][c]
                rows[i] = [x - g * y for x, y in zip(rows[i], rows[lead])]
        lead += 1
        if lead == len(rows):
            break
    return [r for r in rows if any(r)]


def in_span(basis, row):
    """basis is reduced"""
    row = list(row)
    for b in basis:
        p = next(i for i, x in enumerate(b) if x)
        if row[p]:
            g = row[p]
            row = [x - g * y for x, y in zip(row, b)]
    return not any(row)


def witness(basis, row):
    """A vector that every row of the old matrix sends to zero and `row` doesn't."""
    width = len(row)
    pivots = [next(i for i, x in enumerate(b) if x) for b in basis]
    for f in range(width - 1, -1, -1):
        if f in pivots:
            continue
        v = [Fraction(0)] * width
        v[f] = Fraction(1)
        for b, p in zip(basis, pivots):
            v[p] = -b[f]
        s = sum(a * b for a, b in zip(row, v))
        if s:
            return v, s
    return None


def _coefficients(e, k):
    """R2 - 3 R1 as {2: 1, 1: -3}, or None"""
    out = {}
    for r in range(1, k + 1):
        table = {f"R_{j}": T.num(int(j == r)) for j in range(1, 7)}
        v = T.rational(T.substitute(e, table))
        if v is None:
            return None
        out[r] = v
    zero = T.rational(T.substitute(e, {f"R_{j}": T.num(0) for j in range(1, 7)}))
    if zero != 0 or T.free(e) - {f"R_{j}" for j in range(1, k + 1)}:
        return None
    both = T.rational(T.substitute(e, {f"R_{j}": T.num(1) for j in range(1, 7)}))
    return out if both == sum(out.values()) else None


def apply(rows, ops, simultaneous):
    rows = [list(r) for r in rows]
    source = [list(r) for r in rows]
    for op in ops:
        if op["k"] == "swap":
            i, j = op["i"] - 1, op["j"] - 1
            if max(i, j) >= len(rows):
                return None
            rows[i], rows[j] = rows[j], rows[i]
            source = [list(r) for r in rows]
            continue
        c = _coefficients(op["e"], len(rows))
        if c is None or op["i"] > len(rows):
            return None
        use = source if simultaneous else rows
        rows[op["i"] - 1] = [sum(c[r] * use[r - 1][q] for r in c) for q in range(len(rows[0]))]
    return rows


def judge_rows(old, new, ops):
    a, b = matrix_rows(old), matrix_rows(new)
    if a is None or b is None:
        return {"status": "unsure", "code": "row_symbols"}
    if len(a[0]) != len(b[0]):
        return {"status": "unsure", "code": "shape"}
    if ops:
        want = [w for w in (apply(a, ops, False), apply(a, ops, True)) if w is not None]
        if not want:
            return {"status": "unsure", "code": "row_operation"}
        if any(w == b for w in want):
            useless = any(o["k"] == "set" and _coefficients(o["e"], len(a)).get(o["i"], 0) == 0 for o in ops)
            if useless:
                return {"status": "unsure", "code": "row_lost"}
            return {"status": "right", "code": "row", "points": 0, "notes": []}
        w = want[0]
        if len(w) != len(b):
            return {"status": "unsure", "code": "shape"}
        r = next(i for i in range(len(w)) if w[i] != b[i])
        q = next(j for j in range(len(w[r])) if w[r][j] != b[r][j])
        wrong_cells = sum(x != y for p, s in zip(w, b) for x, y in zip(p, s))
        return {
            "status": "wrong", "code": "row",
            "proof": {"type": "row", "row": r + 1, "col": q + 1, "expected": [show(x) for x in w[r]], "got": [show(x) for x in b[r]], "before": [show(x) for x in a[r]] if r < len(a) else None},
            "kind": "row_slip" if wrong_cells <= 2 else "row_other",
            "fix": _matrix(w, new.get("aug")),
        }
    basis = rref(a)
    for i, row in enumerate(b):
        if not in_span(basis, row):
            v, s = witness(basis, row)
            return {
                "status": "wrong", "code": "row_free",
                "proof": {"type": "row_vector", "row": i + 1, "vector": [show(x) for x in v], "value": show(s), "augmented": bool(new.get("aug"))},
                "kind": "row_slip", "fix": _row_fix(a, b, i, new.get("aug")),
            }
    if len(rref(b)) != len(basis):
        return {"status": "wrong", "code": "row_rank", "proof": {"type": "row_rank", "before": len(basis), "after": len(rref(b))}, "kind": "row_lost"}
    if _simple(a, b):
        return {"status": "right", "code": "row", "points": 0, "notes": []}
    return {"status": "unsure", "code": "row_which"}


def _matrix(rows, aug):
    return {"t": "mat", "r": [[T.num(x) for x in r] for r in rows], "aug": aug}


def _single(row, a, k):
    """row = p * a[k] + q * a[j] with a usual choice of p and q"""
    if row == a[k]:
        return True
    if any(row) and any(a[k]):
        c = next((x / y for x, y in zip(row, a[k]) if y), None)
        if c and all(x == c * y for x, y in zip(row, a[k])):
            return True
    for j in range(len(a)):
        if j == k:
            continue
        for p in (1,):
            d = [x - p * y for x, y in zip(row, a[k])]
            q = next((x / y for x, y in zip(d, a[j]) if y), None)
            if q is not None and all(x == q * y for x, y in zip(d, a[j])):
                return True
    return False


def _simple(a, b):
    """b comes from a by one round of ordinary operations, in any order of the rows."""
    if len(a) != len(b):
        return [r for r in a if any(r)] == [r for r in b if any(r)]
    if sorted(a) == sorted(b):
        return True
    if all(_single(b[i], a, i) for i in range(len(b))):
        return True
    # one swap first, then ordinary operations
    n = len(a)
    for i in range(n):
        for j in range(i + 1, n):
            c = list(a)
            c[i], c[j] = c[j], c[i]
            if all(_single(b[k], c, k) for k in range(n)):
                return True
    # operations one after another: rows already changed are used for the next ones
    cur = [list(r) for r in a]
    for k in range(n):
        if _single(b[k], cur, k):
            cur[k] = b[k]
        else:
            return _reduced(a, b)
    return True


def _reduced(a, b):
    """The fully reduced form is unique, so jumping straight to it is fine when it has something to say."""
    r = rref(a)
    full = r + [[Fraction(0)] * len(a[0])] * (len(b) - len(r))
    return b == full


def _row_fix(a, b, i, aug):
    """Smallest change of row i that makes it a combination again: one entry."""
    basis = rref(a)
    row = b[i]
    for q in range(len(row) - 1, -1, -1):
        for p in range(len(basis) + 1):
            pass
        # solve for entry q: the condition is linear in it
        lo = list(row)
        lo[q] = Fraction(0)
        hi = list(row)
        hi[q] = Fraction(1)
        got = _solve_entry(basis, lo, hi)
        if got is not None:
            out = [list(r) for r in b]
            out[i][q] = got
            if any(out[i]):
                return _matrix(out, aug)
    return None


def _residual(basis, row):
    row = list(row)
    for b in basis:
        p = next(i for i, x in enumerate(b) if x)
        if row[p]:
            g = row[p]
            row = [x - g * y for x, y in zip(row, b)]
    return row


def _solve_entry(basis, lo, hi):
    a, b = _residual(basis, lo), _residual(basis, hi)
    t = None
    for x, y in zip(a, b):
        d = y - x
        if d == 0:
            if x != 0:
                return None
            continue
        s = -x / d
        if t is None:
            t = s
        elif t != s:
            return None
    return t
