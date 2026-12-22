# Nerede yanıldım?

You give it your worked maths solution. It shows the first line that is wrong and proves it. A symbolic engine decides, never a language model.

Read `docs/StepRules.md` (what counts as right and wrong) and `Verification.md` (what has been measured) before changing the checker.

## The one rule

**Never call a right step wrong.** "Wrong" needs a proof the student can check by hand: a value where two lines differ, a solution that was lost, a pair of elements that breaks the claim. When the context isn't fully understood (an undefined letter, an unread line, two usual readings) the answer is "not sure".

## Map

| Where | What |
|---|---|
| `lib/math` | The only parser. Text and LaTeX become a tree; the preview is printed from the same tree |
| `engine/checker` | Python, runs in the browser (Pyodide). `checker.py` compares neighbouring lines, `space.py` judges Analysis III, `groups.py` and `finite.py` finite groups |
| `lib/kinds.ts`, `lib/messages.ts` | Names of mistakes and the sentences of a proof, Turkish and English |
| `lib/courses.ts`, `lib/proofs.ts`, `lib/bank.ts` | Questions with known wrong set-ups, guided proofs as dependency graphs, basic exercises |
| `components/desk` | Notebook page, visual editor, on-screen keyboard, red pen |
| `lib/pwa/worker.js`, `app/sw.js` | Offline use |
| `tools/films` | Sources of the short films (Manim) |
| `skills/nerede-yanildim` | The same engine for AI agents; `npm run skill` rebuilds it |

## Rules

- User text never reaches Python as text and never `eval`, `sympify` or `parse_expr`. The engine gets a tree and validates it again.
- Every new form of input gets a test in `tests/`. A false alarm that was found becomes a case in `tests/data`.
- A new topic goes on the page only after a set of new cases by someone who has read only `docs/StepRules.md`, with no right step called wrong. First runs are recorded in `docs/blind-runs.json`. Files listed in `tests/data/BLIND.sha256` are not edited.
- Questions, proofs and texts are written for this project. Nothing is copied from textbooks, lecture notes or exams.
- Every text exists in Turkish and English. Turkish suffixes after a formula take an apostrophe: `$x$’e göre`.
- Nothing leaves the visitor's device. No tracking, no outside requests, no storage before the visitor switches it on.
- The page works at 320 px, at 200 % zoom, by keyboard and with reduced motion, without Axe violations.
- Numbers in the README, on the page and in `Verification.md` come from a command that can be repeated.

## Commands

`npm run dev`, `npm run build`, `npm test`, `npm run e2e`, `npm run gate` (all case files on the shipped engine), `npm run offline`, `npm run skill`. `python tools/walk.py < file` prints the verdict for every line of quick examples (steps separated by `;;`).
