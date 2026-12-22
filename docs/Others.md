# Similar projects

Looked at on 22 December 2026: README and the code that judges a step. None of their code was copied. All are young, with no published test on real students, like ours.

| Project | Judges with | Topics | Photo | Needs |
|---|---|---|---|---|
| [Rithwik-P-26/stepcheck](https://github.com/Rithwik-P-26/stepcheck) | SymPy; says "unknown" when it can't decide | algebra in one unknown, inequalities | yes, Gemma 4 12B on your own computer | install, about 8 GB of disk |
| [anya2203/StepWise](https://github.com/anya2203/StepWise) | SymPy | linear equations, factored quadratics | yes, Gemini | a server and an API key for photos |
| [AdithyaKashyapMs/stepcheck-tutor](https://github.com/AdithyaKashyapMs/stepcheck-tutor) | SymPy | Class 10 maths | not described | a server |
| [maianhtuant/HandwritenCorrection](https://github.com/maianhtuant/HandwritenCorrection) | SymPy | algebra | yes, small models trained from scratch | install |
| [hugochulp/stepcheck](https://github.com/hugochulp/stepcheck) | SymPy, for solutions written by language models | in progress | no | install |
| [adib-11/stepcheck](https://github.com/adib-11/stepcheck) | a language model | whatever the model accepts | yes | an API key |

## What they do better

- Reading a photo. Rithwik-P-26/stepcheck even checks whether a disagreement could be a misreading before it blames the student. We have no photo input.
- StepWise asks a follow-up question to separate a slip from a misunderstanding. We only name the slip.
- Rithwik-P-26/stepcheck covers inequalities. We don't yet.

## What we do better

- University topics: derivatives (implicit and logarithmic too), indefinite and definite integrals with substitution and parts, limits, matrices, determinants, row operations, systems.
- Every "wrong" carries a value or a lost solution that can be checked by hand.
- Nothing to install, no key, and what is typed stays on the device.
- Text never reaches `parse_expr` or `sympify`. Four of the projects above pass text to one of them; those functions use `eval`. `parse_expr` isn't even in the archive that we ship.
- Turkish first.
- Published counts of right steps called wrong, including steps written by someone who had not seen the checker.
