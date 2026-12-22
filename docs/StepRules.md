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
| Series, finite sum | `sum_(n=1)^inf 1/n^2`, `sum_(n=1)^10 n`; the claims `yakınsak` / `converges`, `ıraksak` / `diverges` | `\sum_{n=1}^{\infty}` |
| Inequality, interval | `x^2 < 4`, `-2 < x < 2`, `x < 1 veya x > 3`, `x ∈ (-2, 1]`, `x ∈ (-∞, 2) ∪ [3, ∞)` | `\le`, `\cup` |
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

**Inequalities in one unknown**

16. Right: the new line has exactly the same solutions as the problem.
17. Wrong: some number solves the problem but not the new line, or the new line but not the problem. End points count: `x < 2` and `x <= 2` differ.
18. A line that also accepts numbers where the problem is undefined (`sqrt(x) < 3`, then `x < 9`) is right with a warning, but wrong on the last line.

**Series, improper integrals, eigenvalues**

19. A series has the value of its sum. `yakınsak` is right when it converges, `ıraksak`, `inf` or `yok` when it doesn't.
20. Improper integrals are compared by value; a divergent one has the value `inf` or `yok`.
21. With a matrix A defined, `det(A - λI) = 0` is an equation for λ, and `I` is the identity matrix.

**Not sure**

22. Whatever the checker can't establish is "emin değilim" (not sure). That is never counted as a right answer in the tests when the step was wrong.

# Analysis III

Here a line is not only compared with the line before it. The problem fixes a curve, a function, a point or a constraint, and every line is compared with what is true about it.

## How the problem is written

The first line, or the first few lines, give the problem. Any of these, separated by commas on one line or on lines of their own:

| What | Written as |
|---|---|
| A curve | `r(t) = (cos t, sin t, t)`, `r(t) = cos t i + sin t j + t k`, `x = cos t, y = sin t, z = t` |
| A range, a parameter value | `0 <= t <= 2π`, `t > 0`, `t = 1` |
| A function | `f(x,y) = x^2 y`, `z = x^2 + y^2`, `f(x,y,z) = ...` |
| A point | `P(1,2,3)`, `P(1,2)`, `(x,y) = (1,2)` |
| A constraint or a surface | `x^2 + y^2 = 8`, `g(x,y) = x^2 + y^2 = 8`, `z = 1` |
| Vectors | `u = (1,2,3), v = (4,5,6)` |
| A limit | `lim_((x,y)->(0,0)) xy/(x^2+y^2)`, `lim_(t->0) (sin t/t, e^t, t^2)` |
| What is asked, optional, at the end | `teğet doğru?`, `normal doğru?`, `teğet düzlem?`, `normal düzlem?`, `oskülatör düzlem?`, `yay uzunluğu?`, `kritik noktalar?`, `en büyük ve en küçük değer?` (or `tangent line?`, `tangent plane?`, `normal plane?`, `osculating plane?`, `arc length?`, `critical points?`, `max and min?`) |

## How steps are written

`r'(t)`, `r''(t)`, `r'(1)`, `|r'(t)|`, `T(t)`, `N(t)`, `B(t)`, `κ(t)`, `τ(t)`, `T'(t)`, `a · b` (dot product), `a × b` (cross product), `f_x`, `f_xy`, `f_x(1,2)`, `∂f/∂x`, `∂²f/∂x∂y`, `\frac{\partial f}{\partial x}`, `∇f`, `∇f(1,2)`, `D_u f(1,2)` with a vector `u` defined before, `λ`. A chain `T(t) = r'(t)/|r'(t)| = ...` on one line is fine. A new name may be introduced with `=`, for example `g(t) = r(t) · r'(t)`.
Inside round brackets a comma separates components: `(1,2,3)`. Decimals there need semicolons: `(0,5; 1; 2)`.

## Right and wrong

A1. `T`, `N`, `B`, `κ`, `τ` mean the usual objects of the curve `r` (T = r'/|r'|, N = T'/|T'|, B = T × N; κ is never negative). A statement about them, about derivatives, partial derivatives, gradients, lengths or products is right when it is true for every value of the letters in the given range, and wrong when some value contradicts it.
A2. `|r'(t)| = t√(4+9t²)` without `t >= 0` in the problem holds only for some t: not sure.
A3. A line for the tangent (or normal) line is right when it is that line, in any form: `(x,y,z) = (1,1,1) + s(1,2,3)`, `x = 1 + s, y = 1 + 2s, z = 1 + 3s`, `x - 1 = (y-1)/2 = (z-1)/3`, another starting point on it, or a multiple of the direction. A line for a plane is right when the equation describes that plane; multiples are fine.
Such a line may start with its name: `teğet düzlem: 2x + 4y - z = 5`.
A4. Arc length: when the problem asks for it, a line `L = ...` or a bare integral must have the value of the arc length over the given range.
A5. Curve of intersection: the problem gives two surfaces, for example `x^2 + y^2 + z^2 = 4, z = 1`. A line `r(t) = (...)` is right when every point of it lies on both surfaces.
The curve may also be written one coordinate at a time: `x = 1 + cos t, y = sin t`, then `z = 2 + 2cos t`.
An equation in x, y, z between them, such as `x^2 + y^2 = 3`, is right when it holds wherever the two surfaces meet.
A6. Critical points and constrained extrema: every line is right when it holds at all the points the problem has (all solutions of `∇f = 0`, or of `∇f = λ∇g` with the constraint). λ may be defined with either sign, as long as the solution stays with one. A line that holds at no such point is wrong. A line that leaves out a point which no other line deals with is wrong (a lost solution). Treating cases on separate lines is fine: `x = 0, y = 2`.
`x = ±1, y = ±2` may mean all four points or the two with equal signs; it is right when one of these readings is.
Signs may be stated with values: `f_xx f_yy - f_xy^2 = 4 > 0`.
A list of the points, `kritik noktalar: (0,0), (1,1)` or `(2,2), (-2,-2)`, has to be complete.
A7. A listed point that breaks the constraint is wrong. `max = 4` and `min = -4` are compared with the values of the function at the points, when the constraint is an ellipse, a circle or a sphere (so the values exist) or when a quadratic that opens upwards is minimised on a line or plane.
A8. `(1,0) yerel minimum`, `(1,0) yerel maksimum`, `(0,0) eyer noktası` (or `local minimum`, `local maximum`, `saddle point`) are checked with the second derivative test. When the test does not decide: not sure.
A9. Limits in two variables: `yok` (or `does not exist`) is right when two paths give different values. A path may be tried on two lines: `y = mx` and then `lim_(x->0) (m x^2)/(x^2 + m^2 x^2) = m/(1+m^2)`.
A11. In `D_u f` the direction `u` must have length 1; when it doesn't, the derivative in the direction u/|u| is meant.
A10. An equation that is only solved for t, such as `r'(t) · (1,0,0) = 0` followed by `t = 0`, is not judged.

# Groups (Modern algebra)

The first line names the group or the map; after that every line is compared with the group itself, element by element.

## How the problem is written

`Z_12`, `U(12)`, `S_4`, `A_4`, `D_4` (8 elements, r^4 = e, s^2 = e, sr = r^-1 s), `Q_8`, `Z_2 × Z_4`, `G = <a>, |G| = 12` (then a, a^2, ...), `|G| = 24, |H| = 6` (only the sizes are known), `ord(a) = 12`.
Things may be named on the same line: `Z_12, H = <4>`, `S_3, H = {e, (1 2)}`. Maps: `f: Z_12 -> Z_4, f(x) = x mod 4` or `f(x) = 3x`. An equation to be solved in Z_n: `Z_12, 4x = 8`.
A permutation problem may also start with the product itself: `(1 2 3)(2 4)`.

## How steps are written

| What | Written as |
|---|---|
| Order of an element | `ord(8) = 12/ebob(12, 8) = 3` (also `gcd`, `ekok`, `lcm`) |
| Cyclic subgroup, set, size | `<3> = {0, 3, 6, 9}`, `|<3>| = 4`, `|G| = 12` |
| Euler's function | `φ(12) = φ(4)φ(3) = 4` |
| Lists | `üreteçler: 1, 5, 7, 11`, `alt gruplar: <0>, <1>, <2>`, `kosetler: H, 1+H`, `4. mertebeden elemanlar: 3, 9` (or `generators:`, `subgroups:`, `cosets:`) |
| Cosets, index | `1 + H = {1, 5, 9}`, `(1 3)H = {...}`, `H(1 3) = {...}`, `[G:H] = 3` |
| Permutations | `(1 2 3)(2 4) = (1 2 4 3)`, `σ = (1 2 3)(4 5)`, `σ^2`, `σ^{-1}`, `sgn(σ) = -1`, `σ tek permütasyon`, `σ çift permütasyon` |
| Maps | `f(x+y) = f(x) + f(y)`, `ker f = {0, 4, 8}`, `im f = {...}`, `f homomorfizma`, `f birebir`, `f örten`, `f izomorfizma` |
| Statements | `H alt grup`, `H ⊲ G` or `H normal`, `Z_6 devirli`, `S_3 değişmeli değil`, `Z_6 ≅ Z_2 × Z_3`, `Z_12/H ≅ Z_4`, `ord(1+H) = 4`, `7·5 ≡ 11 (mod 12)`, `3 ∈ H` |

`değil` (`is not`) turns a statement round.
English words that are read: `cyclic`, `abelian`, `a subgroup`, `normal`, `a homomorphism`, `an isomorphism`, `injective`, `surjective`, `even`, `odd`.
Elements of D_4 are written `r^2`, `s`, `r^3 s`, those of Q_8 `1`, `-1`, `i`, `-i`, those of a product `(1, 2)`. A list of subgroups may contain the whole group and `{0}` or `{e}`.
A direction goes to the end of the problem line: `(1 2 3)(2 4), sağdan sola`.

## Right and wrong

G1. A line is right when it is true in the given group, wrong when it is not. In Z_n and U(n), `5·7 = 35 = 11` is right modulo n. Numbers that count something (orders, sizes, φ, ebob, ekok, index) are ordinary numbers.
G1a. With a map f from G to H, values f(x) are elements of H and are computed there: with H = Z_4, `f(3) + f(3) = 6 = 2` is right.
G2. A line with free letters such as `f(x+y) = f(x) + f(y)` has to hold for all elements.
G2a. A letter that nobody introduced, such as `σ` without `σ = ...`, is not judged: not sure.
G3. A set or a list has to be complete: a missing or an extra element is wrong. The order doesn't matter.
G4. Products of permutations are read from right to left. When the problem doesn't say so, a solution that consistently reads from left to right is accepted with a note; when the problem says `sağdan sola` or `soldan sağa` (`right to left`, `left to right`), only that counts.
G5. Equations in Z_n: a line that loses a solution is wrong; a line in the middle may have extra ones, the last line must not. `x = 2, 5, 8, 11` lists all solutions.
G6. `=` between two groups means the same group; use `≅` for isomorphic ones.
