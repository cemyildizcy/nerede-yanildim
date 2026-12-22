"""python tools/hand/measure.py : how many handwritten lines are read exactly. Settings are chosen on `valid`, counted on `test`."""

from __future__ import annotations

import json
import re
import sys

from read import DATA, HAND, Reader, draw, ink

TOKEN = re.compile(r"\\(?:begin|end)\s*\{\s*[a-z]+\s*\}|\\[a-zA-Z]+|\\.|\S")
DROP = {"\\left", "\\right", "\\,", "\\;", "\\!", "\\:", "\\ ", "\\displaystyle", "\\limits", "\\mathrm", "\\operatorname", "\\text", "\\mathbf", "\\mathit", "\\pmb", "\\boldsymbol", "\\big", "\\Big", "\\quad", "~"}
NAMES = {"\\le": "\\leq", "\\ge": "\\geq", "\\to": "\\rightarrow", "\\Vert": "||", "\\|": "||", "\\vert": "|", "\\mid": "|", "\\prime": "'", "\\overline": "\\bar", "\\varphi": "\\phi", "\\varepsilon": "\\epsilon",
         "\\ldots": "...", "\\dots": "...", "\\cdots": "...", "\\lbrace": "\\{", "\\rbrace": "\\}", "\\ne": "\\neq", "\\longrightarrow": "\\rightarrow", "\\ast": "*"}
WORDS = "sin cos tan cot sec csc ln log exp arg lim max min det Pr".split()
ARGS = {"\\frac": 2, "\\sqrt": 1, "\\bar": 1, "\\hat": 1, "\\vec": 1, "\\tilde": 1, "\\dot": 1, "\\ddot": 1, "^": 1, "_": 1}


def plain(s):
    """What is on the paper, without how it was typed: braces that only group, bold, bracket sizes and frames don't count."""
    s = re.sub(r"\\begin\s*\{\s*array\s*\}\s*\{[^{}]*\}|\\(?:begin|end)\s*\{\s*array\s*\}|\\operatorname\s*\*", " ", s)
    toks = []
    for t in TOKEN.findall(s):
        if t in DROP:
            continue
        t = NAMES.get(t, t)
        toks.extend(list(t[1:]) if t[1:] in WORDS and t[0] == "\\" else [t])
    pos = 0

    def one():
        """the next symbol or group with its arguments"""
        nonlocal pos
        t = toks[pos]
        pos += 1
        if t == "{":
            return group()
        if t in ARGS:
            parts = [one() if pos < len(toks) and toks[pos] != "}" else "" for _ in range(ARGS[t])]
            if t == "^" and parts[0] and set(parts[0]) == {"'"}:
                return parts[0]
            return t + "".join("<" + q + ">" for q in parts)
        return t + (" " if len(t) > 2 and t[0] == "\\" else "")

    def group():
        nonlocal pos
        out = ""
        while pos < len(toks) and toks[pos] != "}":
            out += one()
        pos += 1
        return out
    out = ""
    while pos < len(toks):
        if toks[pos] == "}":
            pos += 1
            continue
        out += one()
    return out


def run(reader, part, **k):
    out = []
    for f in sorted((DATA / part).glob("*.inkml")):
        strokes, notes = ink(f)
        out.append((f.stem, notes["normalizedLabel"], reader(draw(strokes, **k))))
    return out


def exact(rows, fold=False):
    f = (lambda s: plain(s).lower()) if fold else plain
    return sum(f(a) == f(b) for _, a, b in rows)


if __name__ == "__main__":
    r = Reader()
    tried = {}
    for width in (3, 5, 8):
        for fill in (0, 255):
            r.pre["pad_fill"] = fill
            tried[width, fill] = exact(run(r, "valid", width=width))
            print("valid", "width", width, "fill", fill, tried[width, fill], "of 100", flush=True)
    (width, fill), _ = max(tried.items(), key=lambda q: q[1])
    r.pre["pad_fill"] = fill
    rows = run(r, "test", width=width)
    (HAND / "test.json").write_text(json.dumps([{"label": a, "read": b, "exact": plain(a) == plain(b)} for _, a, b in rows], ensure_ascii=False, indent=1), encoding="utf-8")
    short = [q for q in rows if len(plain(q[1])) <= 14]
    print(json.dumps({"width": width, "fill": fill, "test_lines": len(rows), "exact": exact(rows), "exact_ignoring_capitals": exact(rows, True), "short_lines": len(short), "short_exact": exact(short)}))
    if "--show" in sys.argv:
        for _, a, b in rows:
            print("ok  " if plain(a) == plain(b) else "--  ", plain(a)[:70], " | ", plain(b)[:70])
