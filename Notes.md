# Notes

Started 22 December 2026. Dated decisions and dead ends go here.

## 22 December 2026

**One parser, in TypeScript.** The page needs a preview before the engine has loaded, and two parsers could disagree. So the only parser is `lib/math`, and the engine gets trees as JSON and validates them again.

**The engine runs in the browser, not on a server.** Measured with `tools/measure-load.mjs` on the production build, from opening an example to the first answer:

| Connection | First visit (12.8 MB) | Second visit |
|---|---|---|
| 200 Mbit/s | 4.1 s | 4.5 s |
| 25 Mbit/s | 9.6 s | 4.0 s |
| 8 Mbit/s | 20.3 s | 3.0 s |

After that a solution takes about 0.06 s (median) and up to a few seconds. The download starts when the first line is touched, so most of the wait falls into the typing. A Python function would answer the first visit faster, but it would have to receive what students write, face hostile input on our account and need its own time limits. Privacy and safety decided it. Not measured: a real mid-range phone; expect it to be several times slower than this laptop.

**Numbers accuse, symbols help.** Our own evaluator (`evaluate.py`) works on real numbers exactly as the line is written. SymPy finds candidates and exact values. A step is never called wrong because SymPy failed to simplify something.

**Time limits without signals.** `clock.py` uses the profile hook, which also works inside the browser. The page stops the worker after 60 s as a second guard.

**What running on the shipped engine showed.** Local Python passed everything; the browser engine did not. A root search that ran out of time was trusted (now it means "not sure"), nonlinear systems failed because a SymPy module was missing, and limits were tighter. Since then every count is taken on the shipped engine.

**What hard truths showed.** `int_0^inf sin(x^2) dx = sqrt(pi/8)` and `int_2^inf 1/(x ln(x)^2) dx = 1/ln 2` were called wrong. Numeric integration can't be trusted for endless oscillation or very slow tails, so those now need an exact value from SymPy or end as "not sure". They are in `tests/data/hard-truths.txt`.

**SymPy's text parser isn't shipped.** `sympy.parsing` is replaced by a stub that raises an error.

**Photo input is left out.** See gate 2 in `Verification.md`.

**Two courses, two more checkers.** The first checker compares a line with the line before it. For Analysis III and groups the problem fixes everything, so `space.py` and `groups.py` compare a line with the truth. That made both simpler and found more: a wrong tangent plane is wrong even if the line before was right. Vectors are plain lists of ordinary trees, so evaluation, calculus and comparison are shared.

**Groups are counted, not reasoned about.** Up to 800 elements everything is tried. "For all x, y" means all of them. That also gives the best proofs: the pair that breaks the homomorphism, the element that has no partner.

**The false alarms came from notation, not from mathematics.** `\vec{r}'(t)`, `x - 3 = 0, 5, 10, 15`, a sigma nobody introduced, a student's own `g` beside the constraint. The third and fourth blind authors were asked to vary the notation for that reason.

**A letter nobody introduced is never judged.** It was already a rule of the first checker and had to be learned again for groups.

**Word problems.** The engine knows the right model of its own questions, so a wrong set-up can be named before any calculation. For a student's own story it can't, and the page says so.

**Offline.** `app/sw.js/route.ts` writes the service worker once per build, so each release has other bytes. It follows the names of scripts inside scripts, because the editor is loaded late and is in no page's HTML. On plain http in a home network browsers allow no service worker; installing needs https.

**TeXlet without TeXlet.** The model card says `pip install texlet`, but on 22 December 2026 there is no such package on PyPI and the linked repository answers 404. A free name on PyPI can be taken by anyone, so nothing was installed under it. Only the published data files were used (checksums verified), with `onnxruntime` and our own reader in `tools/hand/read.py`. Model (AGPL-3.0-only) and inks (CC BY-NC-SA 4.0) stay in `.cache` and ship nowhere.
