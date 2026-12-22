# Backlog

Not in the first version: accounts, teacher view, solving the problem for the student, geometry, proofs in words, a phone app.

These stay out of version two as well. Moved into version two on 22 December 2026: visual editor, graphs, animations, question bank, mistake notebook, agent skill, inequalities, improper integrals, eigenvalues, series convergence.

Waiting for Cem: measuring handwriting models (gate 2).

## Next steps for version two, in order

1. `docs/StepRules.md`: add the rules for inequalities, series, improper integrals and eigenvalues. Then have a subagent that sees only that file write `tests/data/blind-c.json` (about 100 cases) and run `npm run gate`.
2. Series: `converges` for a divergent series should be proved with growing partial sums; alternating series end as "not sure". Keys for sum, at most and at least are missing on the maths keyboard.
3. `SKILL.md`: show an example of the output and list the line states (notes of the first agent that used it). Run `npm run skill` afterwards.
4. Run `npm test` and `npm run e2e` again, look at the number line and the film button on a phone.
5. Gate 4: the student test at 390 px. Then `PORTFOLIO.md` with `docs/` screenshot, README for version two, and the last review.
