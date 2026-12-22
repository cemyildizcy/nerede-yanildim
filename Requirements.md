# Requirements

## Who it is for

First and second year university students in Türkiye who solved something, got the wrong answer and can't see where.

## The checker

1. Input: a list of steps. Output for each step: right, wrong or "emin değilim" (not sure). It stops at the first wrong step.
2. "Wrong" always comes with proof the student can check by hand: values where the two lines differ, or the solution that was lost or added.
3. Never calls a right step wrong. When in doubt it says "emin değilim". This matters more than finding every mistake.
4. First version covers: algebraic simplification, equations and systems, derivatives, indefinite and definite integrals (constant of integration included), limits, matrix products, determinants, row operations.
5. Watch the usual traps: dividing by something that can be zero, squaring both sides, losing roots, domains of log and square root, missing absolute values, a step that is right on its own but doesn't follow from the line before.
6. It says what kind of mistake it was (sign, distribution, chain rule, lost root and so on) only when it can establish that. It gives a hint before the corrected line.

## Security

Steps come from strangers. SymPy's `sympify` and `parse_expr` use `eval`: never pass user text to them. Write a parser with a fixed list of allowed functions, limits on length, depth and exponent size, and a time limit per step.

## Getting the steps in

1. Typing, with a live preview and buttons for common symbols, comfortable on a phone.
2. Pasting LaTeX.
3. A photo of handwriting. The read text is always shown line by line beside the photo, and the student confirms it before checking. Only open models that run on the visitor's device or in a free server function; no paid service, no key.
4. Known problem: vision models quietly correct the student's mistake while reading (the PINK paper, EMNLP 2026, https://github.com/9115jin/PINK). Measure this on samples that contain deliberate mistakes. If photo reading doesn't pass its gate, ship without it and say so.
5. Nothing the student enters is stored.

## Website

Next.js, ready for Vercel. The engine may run in the browser (Pyodide in a worker) or in a Python function; choose with measurements of load time and speed, and write down why. Several solved examples with real typical mistakes can be opened in one click.

## Others

StepWise (https://github.com/anya2203/StepWise), HandwritenCorrection, two projects called StepCheck. Try or read them first and write down what we do better and what they do better. Don't copy their code.

## Version two (asked for by Cem on 22 December 2026, after seeing version one)

Version one judged well and helped little: an empty form, typed syntax, and two numbers as the answer. The engine and its rule stay (never call a right step wrong). Everything around it changes, in stages; each stage can ship.

1. **Writing maths without syntax.** A visual editor on every line with its own maths keyboard on the screen. Enter makes the next line, and the previous line can be copied into it. Plain typing and LaTeX paste keep working. `lib/math` stays the only judge of input.
2. **An answer worth coming for.** The red pen marks the part that differs, not only the line. A graph draws both lines and shows where they part, with a value the student can drag. Hints open one at a time: where to look, which rule, the corrected line. Then the line can be corrected and the solution goes on. A solution that is right to the end also gets a good ending.
3. **Animated explanations.** For about 12 common kinds of mistake, a silent animation of 10 to 20 seconds that shows why it is wrong, with geometry where possible. Made with Manim beforehand, committed as small video files with a still, in both languages where there is text, and loaded only when asked for.
4. **A reason to come back.** At least 60 questions by course topic that can be opened and solved line by line. After a mistake, three new questions of the same kind, made and verified by the engine. A mistake notebook kept only in the browser, with export and delete.
5. **Usable by AI agents.** An Agent Skill and a small command-line tool in this repository: steps in, a JSON verdict with proof out.
6. **More topics**, only if the zero-false-alarm test holds on new blind cases: inequalities, improper integrals, eigenvalues, basic series convergence.

Look: the notebook and the red pen stay. The first screen shows a real solution being corrected by the pen in the first seconds, the notebook is the whole stage, and help text moves to a page of its own. Phone first.

"Nothing the student enters is stored" now reads: nothing leaves the device. The mistake notebook is kept in the browser, only after the student switches it on, and can be exported and deleted.

Photo input stays out until Cem decides about the measurement in gate 2. Nothing on the page may promise it.
