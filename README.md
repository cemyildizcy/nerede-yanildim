# Nerede yanıldım?

You type your worked maths solution line by line. It shows the first line that is wrong and proves it with numbers you can check by hand. A symbolic engine decides, never a language model.

```
x^3 = 4x
x^2 = 4          <- first mistake: x = 0 solves the problem but not this line
x = ±2
```

It covers simplification, equations and systems, derivatives (implicit and logarithmic too), indefinite and definite integrals, limits, matrix products, determinants and row operations. Turkish first, with a full English version at `/en`.

## How a step is judged

1. `lib/math` turns each line into a tree. It has its own parser with a closed list of functions and hard limits on length, depth, exponents and size. The live preview is printed from the same tree, so what you see is what is checked.
2. `engine/checker` receives only that tree. It evaluates both lines, as written, with 40 digits at simple and awkward points, or compares the solutions of two equations. SymPy finds roots, limits and exact values.
3. "Wrong" needs a point where the lines differ, or a solution that was lost or added. If another usual reading of the line makes it right (`1/2x`, degrees, `log` for `ln`), the answer is "not sure", with the reason.
4. The kind of mistake is named only when a known slip reproduces the student's line exactly.

The rules for right and wrong are in [docs/StepRules.md](docs/StepRules.md), the measured results in [Verification.md](Verification.md), decisions and dead ends in [Notes.md](Notes.md), similar projects in [docs/Others.md](docs/Others.md).

## Run it

Needs Node 22.18 or newer. The first build downloads SymPy and mpmath from jsDelivr and checks their hashes.

```
npm install
npm run dev      # http://localhost:3220
npm run build
npm test         # parser, texts and hostile input, on the engine that ships
npm run e2e      # browser tests, after: npx playwright install chromium
npm run gate     # all case files on the engine that ships
```

Python 3.12 with SymPy 1.14 is only needed for the development tools in `tools/*.py`.

## Limits

No photo input, inequalities, complex numbers, series, multiple integrals or proofs in words. The test steps were written by the builder and by assistants, not taken from real students' notebooks.

MIT licence for our code. It ships with Pyodide (MPL 2.0), SymPy and mpmath (BSD), KaTeX (MIT), STIX Two Text and Patrick Hand (SIL OFL).
