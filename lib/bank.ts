// Questions to solve line by line. Every model solution is checked by the engine in tests/unit/bank.test.ts.
import type { Lang } from "./kinds.ts";

export type Topic = "limit" | "derivative" | "integral" | "linear" | "equation";
export type Question = { id: string; topic: Topic; level: 1 | 2 | 3; ask: string; solution: string[] };
export const TOPICS: Record<Topic, Record<Lang, [name: string, task: string]>> = {
  equation: { tr: ["Denklemler", "Çöz"], en: ["Equations", "Solve"] },
  limit: { tr: ["Limit", "Limiti bul"], en: ["Limits", "Find the limit"] },
  derivative: { tr: ["Türev", "Türevini al"], en: ["Derivatives", "Differentiate"] },
  integral: { tr: ["İntegral", "İntegrali hesapla"], en: ["Integrals", "Work out the integral"] },
  linear: { tr: ["Lineer cebir", "Hesapla ya da çöz"], en: ["Linear algebra", "Work out or solve"] },
};

const q = (topic: Topic, rows: string): Question[] => rows.trim().split("\n").map((r, i) => {
  const [level, ...lines] = r.split(";;").map((x) => x.trim());
  return { id: `${topic}-${i + 1}`, topic, level: Number(level) as 1 | 2 | 3, ask: lines[0], solution: lines.slice(1) };
});

export const BANK: Question[] = [
  ...q("equation", `
1 ;; x^2 = 5x ;; x^2 - 5x = 0 ;; x(x-5) = 0 ;; x = 0 veya x = 5
1 ;; 3(x-2) = x + 4 ;; 3x - 6 = x + 4 ;; 2x = 10 ;; x = 5
1 ;; x^2 - 7x + 12 = 0 ;; (x-3)(x-4) = 0 ;; x = 3 veya x = 4
1 ;; (x-2)^2 = 9 ;; x - 2 = 3 veya x - 2 = -3 ;; x = 5 veya x = -1
1 ;; |2x-1| = 5 ;; 2x - 1 = 5 veya 2x - 1 = -5 ;; x = 3 veya x = -2
2 ;; x^3 = 9x ;; x(x^2 - 9) = 0 ;; x(x-3)(x+3) = 0 ;; x = 0, x = 3, x = -3
2 ;; sqrt(x+6) = x ;; x + 6 = x^2 ;; x^2 - x - 6 = 0 ;; (x-3)(x+2) = 0 ;; x = 3
2 ;; e^(2x) - 5e^x + 6 = 0 ;; (e^x - 2)(e^x - 3) = 0 ;; e^x = 2 veya e^x = 3 ;; x = ln 2 veya x = ln 3
2 ;; ln x + ln(x-3) = ln 4 ;; ln(x(x-3)) = ln 4 ;; x^2 - 3x - 4 = 0 ;; (x-4)(x+1) = 0 ;; x = 4
2 ;; \\frac{1}{x} + \\frac{1}{x+2} = \\frac{3}{4} ;; 4(2x+2) = 3x(x+2) ;; 3x^2 - 2x - 8 = 0 ;; (3x+4)(x-2) = 0 ;; x = 2 veya x = -4/3
3 ;; x^4 - 13x^2 + 36 = 0 ;; t = x^2 ;; t^2 - 13t + 36 = 0 ;; t = 4 veya t = 9 ;; x = ±2 veya x = ±3
3 ;; sqrt(2x+3) = x ;; 2x + 3 = x^2 ;; x^2 - 2x - 3 = 0 ;; (x-3)(x+1) = 0 ;; x = 3
2 ;; 2^(2x) = 8 * 2^x ;; 2^(2x) = 2^(x+3) ;; 2x = x + 3 ;; x = 3`),
  ...q("limit", `
1 ;; lim_(x->3) (x^2-9)/(x-3) ;; = lim_(x->3) (x+3) ;; = 6
1 ;; lim_(x->inf) (4x^2-x)/(2x^2+3) ;; = lim_(x->inf) (4 - 1/x)/(2 + 3/x^2) ;; = 2
1 ;; lim_(x->0) sin(5x)/x ;; = lim_(x->0) 5cos(5x) ;; = 5
1 ;; lim_(x->1) (x^2+3)/(x+1) ;; = 4/2 ;; = 2
2 ;; lim_(x->0) (1-cos(2x))/x^2 ;; = lim_(x->0) 2sin(2x)/(2x) ;; = lim_(x->0) sin(2x)/x ;; = 2
2 ;; lim_(x->0) (sqrt(x+4)-2)/x ;; = lim_(x->0) (x+4-4)/(x(sqrt(x+4)+2)) ;; = lim_(x->0) 1/(sqrt(x+4)+2) ;; = 1/4
2 ;; lim_(x->0) (e^(3x)-1)/(2x) ;; = lim_(x->0) 3e^(3x)/2 ;; = 3/2
2 ;; lim_(x->1) ln x/(x-1) ;; = lim_(x->1) (1/x)/1 ;; = 1
2 ;; lim_(x->0) tan(2x)/sin(3x) ;; = lim_(x->0) 2sec^2(2x)/(3cos(3x)) ;; = 2/3
3 ;; lim_(x->inf) (sqrt(x^2+4x)-x) ;; = lim_(x->inf) 4x/(sqrt(x^2+4x)+x) ;; = 2
3 ;; lim_(x->0) (x-sin x)/x^3 ;; = lim_(x->0) (1-cos x)/(3x^2) ;; = lim_(x->0) sin x/(6x) ;; = 1/6
3 ;; lim_(x->inf) (1+3/x)^x ;; = e^3`),
  ...q("derivative", `
1 ;; f(x) = 3x^4 - 2x^2 + 5 ;; f'(x) = 12x^3 - 4x
1 ;; f(x) = x^2 e^x ;; f'(x) = 2x e^x + x^2 e^x ;; f'(x) = x e^x (x+2)
1 ;; f(x) = sin(4x) ;; f'(x) = 4cos(4x)
1 ;; f(x) = (3x+1)^5 ;; f'(x) = 5(3x+1)^4 * 3 ;; f'(x) = 15(3x+1)^4
1 ;; f(x) = x^3 ln x ;; f'(x) = 3x^2 ln x + x^3 * 1/x ;; f'(x) = 3x^2 ln x + x^2
2 ;; f(x) = x/(x^2+1) ;; f'(x) = ((x^2+1) - x*2x)/(x^2+1)^2 ;; f'(x) = (1-x^2)/(x^2+1)^2
2 ;; f(x) = sqrt(x^2+9) ;; f'(x) = 2x/(2sqrt(x^2+9)) ;; f'(x) = x/sqrt(x^2+9)
2 ;; f(x) = ln(x^2+4) ;; f'(x) = 2x/(x^2+4)
2 ;; f(x) = e^(-x^2) ;; f'(x) = -2x e^(-x^2)
2 ;; f(x) = cos^3 x ;; f'(x) = 3cos^2 x * (-sin x) ;; f'(x) = -3cos^2 x sin x
2 ;; f(x) = arctan(3x) ;; f'(x) = 3/(1+9x^2)
3 ;; y = x^x ;; ln y = x ln x ;; y'/y = ln x + 1 ;; y' = x^x (ln x + 1)
3 ;; x^2 + y^2 = 10 ;; 2x + 2y y' = 0 ;; y' = -x/y
3 ;; f(x) = x^3 - 12x ;; f'(x) = 3x^2 - 12 ;; f'(x) = 0 ;; x = 2 veya x = -2`),
  ...q("integral", `
1 ;; int (3x^2 + 4x) dx ;; = x^3 + 2x^2 + C
1 ;; int e^(3x) dx ;; = 1/3 e^(3x) + C
1 ;; int_0^2 (x^2+1) dx ;; = [x^3/3 + x]_0^2 ;; = 8/3 + 2 ;; = 14/3
1 ;; int (x+2)/x dx ;; = int (1 + 2/x) dx ;; = x + 2 ln|x| + C
1 ;; int sin(2x) dx ;; = -1/2 cos(2x) + C
2 ;; int x e^(x^2) dx ;; u = x^2 ;; du = 2x dx ;; = 1/2 int e^u du ;; = 1/2 e^u + C ;; = 1/2 e^(x^2) + C
2 ;; int x cos x dx ;; u = x, dv = cos x dx ;; du = dx, v = sin x ;; = x sin x - int sin x dx ;; = x sin x + cos x + C
2 ;; int_0^3 x sqrt(x^2+16) dx ;; u = x^2 + 16 ;; du = 2x dx ;; = 1/2 int_16^25 sqrt(u) du ;; = [1/3 u^(3/2)]_16^25 ;; = 61/3
2 ;; int x/(x^2+5) dx ;; = 1/2 ln(x^2+5) + C
2 ;; int ln x dx ;; u = ln x, dv = dx ;; du = 1/x dx, v = x ;; = x ln x - int 1 dx ;; = x ln x - x + C
2 ;; int_0^1 x e^x dx ;; = [x e^x]_0^1 - int_0^1 e^x dx ;; = e - (e-1) ;; = 1
2 ;; int cos^2 x dx ;; = int (1+cos(2x))/2 dx ;; = x/2 + sin(2x)/4 + C
3 ;; int 1/(x^2-4) dx ;; 1/(x^2-4) = A/(x-2) + B/(x+2) ;; A = 1/4, B = -1/4 ;; = 1/4 ln|x-2| - 1/4 ln|x+2| + C
3 ;; int x^2 e^x dx ;; = x^2 e^x - 2 int x e^x dx ;; = x^2 e^x - 2x e^x + 2e^x + C
3 ;; int 1/(x^2+9) dx ;; = 1/3 arctan(x/3) + C`),
  ...q("linear", `
1 ;; [1, 2; 3, 4] * [2, 0; 1, 3] ;; = [4, 6; 10, 12]
1 ;; det([3, 5; 2, 4]) ;; = 3*4 - 5*2 ;; = 2
1 ;; x + y = 7; x - y = 3 ;; 2x = 10 ;; x = 5 ;; y = 2
1 ;; 2x + y = 8; x - y = 1 ;; 3x = 9 ;; x = 3, y = 2
2 ;; det([2, 0, 1; 1, 3, 2; 0, 1, 4]) ;; = 2(12-2) - 0 + 1(1-0) ;; = 21
2 ;; [2, 1; 5, 3]^-1 ;; = 1/(6-5) * [3, -1; -5, 2] ;; = [3, -1; -5, 2]
2 ;; [1, 2 | 4; 3, 5 | 11] ;; R2 -> R2 - 3R1 : [1, 2 | 4; 0, -1 | -1] ;; R2 -> -R2 : [1, 2 | 4; 0, 1 | 1] ;; R1 -> R1 - 2R2 : [1, 0 | 2; 0, 1 | 1] ;; x = 2, y = 1
2 ;; det([4-λ, 1; 2, 3-λ]) = 0 ;; (4-λ)(3-λ) - 2 = 0 ;; λ^2 - 7λ + 10 = 0 ;; λ = 2 veya λ = 5
2 ;; 3x - 2y = 7; x + 2y = 5 ;; 4x = 12 ;; x = 3 ;; 2y = 2 ;; y = 1
3 ;; x + y + z = 6; 2x - y + z = 3; x + 2y - z = 2 ;; [1, 1, 1 | 6; 2, -1, 1 | 3; 1, 2, -1 | 2] ;; R2 -> R2 - 2R1 : [1, 1, 1 | 6; 0, -3, -1 | -9; 1, 2, -1 | 2] ;; R3 -> R3 - R1 : [1, 1, 1 | 6; 0, -3, -1 | -9; 0, 1, -2 | -4] ;; x = 1, y = 2, z = 3`),
];
