# Nerede yanıldım?

You type your worked maths solution line by line. It shows the first line that is wrong and proves it with numbers you can check by hand. A symbolic engine decides, never a language model.

```
x^3 = 4x
x^2 = 4          <- first mistake: x = 0 solves the problem but not this line
x = ±2
```

```
r(t) = (cos t, sin t, t)          Z_12
r'(t) = (-sin t, cos t, 1)        ord(5) = 12
|r'(t)| = 1   <- it is √2         ord(8) = 4   <- it is 3
```

Two university courses are at the centre, each with its own checker, questions told in words, guided proofs and short films:

- **Analysis III:** curves, T, N, B, curvature, torsion, arc length, tangent lines and planes, partial derivatives, gradients, limits in two variables, Lagrange multipliers, critical points.
- **Modern Algebra:** orders, cyclic groups, Euler's function, cosets, Lagrange, permutations, homomorphisms, kernels, normal subgroups, quotients, for finite groups.

Below them: equations and systems, inequalities, derivatives, integrals, limits, series, matrices, eigenvalues and row operations. Turkish first, with a full English version at `/en`. It can be put on the home screen of a phone and works without a connection after the first visit.

## How a step is judged

1. `lib/math` turns each line into a tree. It has its own parser with a closed list of functions and hard limits on length, depth, exponents and size. The live preview is printed from the same tree, so what you see is what is checked.
2. `engine/checker` receives only that tree. It evaluates both lines, as written, with 40 digits at simple and awkward points, or compares the solutions of two equations. SymPy finds roots, limits and exact values.
3. "Wrong" needs a point where the lines differ, or a solution that was lost or added. If another usual reading of the line makes it right (`1/2x`, degrees, `log` for `ln`), the answer is "not sure", with the reason.
4. In the two courses a line is compared with the truth itself: with the curve, function or constraint of the problem, or with every element of the group.
5. In a question told in words the right set-up is known, so a wrong equation is named before any calculation. For your own word problem the site can't do that, and says so.
6. The kind of mistake is named only when a known slip reproduces the student's line exactly.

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
npm run offline  # cuts the connection and plays a new release (site running on port 3220)
```

Python 3.12 with SymPy 1.14 is only needed for the development tools in `tools/*.py`.

## Limits

No photo input, complex numbers, multiple integrals, differential equations or free proofs in words; groups have to be finite and small. The test steps were written by the builder and by assistants, not taken from real students' notebooks.

MIT licence for our code. It ships with Pyodide (MPL 2.0), SymPy and mpmath (BSD), KaTeX (MIT), STIX Two Text and Patrick Hand (SIL OFL).
