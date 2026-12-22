// Questions by university course. The question is asked in words, the engine gets the same problem in `given`,
// and the student writes only the solution. Every model solution, and every trap, is checked in tests/unit/courses.test.ts.
import type { Lang } from "./kinds.ts";
import type { Course, ParsedLine } from "./math/ast.ts";
import { parseLines } from "./math/parse.ts";

/** One question to the engine. */
export type Call = { lines: ParsedLine[]; hidden?: number; model?: boolean; traps?: ParsedLine[]; also?: ParsedLine[] };

export type CourseId = "analiz3" | "cebir";
export type Trap = { line: string } & Record<Lang, string>;
export type CourseQuestion = {
  id: string; course: CourseId; topic: string; level: 1 | 2 | 3; text: Record<Lang, string>;
  /** the problem as the engine reads it */
  given: string[]; solution: string[];
  /** told in words: setting it up is part of the work */
  story?: boolean;
  /** other set-ups that are just as good */
  also?: string[];
  /** wrong set-ups we know, each with its own answer */
  traps?: Trap[];
};

export const COURSES: Record<CourseId, { engine: Course; name: Record<Lang, string>; lead: Record<Lang, string>; topics: Record<string, Record<Lang, string>> }> = {
  analiz3: {
    engine: "space", name: { tr: "Analiz III", en: "Analysis III" },
    lead: { tr: "Uzay eğrileri, kısmi türevler, Lagrange çarpanları.", en: "Space curves, partial derivatives, Lagrange multipliers." },
    topics: {
      soz: { tr: "Sözle sorulanlar", en: "Told in words" }, egri: { tr: "Eğriler ve T, N, B", en: "Curves and T, N, B" }, duzlem: { tr: "Teğet doğru ve düzlemler", en: "Tangent lines and planes" },
      yay: { tr: "Yay uzunluğu ve arakesit", en: "Arc length and intersections" }, kismi: { tr: "Kısmi türev ve gradyan", en: "Partial derivatives and gradient" }, uc: { tr: "Lagrange ve kritik noktalar", en: "Lagrange and critical points" }, limit: { tr: "İki değişkenli limit", en: "Limits in two variables" },
    },
  },
  cebir: {
    engine: "group", name: { tr: "Modern Cebir", en: "Modern Algebra" },
    lead: { tr: "Devirli gruplar, kosetler, permütasyonlar, homomorfizmalar.", en: "Cyclic groups, cosets, permutations, homomorphisms." },
    topics: {
      soz: { tr: "Sözle sorulanlar", en: "Told in words" }, devirli: { tr: "Mertebe ve devirli gruplar", en: "Orders and cyclic groups" }, koset: { tr: "Kosetler ve Lagrange teoremi", en: "Cosets and Lagrange's theorem" },
      perm: { tr: "Permütasyonlar", en: "Permutations" }, hom: { tr: "Homomorfizma ve çekirdek", en: "Homomorphisms and kernels" }, bolum: { tr: "Normal alt grup ve bölüm grubu", en: "Normal subgroups and quotients" },
    },
  },
};

const rows = (s: string): string[] => s.split(";;").map((x) => x.trim());
const list: CourseQuestion[] = [];
function add(course: CourseId, topic: string, level: 1 | 2 | 3, tr: string, en: string, given: string, solution: string, more: Partial<CourseQuestion> = {}): void {
  const n = list.filter((q) => q.course === course && q.topic === topic).length + 1;
  list.push({ id: `${course}-${topic}-${n}`, course, topic, level, text: { tr, en }, given: rows(given), solution: rows(solution), ...more });
}

// ---- Analysis III, told in words ---------------------------------------------------------------

add("analiz3", "soz", 2, "Kapaklı bir karton kutunun yüzey alanı 24 olacak. Kenarları $x$, $y$, $z$ olsun. Hacmi en çok kaç olabilir?", "A closed cardboard box has surface area 24 and edges $x$, $y$, $z$. What is its largest possible volume?",
  "f(x,y,z) = x y z, 2xy + 2yz + 2xz = 24, x > 0, y > 0, z > 0 ;; en büyük ve en küçük değer?",
  "V(x,y,z) = xyz ;; 2xy + 2yz + 2xz = 24 ;; yz = λ(2y + 2z), xz = λ(2x + 2z), xy = λ(2x + 2y) ;; x = y, y = z ;; 6x^2 = 24 ;; x = 2, y = 2, z = 2 ;; max = 8",
  { story: true, traps: [
    { line: "xy + yz + xz = 24", tr: "Denklemi yanlış kurdun: her yüzden kutuda iki tane var. Alt ile üst, ön ile arka, sağ ile sol.", en: "The set-up is off: every face occurs twice. Bottom and top, front and back, left and right." },
    { line: "xyz = 24", tr: "24 kutunun hacmi değil, yüzey alanı. Kısıtı yüzlerin alanıyla kur.", en: "24 is the surface area, not the volume. Build the constraint from the faces." },
  ] });
add("analiz3", "soz", 2, "Üstü açık bir su deposunun hacmi 32 olacak. Tabanı $x$ e $y$, yüksekliği $z$ olsun. En az ne kadar sac gider?", "An open water tank must hold 32. Its base is $x$ by $y$ and its height $z$. What is the least amount of sheet metal?",
  "f(x,y,z) = xy + 2xz + 2yz, x y z = 32, x > 0, y > 0, z > 0 ;; en büyük ve en küçük değer?",
  "S(x,y,z) = xy + 2xz + 2yz ;; xyz = 32 ;; y + 2z = λyz, x + 2z = λxz, 2x + 2y = λxy ;; x = y ;; x = 2z ;; 4z^3 = 32 ;; x = 4, y = 4, z = 2 ;; min = 48",
  { story: true, traps: [{ line: "S(x,y,z) = 2xy + 2xz + 2yz", tr: "Denklemi yanlış kurdun: deponun üstü açık. Tabandan yalnız bir tane var.", en: "The set-up is off: the tank is open. There is only one base." }] });
add("analiz3", "soz", 1, "$x+2y+2z=9$ düzleminin orijine en yakın noktası hangisi?", "Which point of the plane $x+2y+2z=9$ is closest to the origin?",
  "f(x,y,z) = x^2 + y^2 + z^2, x + 2y + 2z = 9 ;; en büyük ve en küçük değer?",
  "f(x,y,z) = x^2 + y^2 + z^2 ;; x + 2y + 2z = 9 ;; 2x = λ, 2y = 2λ, 2z = 2λ ;; y = 2x, z = 2x ;; 9x = 9 ;; x = 1, y = 2, z = 2",
  { story: true, also: ["f(x,y,z) = sqrt(x^2 + y^2 + z^2)"], traps: [{ line: "f(x,y,z) = x + y + z", tr: "Denklemi yanlış kurdun: uzaklık koordinatların toplamı değil. Orijine uzaklığın karesi $x^2+y^2+z^2$ dir.", en: "The set-up is off: distance is not the sum of the coordinates. The square of the distance is $x^2+y^2+z^2$." }] });
add("analiz3", "soz", 3, "$\\frac{x^2}{8}+\\frac{y^2}{2}=1$ elipsinin içine, kenarları eksenlere paralel bir dikdörtgen çiziliyor. Sağ üst köşesi $(x,y)$. Alanı en çok kaç olur?", "A rectangle with sides parallel to the axes is drawn inside the ellipse $\\frac{x^2}{8}+\\frac{y^2}{2}=1$. Its upper right corner is $(x,y)$. What is its largest area?",
  "f(x,y) = 4xy, x^2/8 + y^2/2 = 1, x > 0, y > 0 ;; en büyük ve en küçük değer?",
  "A(x,y) = 4xy ;; x^2/8 + y^2/2 = 1 ;; 4y = λx/4, 4x = λy ;; x^2 = 4y^2 ;; x = 2y ;; y^2 = 1 ;; x = 2, y = 1 ;; max = 8",
  { story: true, traps: [
    { line: "A(x,y) = xy", tr: "Denklemi yanlış kurdun: $(x,y)$ bir köşe. Dikdörtgenin kenarları $2x$ ve $2y$.", en: "The set-up is off: $(x,y)$ is a corner. The sides are $2x$ and $2y$." },
    { line: "A(x,y) = 2xy", tr: "Yalnız bir yönde ikiye katladın. Dikdörtgen hem sağa sola hem yukarı aşağı simetrik.", en: "You doubled in one direction only. The rectangle is symmetric both ways." },
  ] });
add("analiz3", "soz", 2, "Bir atölyenin üretimi $x$ saat işçilik ve $y$ kilo malzemeyle $xy^2$ oluyor. İşçiliğin saati 10, malzemenin kilosu 20 lira, bütçe 600 lira. En çok ne kadar üretir?", "A workshop makes $xy^2$ units from $x$ hours of work and $y$ kilos of material. An hour costs 10, a kilo 20, and the budget is 600. What is the most it can make?",
  "f(x,y) = x y^2, 10x + 20y = 600, x > 0, y > 0 ;; en büyük ve en küçük değer?",
  "Q(x,y) = x y^2 ;; 10x + 20y = 600 ;; y^2 = 10λ, 2xy = 20λ ;; y = x ;; 30x = 600 ;; x = 20, y = 20 ;; max = 8000",
  { story: true, traps: [{ line: "x + y = 600", tr: "Denklemi yanlış kurdun: 600 lira para, saat ya da kilo değil. Her birini kendi fiyatıyla çarp.", en: "The set-up is off: 600 is money, not hours or kilos. Multiply each by its price." }] });
add("analiz3", "soz", 1, "Bir drone $t$ anında $(3\\cos t, 3\\sin t, 4t)$ noktasında. İlk turunda, yani $0\\le t\\le 2\\pi$ arasında ne kadar yol alır?", "At time $t$ a drone is at $(3\\cos t, 3\\sin t, 4t)$. How far does it fly on its first round, $0\\le t\\le 2\\pi$?",
  "r(t) = (3cos t, 3sin t, 4t), 0 <= t <= 2π, yay uzunluğu?",
  "r'(t) = (-3sin t, 3cos t, 4) ;; |r'(t)| = 5 ;; L = int_0^(2π) 5 dt = 10π",
  { story: true, traps: [
    { line: "L = 8π", tr: "Bu, başladığı yer ile bittiği yerin arası: yer değiştirme. Yol, hızın integralidir.", en: "That is the distance between start and end, the displacement. The path is the integral of the speed." },
    { line: "L = 6π", tr: "Yalnız dairenin çevresini aldın. Drone dönerken yükseliyor da.", en: "You only took the circle. The drone climbs while it turns." },
  ] });
add("analiz3", "soz", 2, "Bir araba $t$ anında $(t^2, \\frac{2}{3}t^3)$ noktasında. $0\\le t\\le \\sqrt3$ arasında ne kadar yol gider?", "At time $t$ a car is at $(t^2, \\frac{2}{3}t^3)$. How far does it drive for $0\\le t\\le \\sqrt3$?",
  "r(t) = (t^2, 2t^3/3), 0 <= t <= sqrt(3), yay uzunluğu?",
  "r'(t) = (2t, 2t^2) ;; |r'(t)| = 2t sqrt(1 + t^2) ;; L = int_0^(sqrt(3)) 2t sqrt(1+t^2) dt ;; L = [2/3 (1+t^2)^(3/2)]_0^(sqrt(3)) ;; L = 14/3",
  { story: true, traps: [
    { line: "L = 12", tr: "Denklemi yanlış kurdun: hız burada sabit değil. Son hızla süreyi çarpamazsın, hızın integralini al.", en: "The set-up is off: the speed is not constant here. You can't multiply the last speed by the time; integrate the speed." },
    { line: "L = sqrt(21)", tr: "Bu, başlangıç ile bitişin kuş uçuşu arası. Araba eğri üzerinde gidiyor.", en: "That is the straight distance from start to end. The car follows the curve." },
  ] });
add("analiz3", "soz", 2, "Bir tepenin yüksekliği $f(x,y)=100-x^2-2y^2$. $(3,2)$ noktasındaki dağcı en dik yukarı yönde yürürse, eğim kaç olur?", "The height of a hill is $f(x,y)=100-x^2-2y^2$. A hiker at $(3,2)$ walks straight up the steepest way. How steep is it?",
  "f(x,y) = 100 - x^2 - 2y^2 ;; P(3,2)",
  "∇f = (-2x, -4y) ;; ∇f(3,2) = (-6, -8) ;; |∇f(3,2)| = sqrt(36 + 64) = 10",
  { story: true, traps: [{ line: "-14", tr: "Kısmi türevleri toplamak eğimi vermez. En dik eğim gradyanın boyudur.", en: "Adding the partial derivatives does not give the slope. The steepest slope is the length of the gradient." }] });
add("analiz3", "soz", 3, "Bir levhada $(x,y)$ noktasının sıcaklığı $f(x,y)=x^2+2y^2-2x$. Karınca $x^2+y^2=4$ çemberi üzerinde yürüyor. En çok ve en az kaç derece görür?", "On a plate the temperature at $(x,y)$ is $f(x,y)=x^2+2y^2-2x$. An ant walks on the circle $x^2+y^2=4$. What are the highest and lowest temperatures it meets?",
  "f(x,y) = x^2 + 2y^2 - 2x, x^2 + y^2 = 4 ;; en büyük ve en küçük değer?",
  "2x - 2 = 2λx, 4y = 2λy ;; y(2 - λ) = 0 ;; y = 0 veya λ = 2 ;; y = 0, x = ±2 ;; λ = 2, x = -1 ;; x = -1, y = ±sqrt(3) ;; f(2,0) = 0 ;; f(-2,0) = 8 ;; f(-1,sqrt(3)) = 9 ;; max = 9, min = 0",
  { story: true, traps: [{ line: "2x - 2 = 0, 4y = 0", tr: "Denklemi yanlış kurdun: karınca çemberin üzerinde kalmak zorunda. Gradyan sıfır değil, kısıtın gradyanının katı olmalı.", en: "The set-up is off: the ant has to stay on the circle. The gradient is not zero there, it is a multiple of the constraint's gradient." }] });

// ---- Analysis III, curves ----------------------------------------------------------------------------

add("analiz3", "egri", 1, "$r(t)=(\\cos t, \\sin t, t)$ sarmalının hızını bul.", "Find the speed of the helix $r(t)=(\\cos t, \\sin t, t)$.", "r(t) = (cos t, sin t, t)", "r'(t) = (-sin t, cos t, 1) ;; |r'(t)| = sqrt(sin^2 t + cos^2 t + 1) = sqrt(2)");
add("analiz3", "egri", 1, "$\\lim_{t\\to 0}\\left(\\frac{\\sin t}{t},\\ e^t,\\ \\frac{t^2-t}{t}\\right)$ limitini bul.", "Find $\\lim_{t\\to 0}\\left(\\frac{\\sin t}{t},\\ e^t,\\ \\frac{t^2-t}{t}\\right)$.", "lim_(t->0) (sin(t)/t, e^t, (t^2-t)/t)", "= (1, 1, -1)");
add("analiz3", "egri", 2, "$r(t)=(\\cos t, \\sin t, t)$ için $T$, $N$ ve $B$ vektörlerini bul.", "Find $T$, $N$ and $B$ for $r(t)=(\\cos t, \\sin t, t)$.", "r(t) = (cos t, sin t, t)", "r'(t) = (-sin t, cos t, 1) ;; |r'(t)| = sqrt(2) ;; T(t) = 1/sqrt(2) (-sin t, cos t, 1) ;; T'(t) = 1/sqrt(2) (-cos t, -sin t, 0) ;; |T'(t)| = 1/sqrt(2) ;; N(t) = (-cos t, -sin t, 0) ;; B(t) = T(t) × N(t) = 1/sqrt(2) (sin t, -cos t, 1)");
add("analiz3", "egri", 2, "$r(t)=(t, t^2, 0)$ eğrisinin eğriliğini bul.", "Find the curvature of $r(t)=(t, t^2, 0)$.", "r(t) = (t, t^2, 0)", "r'(t) = (1, 2t, 0) ;; r''(t) = (0, 2, 0) ;; r'(t) × r''(t) = (0, 0, 2) ;; κ(t) = 2/(1 + 4t^2)^(3/2)");
add("analiz3", "egri", 2, "$r(t)=(t, t^2, t^3)$ için $t=1$ deki eğriliği bul.", "Find the curvature of $r(t)=(t, t^2, t^3)$ at $t=1$.", "r(t) = (t, t^2, t^3)", "r'(1) = (1, 2, 3) ;; r''(1) = (0, 2, 6) ;; r'(1) × r''(1) = (6, -6, 2) ;; |r'(1) × r''(1)| = sqrt(76) ;; κ(1) = sqrt(76)/14^(3/2)");
add("analiz3", "egri", 3, "$r(t)=(e^t\\cos t, e^t\\sin t, e^t)$ için birim teğet vektörü bul.", "Find the unit tangent of $r(t)=(e^t\\cos t, e^t\\sin t, e^t)$.", "r(t) = (e^t cos t, e^t sin t, e^t)", "r'(t) = e^t (cos t - sin t, sin t + cos t, 1) ;; |r'(t)| = sqrt(3) e^t ;; T(t) = 1/sqrt(3) (cos t - sin t, sin t + cos t, 1)");
add("analiz3", "egri", 3, "$r(t)=(3\\cos t, 3\\sin t, 4t)$ eğrisinin burulmasını (torsiyon) bul.", "Find the torsion of $r(t)=(3\\cos t, 3\\sin t, 4t)$.", "r(t) = (3cos t, 3sin t, 4t)", "r'(t) = (-3sin t, 3cos t, 4) ;; r''(t) = (-3cos t, -3sin t, 0) ;; r'(t) × r''(t) = (12sin t, -12cos t, 9) ;; |r'(t) × r''(t)| = 15 ;; r'''(t) = (3sin t, -3cos t, 0) ;; τ(t) = 36/225 = 4/25");

// ---- lines and planes ---------------------------------------------------------------------------------------

add("analiz3", "duzlem", 1, "$r(t)=(t, t^2, t^3)$ eğrisine $t=1$ de çizilen teğet doğruyu yaz.", "Write the tangent line to $r(t)=(t, t^2, t^3)$ at $t=1$.", "r(t) = (t, t^2, t^3), t = 1, teğet doğru?", "r(1) = (1, 1, 1) ;; r'(t) = (1, 2t, 3t^2) ;; r'(1) = (1, 2, 3) ;; (x,y,z) = (1,1,1) + s(1,2,3)");
add("analiz3", "duzlem", 1, "$z=x^2+y^2$ yüzeyine $(1,2,5)$ noktasında teğet olan düzlemi yaz.", "Write the tangent plane of $z=x^2+y^2$ at $(1,2,5)$.", "z = x^2 + y^2, P(1,2,5), teğet düzlem?", "z_x(1,2) = 2 ;; z_y(1,2) = 4 ;; z - 5 = 2(x-1) + 4(y-2) ;; z = 2x + 4y - 5");
add("analiz3", "duzlem", 2, "$x^2+2y^2+3z^2=6$ yüzeyinin $(1,1,1)$ noktasındaki teğet düzlemini yaz.", "Write the tangent plane of $x^2+2y^2+3z^2=6$ at $(1,1,1)$.", "x^2 + 2y^2 + 3z^2 = 6, P(1,1,1), teğet düzlem?", "F(x,y,z) = x^2 + 2y^2 + 3z^2 ;; ∇F = (2x, 4y, 6z) ;; ∇F(1,1,1) = (2, 4, 6) ;; 2(x-1) + 4(y-1) + 6(z-1) = 0 ;; x + 2y + 3z = 6");
add("analiz3", "duzlem", 2, "$r(t)=(\\cos t, \\sin t, t)$ eğrisinin $t=\\frac{\\pi}{2}$ deki normal düzlemini yaz.", "Write the normal plane of $r(t)=(\\cos t, \\sin t, t)$ at $t=\\frac{\\pi}{2}$.", "r(t) = (cos t, sin t, t), t = π/2, normal düzlem?", "r(π/2) = (0, 1, π/2) ;; r'(π/2) = (-1, 0, 1) ;; -x + (z - π/2) = 0 ;; z - x = π/2");
add("analiz3", "duzlem", 3, "$r(t)=(t, t^2, t^3)$ eğrisinin $t=1$ deki oskülatör düzlemini yaz.", "Write the osculating plane of $r(t)=(t, t^2, t^3)$ at $t=1$.", "r(t) = (t, t^2, t^3), t = 1, oskülatör düzlem?", "r'(1) = (1, 2, 3) ;; r''(1) = (0, 2, 6) ;; n = (6, -6, 2) ;; 3(x-1) - 3(y-1) + (z-1) = 0 ;; 3x - 3y + z = 1");

// ---- arc length, intersections ----------------------------------------------------------------------------------

add("analiz3", "yay", 1, "$r(t)=(2t, t^2, \\frac{t^3}{3})$ eğrisinin $0\\le t\\le 1$ arasındaki uzunluğunu bul.", "Find the length of $r(t)=(2t, t^2, \\frac{t^3}{3})$ for $0\\le t\\le 1$.", "r(t) = (2t, t^2, t^3/3), 0 <= t <= 1, yay uzunluğu?", "r'(t) = (2, 2t, t^2) ;; |r'(t)| = sqrt(4 + 4t^2 + t^4) = t^2 + 2 ;; L = int_0^1 (t^2 + 2) dt = [t^3/3 + 2t]_0^1 = 7/3");
add("analiz3", "yay", 2, "$x^2+y^2+z^2=4$ küresi ile $z=1$ düzleminin arakesit eğrisini parametrele ve hızını bul.", "Parametrise the curve where the sphere $x^2+y^2+z^2=4$ meets the plane $z=1$ and find its speed.", "x^2 + y^2 + z^2 = 4, z = 1", "x^2 + y^2 = 3 ;; r(t) = (sqrt(3) cos t, sqrt(3) sin t, 1) ;; r'(t) = (-sqrt(3) sin t, sqrt(3) cos t, 0) ;; |r'(t)| = sqrt(3)");
add("analiz3", "yay", 3, "$x^2+y^2=1$ silindiri ile $y+z=2$ düzleminin arakesit eğrisini parametrele, sonra $r'(t)$ yi bul.", "Parametrise the curve where the cylinder $x^2+y^2=1$ meets the plane $y+z=2$, then find $r'(t)$.", "x^2 + y^2 = 1, y + z = 2", "r(t) = (cos t, sin t, 2 - sin t) ;; r'(t) = (-sin t, cos t, -cos t) ;; |r'(t)| = sqrt(1 + cos^2 t)");
add("analiz3", "yay", 2, "$y=\\cosh x$ eğrisinin $0\\le x\\le 1$ arasındaki uzunluğunu bul.", "Find the length of $y=\\cosh x$ for $0\\le x\\le 1$.", "r(t) = (t, cosh t), 0 <= t <= 1, yay uzunluğu?", "r'(t) = (1, sinh t) ;; |r'(t)| = sqrt(1 + sinh^2 t) = cosh t ;; L = int_0^1 cosh t dt = sinh 1");

// ---- partial derivatives -----------------------------------------------------------------------------------------------

add("analiz3", "kismi", 1, "$f(x,y)=x^2y+y^3$ için $f_x$, $f_y$ ve $f_{xy}$ yi bul.", "Find $f_x$, $f_y$ and $f_{xy}$ for $f(x,y)=x^2y+y^3$.", "f(x,y) = x^2 y + y^3", "f_x = 2xy ;; f_y = x^2 + 3y^2 ;; f_xy = 2x");
add("analiz3", "kismi", 1, "$f(x,y)=e^{xy}+\\sin x$ fonksiyonunun kısmi türevlerini bul.", "Find the partial derivatives of $f(x,y)=e^{xy}+\\sin x$.", "f(x,y) = e^(xy) + sin(x)", "f_x = y e^(xy) + cos x ;; f_y = x e^(xy)");
add("analiz3", "kismi", 2, "$f(x,y)=x^2+3xy$ fonksiyonunun $(1,2)$ noktasında $v=(3,4)$ yönündeki türevini bul.", "Find the derivative of $f(x,y)=x^2+3xy$ at $(1,2)$ in the direction $v=(3,4)$.", "f(x,y) = x^2 + 3xy, v = (3,4)", "∇f = (2x + 3y, 3x) ;; ∇f(1,2) = (8, 3) ;; |v| = 5 ;; u = (3/5, 4/5) ;; D_u f(1,2) = 8·3/5 + 3·4/5 = 36/5");
add("analiz3", "kismi", 3, "$f(x,y)=\\ln(x^2+y^2)$ için $f_{xx}+f_{yy}=0$ olduğunu göster.", "Show that $f_{xx}+f_{yy}=0$ for $f(x,y)=\\ln(x^2+y^2)$.", "f(x,y) = ln(x^2 + y^2)", "f_x = 2x/(x^2+y^2) ;; f_xx = (2y^2 - 2x^2)/(x^2+y^2)^2 ;; f_yy = (2x^2 - 2y^2)/(x^2+y^2)^2 ;; f_xx + f_yy = 0");

// ---- extrema ------------------------------------------------------------------------------------------------------------------

add("analiz3", "uc", 1, "$f(x,y)=xy$ fonksiyonunun $x^2+y^2=8$ çemberi üzerindeki en büyük ve en küçük değerlerini bul.", "Find the largest and smallest values of $f(x,y)=xy$ on the circle $x^2+y^2=8$.", "f(x,y) = xy, x^2 + y^2 = 8 ;; en büyük ve en küçük değer?", "y = 2λx, x = 2λy ;; y^2 = x^2 ;; y = x veya y = -x ;; x = ±2, y = ±2 ;; max = 4, min = -4");
add("analiz3", "uc", 2, "$f(x,y)=x^2+2y^2$ fonksiyonunun $x^2+y^2=1$ üzerindeki en büyük ve en küçük değerlerini bul.", "Find the largest and smallest values of $f(x,y)=x^2+2y^2$ on $x^2+y^2=1$.", "f(x,y) = x^2 + 2y^2, x^2 + y^2 = 1 ;; en büyük ve en küçük değer?", "2x = 2λx, 4y = 2λy ;; x = 0 veya λ = 1 ;; x = 0, y = ±1 ;; λ = 1, y = 0 ;; y = 0, x = ±1 ;; max = 2, min = 1");
add("analiz3", "uc", 2, "$f(x,y)=x^3-3x+y^2$ fonksiyonunun kritik noktalarını bul ve sınıflandır.", "Find and classify the critical points of $f(x,y)=x^3-3x+y^2$.", "f(x,y) = x^3 - 3x + y^2, kritik noktalar?", "f_x = 3x^2 - 3 = 0 ;; f_y = 2y = 0 ;; x = ±1, y = 0 ;; f_xx = 6x, f_yy = 2, f_xy = 0 ;; (1,0) yerel minimum ;; (-1,0) eyer noktası");
add("analiz3", "uc", 3, "$f(x,y,z)=x+2y+2z$ fonksiyonunun $x^2+y^2+z^2=9$ küresi üzerindeki en büyük değerini bul.", "Find the largest value of $f(x,y,z)=x+2y+2z$ on the sphere $x^2+y^2+z^2=9$.", "f(x,y,z) = x + 2y + 2z, x^2 + y^2 + z^2 = 9 ;; en büyük ve en küçük değer?", "1 = 2λx, 2 = 2λy, 2 = 2λz ;; y = 2x, z = 2x ;; 9x^2 = 9 ;; x = ±1 ;; (1,2,2), (-1,-2,-2) ;; max = 9, min = -9");

add("analiz3", "limit", 1, "$\\lim_{(x,y)\\to(0,0)}\\frac{xy}{x^2+y^2}$ var mı?", "Does $\\lim_{(x,y)\\to(0,0)}\\frac{xy}{x^2+y^2}$ exist?", "lim_((x,y)->(0,0)) (x y)/(x^2+y^2)", "y = mx ;; lim_(x->0) (m x^2)/(x^2 + m^2 x^2) = m/(1+m^2) ;; = yok");
add("analiz3", "limit", 2, "$\\lim_{(x,y)\\to(0,0)}\\frac{x^2y}{x^4+y^2}$ var mı?", "Does $\\lim_{(x,y)\\to(0,0)}\\frac{x^2y}{x^4+y^2}$ exist?", "lim_((x,y)->(0,0)) (x^2 y)/(x^4+y^2)", "y = x^2 ;; lim_(x->0) x^4/(x^4 + x^4) = 1/2 ;; y = 0 ;; lim_(x->0) 0/x^4 = 0 ;; = yok");

// ---- Modern Algebra, told in words -----------------------------------------------------------------------------------------------

add("cebir", "soz", 1, "Bir çemberin üzerinde 12 sandalye var. 0 numaradan başlayıp hep 8 sandalye ilerliyorsun. Başladığın yere kaç adımda dönersin?", "Twelve chairs stand in a circle. You start at chair 0 and always move on by 8. After how many moves are you back?",
  "Z_12", "ord(8) = 12/ebob(12,8) ;; ord(8) = 12/4 = 3",
  { story: true, traps: [
    { line: "ord(8) = 4", tr: "$\\text{ebob}(12,8)=4$ bir adım sayısı değil. 8, 16, 24: üçüncü adımda 12 nin katına geldin.", en: "$\\gcd(12,8)=4$ is not the number of moves. 8, 16, 24: the third move lands on a multiple of 12." },
    { line: "12/8", tr: "Denklemi yanlış kurdun: bir turda dönmek zorunda değilsin. $8k$ sayısının 12 nin katı olduğu en küçük $k$ yı ara.", en: "The set-up is off: you needn't be back after one round. Look for the smallest $k$ with $8k$ a multiple of 12." },
  ] });
add("cebir", "soz", 1, "12 sandalyelik çemberde hangi adım boylarıyla bütün sandalyelere uğrarsın?", "On the circle of 12 chairs, which step lengths take you to every chair?",
  "Z_12", "φ(12) = 4 ;; üreteçler: 1, 5, 7, 11",
  { story: true, traps: [{ line: "üreteçler: 1, 2, 3, 4, 6, 12", tr: "Bunlar 12 nin bölenleri. Bölenlerle adım atınca bazı sandalyeler atlanır; aralarında asal olanları al.", en: "Those are the divisors of 12. With a divisor you skip chairs; take the numbers coprime to 12." }] });
add("cebir", "soz", 2, "Altı kartı her seferinde aynı biçimde karıştırıyorsun: $\\sigma=(1\\ 2\\ 3\\ 4)(5\\ 6)$. Kaç karıştırmada kartlar ilk hâline döner?", "You shuffle six cards the same way every time: $\\sigma=(1\\ 2\\ 3\\ 4)(5\\ 6)$. After how many shuffles are they back in order?",
  "S_6, σ = (1 2 3 4)(5 6)", "ord(σ) = ekok(4, 2) = 4",
  { story: true, traps: [
    { line: "ord(σ) = 8", tr: "Denklemi yanlış kurdun: döngüler aynı anda döner. Uzunlukları çarpma, en küçük ortak katını al.", en: "The set-up is off: the cycles turn at the same time. Take the least common multiple, not the product." },
    { line: "ord(σ) = 6", tr: "Uzunlukları toplamak kart sayısını verir. İki döngünün de tamamlandığı ilk ana bak.", en: "Adding the lengths gives the number of cards. Look for the first moment when both cycles are complete." },
  ] });
add("cebir", "soz", 1, "İki lamba var: biri 4 saniyede, öbürü 6 saniyede bir yanıyor. Şimdi birlikte yandılar. Kaç saniye sonra yine birlikte yanarlar? $\\mathbb{Z}_4\\times\\mathbb{Z}_6$ grubunda $(1,1)$ elemanıyla düşün.", "One lamp flashes every 4 seconds, another every 6. They have just flashed together. When will they do so again? Think of $(1,1)$ in $\\mathbb{Z}_4\\times\\mathbb{Z}_6$.",
  "Z_4 × Z_6", "ord((1,1)) = ekok(4,6) = 12",
  { story: true, traps: [{ line: "ord((1,1)) = 24", tr: "24 te de birlikte yanarlar ama ilk kez değil. Çarpım yerine en küçük ortak kat gerekir.", en: "They do flash together at 24, but not for the first time. You need the least common multiple, not the product." }] });
add("cebir", "soz", 2, "Bugün haftanın 0. günü. $3^{100}$ gün sonra haftanın kaçıncı günü olur? $U(7)$ grubunu kullan.", "Today is day 0 of the week. Which day will it be after $3^{100}$ days? Use the group $U(7)$.",
  "U(7)", "ord(3) = 6 ;; 100 ≡ 4 (mod 6) ;; 3^100 = 3^4 = 81 = 4",
  { story: true, traps: [{ line: "3^100 = 3^2", tr: "Üssü 7 ye göre indirdin. Üsler elemanın mertebesine göre tekrar eder: burada 6 ya göre.", en: "You reduced the exponent modulo 7. Exponents repeat with the order of the element, here 6." }] });
add("cebir", "soz", 2, "Bir şifrede her harfin numarası $x$, $5x+3$ ile değiştiriliyor (26 harf, mod 26). Şifrede 0 gelen harf aslında hangi numaraydı?", "A cipher replaces the number $x$ of each letter by $5x+3$ (26 letters, modulo 26). Which number became 0?",
  "Z_26, 5x + 3 = 0", "5x = -3 ;; 5x = 23 ;; x = 21·23 ;; x = 15",
  { story: true, traps: [{ line: "5x + 3 = 1", tr: "Denklemi yanlış kurdun: şifrede gelen sayı 0. Sağ tarafa onu yaz.", en: "The set-up is off: the number in the cipher is 0. Put that on the right." }] });
add("cebir", "soz", 2, "Bir kareyi önce $90^\\circ$ döndürüyor ($r$), sonra yansıtıyorsun ($s$). Bu iki hareketin sonucu tek başına hangi simetridir? $r^k s$ biçiminde yaz.", "You turn a square by $90^\\circ$ ($r$) and then reflect it ($s$). Which single symmetry is that? Write it as $r^k s$.",
  "D_4", "s r = r^{-1} s = r^3 s",
  { story: true, traps: [{ line: "r s", tr: "Sırayı ters kurdun: önce yapılan hareket sağa yazılır. Önce $r$, sonra $s$ demek $sr$ demektir.", en: "The order is reversed: what is done first stands on the right. First $r$, then $s$ is $sr$." }] });
add("cebir", "soz", 1, "20 kişilik bir kulüp, dönüşümlü nöbet için eşit büyüklükte takımlara ayrılıyor. Takımlar, 20 elemanlı bir $G$ grubunun 5 elemanlı $H$ alt grubunun kosetleri. Kaç takım var?", "A club of 20 splits into equal teams for a rota. The teams are the cosets of a subgroup $H$ with 5 elements in a group $G$ with 20. How many teams are there?",
  "|G| = 20, |H| = 5", "[G:H] = |G|/|H| ;; [G:H] = 20/5 = 4",
  { story: true, traps: [{ line: "[G:H] = 5", tr: "5 bir takımdaki kişi sayısı. Takım sayısı için 20 yi 5 e böl.", en: "5 is the size of one team. Divide 20 by 5 to get the number of teams." }] });

// ---- cyclic groups -------------------------------------------------------------------------------------------------------------------

add("cebir", "devirli", 1, "$\\mathbb{Z}_{12}$ içinde 5 ve 9 un mertebelerini bul.", "Find the orders of 5 and 9 in $\\mathbb{Z}_{12}$.", "Z_12", "ord(5) = 12/ebob(12,5) = 12 ;; ord(9) = 12/ebob(12,9) = 12/3 = 4");
add("cebir", "devirli", 1, "$\\mathbb{Z}_{18}$ içinde $\\langle 4\\rangle$ alt grubunun elemanlarını yaz.", "List the elements of $\\langle 4\\rangle$ in $\\mathbb{Z}_{18}$.", "Z_18", "|<4>| = 18/ebob(18,4) = 9 ;; <4> = <2> ;; <4> = {0, 2, 4, 6, 8, 10, 12, 14, 16}");
add("cebir", "devirli", 2, "$\\mathbb{Z}_{12}$ nin bütün alt gruplarını bul.", "Find all subgroups of $\\mathbb{Z}_{12}$.", "Z_12", "<2> = {0, 2, 4, 6, 8, 10} ;; <3> = {0, 3, 6, 9} ;; <4> = {0, 4, 8} ;; <6> = {0, 6} ;; alt gruplar: <0>, <1>, <2>, <3>, <4>, <6>");
add("cebir", "devirli", 2, "$G=\\langle a\\rangle$ ve $|G|=20$. $a^8$ in mertebesini ve ürettiği alt grubu bul.", "Let $G=\\langle a\\rangle$ with $|G|=20$. Find the order of $a^8$ and the subgroup it generates.", "G = <a>, |G| = 20", "ord(a^8) = 20/ebob(20,8) = 5 ;; <a^8> = <a^4> ;; <a^8> = {e, a^4, a^8, a^12, a^16}");
add("cebir", "devirli", 2, "$U(12)$ devirli midir?", "Is $U(12)$ cyclic?", "U(12)", "U(12) = {1, 5, 7, 11} ;; 5^2 = 25 = 1 ;; 7^2 = 49 = 1 ;; 11^2 = 121 = 1 ;; U(12) devirli değil");
add("cebir", "devirli", 3, "$\\mathbb{Z}_{24}$ içinde mertebesi 8 olan bütün elemanları bul.", "Find all elements of order 8 in $\\mathbb{Z}_{24}$.", "Z_24", "φ(8) = 4 ;; ord(3) = 24/3 = 8 ;; 8. mertebeden elemanlar: 3, 9, 15, 21");

add("cebir", "koset", 1, "$\\mathbb{Z}_{12}$ içinde $H=\\langle 4\\rangle$ ün bütün kosetlerini yaz.", "List all cosets of $H=\\langle 4\\rangle$ in $\\mathbb{Z}_{12}$.", "Z_12, H = <4>", "H = {0, 4, 8} ;; [Z_12 : H] = 12/3 = 4 ;; 1 + H = {1, 5, 9} ;; 2 + H = {2, 6, 10} ;; 3 + H = {3, 7, 11}");
add("cebir", "koset", 2, "$S_3$ içinde $H=\\{e,(1\\ 2)\\}$ için $(1\\ 3)H$ ve $H(1\\ 3)$ kosetlerini bul. Çarpımlar sağdan sola.", "In $S_3$ let $H=\\{e,(1\\ 2)\\}$. Find the cosets $(1\\ 3)H$ and $H(1\\ 3)$. Products go from right to left.", "S_3, H = {e, (1 2)}, sağdan sola", "(1 3)H = {(1 3), (1 2 3)} ;; H(1 3) = {(1 3), (1 3 2)} ;; H normal değil");
add("cebir", "koset", 2, "$U(9)$ içinde $H=\\langle 8\\rangle$ in kosetlerini bul.", "Find the cosets of $H=\\langle 8\\rangle$ in $U(9)$.", "U(9), H = <8>", "H = {1, 8} ;; [U(9) : H] = 6/2 = 3 ;; 2H = {2, 7} ;; 4H = {4, 5}");

add("cebir", "perm", 1, "$(1\\ 2\\ 3)(2\\ 4)$ çarpımını ayrık döngülerle yaz. Çarpımlar sağdan sola.", "Write $(1\\ 2\\ 3)(2\\ 4)$ in disjoint cycles. Products go from right to left.", "S_4 ;; (1 2 3)(2 4), sağdan sola", "(1 2 3)(2 4) = (1 2 4 3)");
add("cebir", "perm", 1, "$\\sigma=(1\\ 4\\ 2)(3\\ 5)$ için mertebeyi ve işareti bul.", "Find the order and the sign of $\\sigma=(1\\ 4\\ 2)(3\\ 5)$.", "S_5, σ = (1 4 2)(3 5)", "ord(σ) = ekok(3,2) = 6 ;; sgn(σ) = 1·(-1) = -1 ;; σ tek permütasyon");
add("cebir", "perm", 2, "$\\sigma=(1\\ 2\\ 3\\ 4\\ 5)$ için $\\sigma^2$, $\\sigma^{-1}$ ve $\\sigma^{12}$ yi bul.", "Find $\\sigma^2$, $\\sigma^{-1}$ and $\\sigma^{12}$ for $\\sigma=(1\\ 2\\ 3\\ 4\\ 5)$.", "S_5, σ = (1 2 3 4 5)", "σ^2 = (1 3 5 2 4) ;; σ^{-1} = (1 5 4 3 2) ;; ord(σ) = 5 ;; σ^12 = σ^2 = (1 3 5 2 4)");
add("cebir", "perm", 3, "$(1\\ 2)(1\\ 3)(1\\ 4)$ çarpımını tek döngü olarak yaz ve çift mi tek mi söyle. Çarpımlar sağdan sola.", "Write $(1\\ 2)(1\\ 3)(1\\ 4)$ as one cycle and say whether it is even or odd. Products go from right to left.", "S_4 ;; (1 2)(1 3)(1 4), sağdan sola", "(1 3)(1 4) = (1 4 3) ;; (1 2)(1 4 3) = (1 4 3 2) ;; (1 4 3 2) tek permütasyon");

add("cebir", "hom", 1, "$f:\\mathbb{Z}_{12}\\to\\mathbb{Z}_4$, $f(x)=x \\bmod 4$ dönüşümünün çekirdeğini bul.", "Find the kernel of $f:\\mathbb{Z}_{12}\\to\\mathbb{Z}_4$, $f(x)=x \\bmod 4$.", "f: Z_12 -> Z_4, f(x) = x mod 4", "f(x+y) = f(x) + f(y) ;; ker f = {0, 4, 8} ;; |ker f| = 3 ;; f birebir değil ;; Z_12/ker f ≅ Z_4");
add("cebir", "hom", 1, "$f:\\mathbb{Z}_6\\to\\mathbb{Z}_6$, $f(x)=x+1$ homomorfizma mıdır?", "Is $f:\\mathbb{Z}_6\\to\\mathbb{Z}_6$, $f(x)=x+1$ a homomorphism?", "f: Z_6 -> Z_6, f(x) = x + 1", "f(0) = 1 ;; f(1) + f(1) = 2 + 2 = 4 ;; f(1+1) = f(2) = 3 ;; f homomorfizma değil");
add("cebir", "hom", 2, "$f:\\mathbb{Z}_{10}\\to\\mathbb{Z}_{10}$, $f(x)=4x$ için çekirdeği ve görüntüyü bul.", "Find the kernel and the image of $f:\\mathbb{Z}_{10}\\to\\mathbb{Z}_{10}$, $f(x)=4x$.", "f: Z_10 -> Z_10, f(x) = 4x", "ker f = {0, 5} ;; im f = {0, 2, 4, 6, 8} ;; |ker f| · |im f| = 2·5 = 10 ;; f örten değil");
add("cebir", "hom", 3, "$f:\\mathbb{Z}_4\\to\\mathbb{Z}_8$, $f(x)=3x$ iyi tanımlı bir homomorfizma mıdır? Temsilci olarak 0, 1, 2, 3 al.", "Is $f:\\mathbb{Z}_4\\to\\mathbb{Z}_8$, $f(x)=3x$ a homomorphism? Use 0, 1, 2, 3 as representatives.", "f: Z_4 -> Z_8, f(x) = 3x", "f(1) + f(3) = 3 + 9 = 4 ;; f(1+3) = f(0) = 0 ;; f homomorfizma değil");

add("cebir", "bolum", 1, "$\\mathbb{Z}_{12}/\\langle 4\\rangle$ hangi bilinen gruba izomorftur?", "To which well-known group is $\\mathbb{Z}_{12}/\\langle 4\\rangle$ isomorphic?", "Z_12, H = <4>", "|Z_12/H| = 12/3 = 4 ;; ord(1 + H) = 4 ;; Z_12/H devirli ;; Z_12/H ≅ Z_4");
add("cebir", "bolum", 2, "$\\mathbb{Z}_2\\times\\mathbb{Z}_4$ ile $\\mathbb{Z}_8$ izomorf mudur?", "Are $\\mathbb{Z}_2\\times\\mathbb{Z}_4$ and $\\mathbb{Z}_8$ isomorphic?", "G = Z_2 × Z_4", "|G| = 2·4 = 8 ;; ord((1,1)) = ekok(2,4) = 4 ;; G devirli değil ;; Z_8 devirli");
add("cebir", "bolum", 2, "$A_3$ ün $S_3$ içinde normal olduğunu göster ve bölüm grubunu bul.", "Show that $A_3$ is normal in $S_3$ and find the quotient.", "S_3", "A_3 = {e, (1 2 3), (1 3 2)} ;; [S_3 : A_3] = 6/3 = 2 ;; A_3 ⊲ S_3 ;; S_3/A_3 ≅ Z_2");
add("cebir", "bolum", 2, "$\\mathbb{Z}_{12}$ de $4x=8$ denklemini çöz.", "Solve $4x=8$ in $\\mathbb{Z}_{12}$.", "Z_12, 4x = 8", "x ≡ 2 (mod 3) ;; x = 2, 5, 8, 11");
add("cebir", "bolum", 3, "$D_4$ te $H=\\{e, s\\}$ normal midir?", "Is $H=\\{e, s\\}$ normal in $D_4$?", "D_4, H = {e, s}", "H alt grup ;; r s r^{-1} = r^2 s ;; r^2 s ∉ H ;; H normal değil");

export const COURSE_QUESTIONS = list;

/** What the engine gets: the problem in front, hidden from the page, and what is known about set-ups. */
export function courseCall(q: CourseQuestion, solution: string[]): Call {
  const course = COURSES[q.course].engine;
  const read = (lines: string[]): ParsedLine[] => parseLines(lines, course);
  return { lines: read([...q.given, ...solution]), hidden: q.given.length, model: !!q.story, traps: read((q.traps ?? []).map((t) => t.line)), also: read(q.also ?? []) };
}
