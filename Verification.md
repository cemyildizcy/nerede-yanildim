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

**Gate 1: passed on the opened sets, after a failure.** Blind sets A and B showed no false alarm on their first run (282 right steps, 80 mistakes, all found). The independent reviewer then wrote 375 right solutions and 40 were called wrong. The causes are fixed and those cases joined the test. Now, on the shipped engine: 2270 right steps, 0 called wrong, 65 not sure; 533 mistakes, 527 found, 6 not sure, 0 called right (`docs/gate1.json`, `npm run gate`). No new blind set has been run since that repair, so the zero is not yet confirmed on unseen cases.

**Gate 2: not measured.** Auto mode blocked installing `texlet` and building the handwriting images. The site has no photo input. Waiting for Cem.

**Gate 3: version two built.** The last full browser run passed 31 of 33; the two failures were one keyboard test that typed faster than a person, and it passed after the fix. The film button, the number line for inequalities and the film test were added later and have NOT been run in a browser yet.

**Gate 4: open.**
- Writing with the on-screen keyboard only: tested.
- Bank (64 questions) and generated questions: every solution accepted by the engine in unit tests.
- Films: 13 made, frames of the Turkish versions looked at, and of five English ones.
- Skill: a small model with only a clean folder used it correctly on three problems.
- Student on a phone (usefulness): not done.
- New topics: inequalities, finite and infinite series, eigenvalues and improper integrals work on about 33 hand-made examples. They have no blind test, so they must not be published as covered before `tests/data/blind-c.json` exists and passes.
