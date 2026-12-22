"""Generated steps: SymPy rewrites a random problem in a way that keeps its value, so every step is right.
A second half changes one number or sign and must not be called right.

python tools/fuzz.py --n 1200 --seed 1
"""

import argparse
import json
import random
import re
import sys

import sympy as sp

from run_cases import check_all

x, y = sp.symbols("x y")


def text(e):
    s = sp.sstr(e, order=None)
    s = s.replace("**", "^").replace("log(", "ln(").replace("Abs(", "abs(")
    s = re.sub(r"\ba(sin|cos|tan)\(", r"arc\1(", s)
    return re.sub(r"\bE\b", "e", s)


def poly(r, deg=2, big=6):
    return sum(r.randint(-big, big) * x ** k for k in range(deg)) + r.choice([1, 1, 2, 3, -1]) * x ** deg


def atom(r):
    return r.choice([sp.sin(x), sp.cos(x), sp.exp(x), sp.exp(2 * x), sp.sin(3 * x), x, x ** 2, sp.atan(x), sp.sqrt(x ** 2 + 1), sp.log(x ** 2 + 1)])


def simplify_case(r):
    k = r.randint(0, 7)
    a, b, c = (r.randint(-5, 5) or 1 for _ in range(3))
    if k == 0:
        e = poly(r, r.randint(1, 2)) * poly(r, r.randint(1, 3))
        return e, sp.expand(e)
    if k == 1:
        e = sp.expand((x - a) * (x - b) * (x + c))
        return e, sp.factor(e)
    if k == 2:
        e = sp.Integer(a) / (x - b) + sp.Integer(c) / (x + 7)
        return e, sp.together(e)
    if k == 3:
        e = sp.Rational(a, c) / ((x - b) * (x + 8))
        return e, sp.apart(e, x)
    if k == 4:
        e = (a * sp.sin(x) + b * sp.cos(x)) ** 2
        return e, sp.expand(e)
    if k == 5:
        e = sp.sin(x) ** 4 - sp.cos(x) ** 4 + a * sp.sin(2 * x)
        return e, sp.trigsimp(e)
    if k == 6:
        e = (a + sp.sqrt(x ** 2 + 4)) * (b - sp.sqrt(x ** 2 + 4))
        return e, sp.expand(e)
    e = (a * x + y) ** 2 - (x - b * y) ** 2
    return e, sp.factor(e) if r.random() < 0.5 else sp.expand(e)


def lines_simplify(r):
    a, b = simplify_case(r)
    return "simplify", [text(a)], b


def lines_derivative(r):
    k = r.randint(0, 3)
    f = atom(r) * poly(r, r.randint(1, 2)) if k == 0 else atom(r) / (x ** 2 + r.randint(1, 5)) if k == 1 else \
        atom(r).subs(x, poly(r, 2, 3)) if k == 2 else poly(r, 1) ** r.randint(2, 6)
    d = sp.diff(f, x)
    return "derivative", [f"d/dx ({text(f)})"], r.choice([d, sp.factor(d), sp.simplify(d)])


def lines_integral(r):
    k = r.randint(0, 3)
    F = poly(r, 3) if k == 0 else atom(r) * poly(r, 1) if k == 1 else r.randint(1, 5) * sp.log(sp.Abs(x - r.randint(-4, 4))) + poly(r, 2) if k == 2 else atom(r) + atom(r) * r.randint(2, 4)
    f = sp.diff(F.replace(sp.Abs, lambda u: u), x)
    f = r.choice([f, sp.together(f), sp.expand(f)])
    return "integral", [f"int ({text(f)}) dx"], F + sp.Symbol("C")


def lines_definite(r):
    F = r.choice([poly(r, 3), atom(r) * poly(r, 1), atom(r) + poly(r, 2)])
    a = r.randint(-2, 1)
    b = a + r.randint(1, 3)
    v = F.subs(x, b) - F.subs(x, a)
    return "definite_integral", [f"int_({a})^({b}) ({text(sp.diff(F, x))}) dx", f"= [{text(F)}]_({a})^({b})"], v if r.random() < 0.5 else sp.simplify(v)


def lines_limit(r):
    a, b, c = r.randint(1, 6), r.randint(1, 6), r.randint(-3, 3)
    f, to = r.choice([
        (sp.sin(a * x) / (b * x), 0), ((sp.exp(a * x) - 1) / (b * x), 0), ((1 - sp.cos(a * x)) / x ** 2, 0), (sp.log(1 + a * x) / x, 0),
        ((x ** 2 - c * c) / (x - c) if c else sp.tan(a * x) / x, c), ((a * x ** 2 + b) / (b * x ** 2 - x + 1), sp.oo), ((1 + sp.Integer(a) / x) ** (b * x), sp.oo),
        ((sp.sqrt(x + a * a) - a) / x, 0), (sp.sqrt(x ** 2 + a * x) - x, sp.oo),
    ])
    return "limit", [f"lim_(x->{'inf' if to == sp.oo else to}) {'(' + text(f) + ')'}"], sp.limit(f, x, to)


def lines_equation(r):
    k = r.randint(0, 3)
    a, b, c = r.randint(-7, 7), r.randint(-7, 7), r.randint(1, 5)
    if k == 0:
        left = sp.expand(c * (x - a) * (x - b))
        roots = sorted({a, b})
        return "equation", [f"{text(left)} = 0", f"{text(c * (x - a) * (x - b))} = 0"], roots
    if k == 1:
        p, q = r.randint(1, 5), r.randint(-9, 9)
        return "equation", [f"{text(c * x + p * x + q)} = {text(p * x + a)}", f"{text(c * x)} = {a - q}"], [sp.Rational(a - q, c)]
    if k == 2:
        e = sp.expand((x - a) ** 2)
        s = sp.sqrt(c)
        return "equation", [f"{text(e)} = {c}", f"({text(x - a)})^2 = {c}"], [a + s, a - s]
    lines = [f"sqrt(x + {a * a + 9}) = x - {c}"]
    e = sp.expand((x - c) ** 2 - x - (a * a + 9))
    sols = [s for s in sp.solve(e, x) if sp.N(s) >= c]
    return "equation", [*lines, f"x + {a * a + 9} = (x - {c})^2", f"{text(e)} = 0"], sols


def lines_matrix(r):
    n = r.randint(2, 3)
    M = lambda: sp.Matrix(n, n, lambda i, j: r.randint(-5, 5))  # noqa: E731
    A, B = M(), M()
    show = lambda m: "[" + "; ".join(", ".join(text(c) for c in m.row(i)) for i in range(m.rows)) + "]"  # noqa: E731
    k = r.randint(0, 3)
    if k == 0:
        return "matrix", [f"{show(A)} * {show(B)}"], A * B
    if k == 1:
        return "matrix", [f"{show(A)}^T - {r.randint(2, 4)}*{show(B)}".replace("- ", "- ")], None if False else (A.T, B)
    if k == 2:
        return "determinant", [f"det({show(A)})"], A.det()
    if A.det() == 0:
        A = sp.eye(n) * 2 + sp.ones(n, n)
    return "matrix", [f"{show(A)}^-1"], A.inv()


def finish(r, i, made):
    topic, lines, answer = made
    lead = "= " if topic != "equation" else ""
    show = lambda m: "[" + "; ".join(", ".join(text(c) for c in m.row(q)) for q in range(m.rows)) + "]"  # noqa: E731
    if isinstance(answer, tuple):
        k = int(re.search(r"- (\d)\*", lines[0]).group(1))
        answer = answer[0] - k * answer[1]
    wrong = i % 2 == 1
    if topic == "equation":
        if not answer:
            return None
        sols = list(answer)
        if wrong:
            j = r.randrange(len(sols))
            sols[j] = r.choice([-sols[j], sols[j] + 1, sols[j] * 2]) if sols[j] != 0 else sp.Integer(1)
            if {sp.simplify(s) for s in sols} == {sp.simplify(s) for s in answer}:
                return None
        last = " veya ".join(f"x = {text(s)}" for s in sols)
    elif isinstance(answer, sp.MatrixBase):
        if wrong:
            answer = answer.copy()
            p, q = r.randrange(answer.rows), r.randrange(answer.cols)
            answer[p, q] = r.choice([-answer[p, q], answer[p, q] + 1, answer[p, q] - 2]) or answer[p, q] + 3
        last = lead + show(answer)
    else:
        if wrong:
            old = answer
            nums = [n for n in sp.preorder_traversal(answer) if n.is_Integer and n not in (0,)]
            if nums and r.random() < 0.6:
                n = r.choice(nums)
                answer = answer.xreplace({n: n + r.choice([1, -2, 2])})
            else:
                terms = list(answer.args) if answer.is_Add else [answer]
                j = r.randrange(len(terms))
                terms[j] = -terms[j]
                answer = sp.Add(*terms)
            free = sorted((answer - old).free_symbols - {sp.Symbol("C")}, key=str)
            try:
                gap = [abs(complex(sp.N(sp.diff(answer - old, x).subs(dict(zip(free, (v, v + 1)))) if topic == "integral" else (answer - old).subs(dict(zip(free, (v, v + 1))))))) for v in (1.37, 2.71, 0.41)]
            except (TypeError, ValueError):
                return None
            if not max(gap) > 1e-4 or answer.has(sp.nan, sp.zoo):
                return None
        last = lead + text(answer)
    lines = [*lines, last]
    return {"id": f"g{i}", "topic": topic, "lines": lines, "wrong_at": len(lines) - 1 if wrong else None}


def generate(n, seed):
    r = random.Random(seed)
    makers = [lines_simplify, lines_derivative, lines_integral, lines_definite, lines_limit, lines_equation, lines_matrix]
    out = []
    i = 0
    while len(out) < n:
        i += 1
        try:
            c = finish(r, i, r.choice(makers)(r))
        except (ZeroDivisionError, NotImplementedError):
            continue
        if c and not any(s in " ".join(c["lines"]) for s in ("nan", "zoo", "I*", "*I")):
            out.append(c)
    return out


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--n", type=int, default=1200)
    a.add_argument("--seed", type=int, default=1)
    a.add_argument("--show", type=int, default=12)
    q = a.parse_args()
    cases = generate(q.n, q.seed)
    parsed, results = check_all(cases)
    t = {"right_steps": 0, "right_ok": 0, "right_unsure": 0, "FALSE_ALARM": 0, "wrong_steps": 0, "found": 0, "wrong_unsure": 0, "MISSED": 0}
    shown = 0
    for c, (out, _) in zip(cases, results):
        for k in range(0 if out[0]["status"] == "wrong" else 1, len(c["lines"])):
            st = out[k]["status"]
            if k == c["wrong_at"]:
                t["wrong_steps"] += 1
                key = "found" if st == "wrong" else "wrong_unsure" if st in ("unsure", "skipped") else "MISSED"
            else:
                t["right_steps"] += 1
                key = "right_ok" if st in ("right", "given") else "right_unsure" if st in ("unsure", "skipped") else "FALSE_ALARM"
            t[key] += 1
            if key in ("FALSE_ALARM", "MISSED") or (key in ("right_unsure", "wrong_unsure") and shown < q.show):
                shown += 1
                print(key, c["topic"], c["lines"], out[k]["code"], json.dumps(out[k].get("proof"))[:160] if out[k].get("proof") else "", "" if parsed[c["id"]][k]["ok"] else "UNREAD")
    print(json.dumps({"seed": q.seed, "cases": len(cases), **t}))
    sys.exit(1 if t["FALSE_ALARM"] or t["MISSED"] else 0)
