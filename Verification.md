# Verification

Write the result of each gate here, with numbers and dates. A failed gate is a valid result: stop there, write down why, and report it.

## Gate 1: can the checker be trusted?
- [ ] A test set of at least 400 steps over all topics, half right and half with one realistic mistake, including the traps in `Requirements.md`. At least 100 of them are written by a subagent that hasn't seen the checker, and are not used while building it.
- [ ] No right step is called wrong. Zero, on all of them.
- [ ] At least 90% of the wrong steps are found. The rest are "emin değilim", never "right". A wrong step called right is counted and listed separately; the target is zero.
- [ ] Hostile input (code, huge powers, deep nesting, endless loops) is refused within the time limit.

## Gate 2: can it read handwriting?
- [ ] At least 60 handwritten lines from an openly licensed source, some with mistakes in them. Report how many are read exactly, and how often a mistake was silently corrected.
- [ ] Photo input ships only if at least 80% of the lines are read exactly and silent corrections are under 2%. Otherwise it is left out or clearly marked as an experiment.

## Gate 3: does it work?
- [ ] Unit tests, end-to-end tests on desktop and phone.
- [ ] A first-time visitor can go from an empty page to a found mistake in under a minute with typed input.
- [ ] Independent review by a fresh subagent that has not seen the work, including an attempt to break the parser; findings fixed.

## Gate 4: is it useful?
- [ ] A fresh subagent plays a second-year student on a 390 px phone screen, with no instructions. It finds the mistake in a five-line integral solution in under two minutes and can say why it was wrong. Everywhere it got stuck is written down here and fixed.
- [ ] A line can be written with the on-screen keyboard only, without knowing any syntax.
- [ ] Every generated question is solved by the engine before it is shown, and its own model solution passes line by line.
- [ ] The frames of every animation have been looked at, and each one shows the reason, not only the rule.
- [ ] The skill and the command-line tool work from a clean folder outside this repository.
- [ ] New topics: zero right steps called wrong on new cases by a subagent that hasn't seen the checker.

## State on 22 December 2026

**Gate 1: passed, for the topics below.** On the shipped engine (`npm run gate`, `docs/gate1.json`): 4498 right steps, 0 called wrong, 76 not sure; 791 mistakes, 785 found, 6 not sure, 0 called right. That number contains sets that were used for fixing. What counts is the first run on new cases by an author who saw only the rules (`docs/blind-runs.json`):

| Topic | First runs, right steps called wrong | Deciding set |
|---|---|---|
| Inequalities, series, improper integrals | 0 | set C |
| Eigenvalues | 1 of set C, then 0, 0, 0 | an3, an3b, an3c |
| Analysis III | 9 of 403, 1 of 375, **0 of 219** | an3c: 19 of 21 mistakes found, 0 called right |
| Modern Algebra | 2 of 298, 1 of 283, 1 of 196, **0 of 242** | algd: 18 of 18 mistakes found |

The older topics (algebra, limits, derivatives, integrals, matrices, equations) had 0 false alarms on blind sets A and B, then 40 of 375 in the independent review; the causes are fixed and set C contained 12 mixed homework cases without a false alarm. All blind authors were AI subagents. No real student's notebook has been tried.

**Gate 2: not measured.** Installing `texlet` and building the handwriting images was blocked by the session's own safety check. It needs Cem's yes in this session. The site has no photo input.

**Gate 3: done except for the last independent review.** 25 unit tests; browser tests on desktop and phone, among them a question told in words, the group keyboard and a proof; no Axe violations; no overflow at 320, 390, 720 and 1440 px. The review by a fresh agent of version two as a whole is still open.

**Home screen and offline: done** (`npm run offline`, 12 of 12). The connection was really cut: cold start, a question of each course, proofs and an opened film work, and a new release arrives and replaces the old one. Not tried on a real phone.

**Gate 4: see the phone test below.**
- Writing with the on-screen keyboard only: tested in the browser.
- 65 course questions, 17 of them told in words, 23 wrong set-ups, 64 older questions: all accepted or recognised by the engine in unit tests.
- Six guided proofs: every order their graphs allow is tested.
- Films: 21 in two languages. Contact sheets of all Turkish ones looked at, not of all English ones.
- Skill: a small model used the first version correctly on three problems. The new courses are in its engine but not tried by an agent.
