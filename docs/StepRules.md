# Step rules

This is the contract between the student, the checker and the test sets: how a solution is typed, and what "right" and "wrong" mean. It says nothing about how the checker works inside.

## How a solution is typed

One step per line. The first line is the problem and is taken as given. Plain text and LaTeX can be mixed.

| Meaning | Plain | LaTeX |
|---|---|---|
| Product, power, fraction | `2x(x+1)`, `x^2`, `(x+1)/(x-1)` | `\frac{x+1}{x-1}`, `x^{2}`, `\cdot` |
| Roots, absolute value | `sqrt(x+1)`, `√x`, `cbrt(x)`, `\|x-1\|` | `\sqrt{x}`, `\sqrt[3]{x}` |
| Functions | `sin x`, `cos(2x)`, `tan`, `cot`, `sec`, `csc`, `arcsin`, `arccos`, `arctan`, `sinh`, `cosh`, `tanh`, `ln x`, `log_2(x)`, `e^x` | `\sin`, `\ln` ... |
| Constants | `pi`, `e`, `inf` | `\pi`, `\infty` |
| Derivative | `d/dx (x^2)`, `f'(x)`, `y'`, `dy/dx` | `\frac{d}{dx}` |
| Integral | `int x^2 dx`, `int_0^1 x^2 dx`, `int_(0)^(pi/2) sin x dx` | `\int_{0}^{1}` |
| Bounds put in | `[x^3/3]_0^1` | `\left[ \frac{x^3}{3} \right]_0^1` |
| Limit | `lim_(x->0) sin(x)/x`, `lim_(x->0^+) ln x`, `lim_(x->inf) 1/x` | `\lim_{x \to 0}` |
| Matrix | `[1, 2; 3, 4]`, augmented `[1, 2 \| 5; 3, 4 \| 6]` | `\begin{pmatrix}1&2\\3&4\end{pmatrix}` |
| Determinant, transpose, inverse | `det([1, 2; 3, 4])`, `[1, 2; 3, 4]^T`, `[1, 2; 3, 4]^-1` | `\begin{vmatrix}` |
| Row operation | `R2 -> R2 - 3R1 : [1, 2; 0, -2]` or `~ [1, 2; 0, -2]`, swap `R1 <-> R2 : [...]` | |
| Several equations at once | `x + y = 3; x - y = 1` | `\begin{cases}` |
| Alternatives | `x = 2 veya x = 3`, `x = 2 or x = 3`, `x = ±2` | `\pm` |
| No solution | `çözüm yok`, `no solution` | `\emptyset` |
| Assumption, before the problem line | `x > 0` | `x > 0` |

A chain of equal expressions is written with a leading `=`:

```
int 2x cos(x^2) dx
= sin(x^2) + C
```

A chain of equations is written as whole equations:

```
x^2 - 5x + 6 = 0
(x - 2)(x - 3) = 0
x = 2 veya x = 3
```

A new name on the left is a definition (`f(x) = x^2 sin x`, `u = x^2`, `A = [1, 2; 3, 4]`), and later lines may use it (`f'(x) = ...`, `du = 2x dx`, `det(A) = -2`).

`log` without a base is base 10. Numbers are real; complex numbers are outside this version.

## What "right" and "wrong" mean

A step is judged against the lines before it, not on its own.

**Expressions** (simplifying, derivatives, integrals, limits, matrices, determinants)

1. Right: the new line has the same value as the previous one wherever the previous one is defined.
2. Wrong: there is a value where the previous line is defined and the new one is different or undefined. So `sqrt(x^2) = x` is wrong (x = -1), and so is `ln(x^2) = 2 ln x`. With the assumption `x > 0` written first, both are right.
3. Cancelling a factor is right although the new line is defined at more points: `(x^2-1)/(x-1) = x + 1`. Losing single points is right too.
4. A limit line is judged by the value of the limit.

**Indefinite integrals**

5. Right: the derivative of the new line equals the integrand wherever the integrand is defined. Constants of integration may be renamed and absorbed.
6. If the last line has no constant of integration, that line is wrong. If the constant is missing on a line and appears later, the earlier line is still accepted.
7. `int 1/x dx = ln(x) + C` is wrong (missing absolute value: x = -1), unless `x > 0` is assumed.

**Equations and systems**

8. Wrong: a true solution of the problem no longer satisfies the new line (a lost solution).
9. Wrong: the last line gives a value as the answer and that value does not solve the problem (an added solution). This includes the unremoved false root after squaring or after multiplying by something that is zero.
10. Right, with a warning: steps that only go one way, such as squaring both sides or multiplying by an expression. They can add solutions, and the student has to check at the end. The step itself is not the mistake; keeping the false root on the last line is.
11. Any other step that brings in a solution the previous line did not have is wrong.
12. In a system, a line may show only some of the equations. It is right if it follows from the lines before it.
13. Letters such as a, b, c, k, m, n next to an unknown are parameters. Dividing by a parameter is accepted with a note; dividing by an unknown that can be zero loses a solution and is wrong.

**Row operations**

14. With the operation written, the matrix has to be exactly the result of that operation.
15. Without it, the matrix has to be reachable from the previous one by row operations.

**Not sure**

16. Whatever the checker can't establish is "emin değilim" (not sure). That is never counted as a right answer in the tests when the step was wrong.
