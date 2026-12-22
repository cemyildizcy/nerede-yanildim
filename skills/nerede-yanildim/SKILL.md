---
name: nerede-yanildim
description: Checks a worked maths solution line by line with a symbolic engine and proves the first wrong line. Use it before you present or accept a multi-step derivation, when grading or correcting a student's solution, or when asked "where did I go wrong", "nerede yanıldım", "check my steps". Covers algebra, equations and systems, inequalities, derivatives, integrals, limits, series convergence, matrices, determinants, eigenvalues and row operations.
license: MIT
compatibility: Needs Node.js 20 or newer. The first run downloads about 20 MB from cdn.jsdelivr.net (checksums are fixed) and caches it; later runs work offline.
---

# Nerede yanıldım? Check worked maths

You are fluent at maths and still make slips, and you tend to read a student's mistake as what they meant. This tool does neither. It compares each line with the one before and reports the first line that is wrong, with a value or a lost solution that proves it.

## Run it

`scripts/check.mjs` is next to this file. Give one argument per line of the solution. The first line is the problem.

```
node scripts/check.mjs "int x e^x dx" "= x e^x - int e^x dx" "= x e^x + e^x + C"
```

Safer when the maths contains quotes, `$` or backslashes, because the shell changes nothing:

```
node scripts/check.mjs --file solution.txt
node scripts/check.mjs --batch solutions.jsonl
```

`solution.txt` has one step per line. Each row of `solutions.jsonl` is `{"id": "1", "steps": ["x^2 = 3x", "x = 3"]}`. Use the batch form for several solutions: the engine starts only once. `--lang tr` gives Turkish sentences.

## Read the answer

- `verdict`: `right`, `wrong`, `unsure` or `invalid`. Exit codes 0, 1, 2, 3.
- `first_wrong_line` (counted from 1), `proof` (sentences that can be checked by hand), `mistake` (name and hint, or null when it can't be established), `correction` (LaTeX, may be null).
- `lines[].read_as` shows how each line was understood. Look at it before you trust any verdict; if it is not what was meant, add brackets and run again.
- Lines after the first mistake are `skipped`. Fix the line and run again to check the rest.

`unsure` is not `right`. Say that the step could not be confirmed, or split it into smaller steps and run again.

## Write the steps as they are

- Copy a student's lines exactly, mistakes included. Never tidy them first.
- Every line that continues an expression starts with `=`. Equations are written whole.
- Plain text or LaTeX: `x^2`, `sqrt(x)`, `|x|`, `(x+1)/(x-1)`, `sin(2x)`, `ln x`, `e^(2x)`, `d/dx (x^2)`, `f'(x) = 2x`, `int_0^1 x dx`, `[x^2/2]_0^1`, `lim_(x->0) sin(x)/x`, `[1, 2; 3, 4]`, `det([1, 2; 3, 4])`.
- Several roots: `x = 2 or x = -2`. A system on one line: `x + y = 3; x - y = 1`.
- Row operation: `R2 -> R2 - 3R1 : [1, 2; 0, -2]`.
- A definition or substitution gets its own line: `u = x^2`, then `du = 2x dx`.
- An assumption goes first: `x > 0`.
- `log` is base 10 and angles are radians. Write `ln` for the natural logarithm.

It is strict about domains: `sqrt(x^2) = x` is wrong unless `x > 0` is assumed.

## When you explain a mistake to a student

Give the proof first, then the hint. Show the correction only if they ask for it.
