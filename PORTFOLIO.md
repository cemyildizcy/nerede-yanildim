# Nerede yanıldım? in short

A website where a maths student types a solution line by line and is shown the first line that is wrong, with numbers to check it by hand.

## Facts, each with the file that shows it

1. The verdict comes from a symbolic engine written in Python on SymPy, not from a language model: `engine/checker/api.py`.
2. The engine runs in the student's browser through Pyodide, so no line is sent to a server: `public/check-worker.js`, tested in `tests/e2e/pages.spec.ts`.
3. The student's text is read by the project's own parser and reaches the engine as a tree that is validated, never as code: `lib/math/parse.ts`, `engine/checker/tree.py`, `tests/unit/hostile.test.ts`.
4. Besides general calculus and algebra it covers Analysis III and finite groups, with questions told in words and proofs to put in order: `lib/courses.ts`, `lib/proofs.ts`.
5. When a line can be read in two ways, or a convention differs (order of permutations, a multiplier scaled differently), it answers "not sure" instead of "wrong": `engine/checker/api.py`, `engine/checker/space.py`, `engine/checker/groups.py`.
6. The typing examples on the Help page are typed key by key in a test, and the line being typed is measured against the on-screen keyboard at eight window sizes: `tests/e2e/typing.spec.ts`, `tests/e2e/keyboard.spec.ts`.

## Current numbers

From `docs/gate1.json` (`npm run gate`, the shipped engine):

| Right steps | Called wrong | Mistakes | Found | Not sure | Called right |
|---|---|---|---|---|---|
| 6047 | 0 | 906 | 883 | 23 | 0 |

676 of the right steps were answered "not sure". These sets include cases that were used for fixing, so they are not a measure of how often a new solution goes through; first runs on unseen cases are in `docs/blind-runs.json`. No real student's notebook has been tried.

## What it cannot do

- Photos or handwriting, complex numbers, multiple integrals, differential equations, proofs written in your own words.
- Infinite groups and large groups.
- For your own word problem it takes the first line as given.
- It often says "not sure" on unusual or hostile input.

## Publishing on Vercel

| Setting | Value |
|---|---|
| Framework preset | Next.js |
| Install command | `npm ci` |
| Build command | `npm run build` (builds `public/engine`, then Next.js) |
| Node.js version | 24.x (`package.json` asks for 22.18 or newer; 24.x itself was not tried here) |
| Environment variable | `SITE_URL=https://yanildim.cemyildiz.net` |

Then add the domain `yanildim.cemyildiz.net` to the project and set the DNS record Vercel shows. A clean clone installs and builds on Windows; the build was not run on Linux.
