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
