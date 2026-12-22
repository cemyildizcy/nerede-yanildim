// Guided proofs. A step may be written as soon as the steps it `needs` are on the page, so every correct order is accepted.
// The texts are my own. tests/unit/proofs.test.ts checks the graphs.
import type { CourseId } from "./courses.ts";
import type { Lang } from "./kinds.ts";

type Words = Record<Lang, string>;
export type Step = {
  id: string; text: Words; needs: string[];
  /** which reason allows this step; the first one is right, the page shuffles them */
  why?: Record<Lang, [string, string, string]>;
};
export type Proof = {
  id: string; course: CourseId; name: Words; claim: Words; steps: Step[];
  /** a card that doesn't belong here, and why */
  stray: { text: Words; no: Words };
  /** a proof with one bad step */
  flawed: { claim: Words; lines: Words[]; bad: number; why: Words };
};

const s = (id: string, needs: string, tr: string, en: string, why?: [string[], string[]]): Step => ({
  id, needs: needs ? needs.split(" ") : [], text: { tr, en }, ...(why ? { why: { tr: why[0] as [string, string, string], en: why[1] as [string, string, string] } } : {}),
});

export const PROOFS: Proof[] = [
  {
    id: "sureklilik", course: "analiz3",
    name: { tr: "Türevli eğri süreklidir", en: "Differentiable means continuous" },
    claim: { tr: "$r$ eğrisi $a$ da türevliyse, $a$ da süreklidir.", en: "If the curve $r$ is differentiable at $a$, it is continuous at $a$." },
    steps: [
      s("write", "", "$t\\ne a$ için $r(t)-r(a)=\\frac{r(t)-r(a)}{t-a}\\,(t-a)$ yaz.", "For $t\\ne a$ write $r(t)-r(a)=\\frac{r(t)-r(a)}{t-a}\\,(t-a)$.",
        [["$t-a$ sıfır olmadığı için bölüp çarpabiliriz.", "$r$ sürekli olduğu için.", "Türevin tanımı bu."], ["$t-a$ is not zero, so we may divide and multiply by it.", "Because $r$ is continuous.", "That is the definition of the derivative."]]),
      s("quotient", "", "$t\\to a$ iken $\\frac{r(t)-r(a)}{t-a}\\to r'(a)$.", "As $t\\to a$, $\\frac{r(t)-r(a)}{t-a}\\to r'(a)$.",
        [["$r$ nin $a$ da türevli olduğu verildi.", "Pay sıfıra gidiyor.", "Payda sıfıra gidiyor."], ["$r$ is given to be differentiable at $a$.", "The numerator goes to zero.", "The denominator goes to zero."]]),
      s("small", "", "$t\\to a$ iken $t-a\\to 0$.", "As $t\\to a$, $t-a\\to 0$."),
      s("product", "write quotient small", "Öyleyse $\\lim_{t\\to a}\\left(r(t)-r(a)\\right)=r'(a)\\cdot 0=0$.", "So $\\lim_{t\\to a}\\left(r(t)-r(a)\\right)=r'(a)\\cdot 0=0$.",
        [["İki limit de var; çarpımın limiti limitlerin çarpımıdır.", "Sıfırla çarpılan her ifade sıfıra gider.", "$r(a)=0$ olduğu için."], ["Both limits exist, and the limit of a product is the product of the limits.", "Anything multiplied by zero goes to zero.", "Because $r(a)=0$."]]),
      s("end", "product", "Yani $\\lim_{t\\to a}r(t)=r(a)$. Süreklilik tam olarak bu.", "Hence $\\lim_{t\\to a}r(t)=r(a)$, which is exactly continuity."),
    ],
    stray: { text: { tr: "$r$ sürekli olduğundan $r(t)\\to r(a)$.", en: "Since $r$ is continuous, $r(t)\\to r(a)$." }, no: { tr: "Bunu göstermeye çalışıyoruz. Göstereceğin şeyi ispatta kullanamazsın.", en: "That is what we want to show. You can't use it in its own proof." } },
    flawed: {
      claim: { tr: "“$r$ sürekliyse türevlidir.”", en: "“If $r$ is continuous, it is differentiable.”" },
      lines: [
        { tr: "$r$, $a$ da sürekli: $t\\to a$ iken $r(t)\\to r(a)$.", en: "$r$ is continuous at $a$: $r(t)\\to r(a)$ as $t\\to a$." }, { tr: "Demek ki $r(t)-r(a)\\to 0$.", en: "So $r(t)-r(a)\\to 0$." },
        { tr: "Pay sıfıra gittiği için $\\frac{r(t)-r(a)}{t-a}$ nın limiti vardır.", en: "The numerator goes to zero, so $\\frac{r(t)-r(a)}{t-a}$ has a limit." }, { tr: "Öyleyse $r$, $a$ da türevlidir.", en: "Hence $r$ is differentiable at $a$." },
      ],
      bad: 2, why: { tr: "Payda da sıfıra gidiyor; $\\frac00$ belirsizliğinin limiti olmayabilir. $r(t)=(t,|t|)$ sıfırda sürekli ama türevli değil.", en: "The denominator goes to zero as well, and $\\frac00$ need not have a limit. $r(t)=(t,|t|)$ is continuous at zero but not differentiable." },
    },
  },
  {
    id: "teget", course: "analiz3",
    name: { tr: "$T$ kendi türevine diktir", en: "$T$ is perpendicular to its derivative" },
    claim: { tr: "Her $t$ için $|T(t)|=1$ ise $T(t)\\perp T'(t)$.", en: "If $|T(t)|=1$ for every $t$, then $T(t)\\perp T'(t)$." },
    steps: [
      s("one", "", "$T(t)\\cdot T(t)=|T(t)|^2=1$.", "$T(t)\\cdot T(t)=|T(t)|^2=1$.",
        [["Bir vektörün kendisiyle iç çarpımı boyunun karesidir.", "$T$ sabit bir vektördür.", "Dik vektörlerin iç çarpımı 1 dir."], ["The dot product of a vector with itself is the square of its length.", "$T$ is a constant vector.", "Perpendicular vectors have dot product 1."]]),
      s("zero", "one", "İki yanın türevini al: $\\left(T\\cdot T\\right)'=0$.", "Differentiate both sides: $\\left(T\\cdot T\\right)'=0$.",
        [["Sağ taraf sabit, sabitin türevi sıfırdır.", "$T'=0$ olduğu için.", "$T\\cdot T=0$ olduğu için."], ["The right side is constant, and a constant has derivative zero.", "Because $T'=0$.", "Because $T\\cdot T=0$."]]),
      s("rule", "", "$\\left(T\\cdot T\\right)'=T'\\cdot T+T\\cdot T'=2\\,T\\cdot T'$.", "$\\left(T\\cdot T\\right)'=T'\\cdot T+T\\cdot T'=2\\,T\\cdot T'$.",
        [["İç çarpım için çarpım kuralı.", "Zincir kuralı, çünkü $T$ birim.", "Vektörel çarpımın türevi."], ["The product rule for the dot product.", "The chain rule, because $T$ is a unit vector.", "The derivative of the cross product."]]),
      s("both", "zero rule", "Öyleyse $2\\,T\\cdot T'=0$, yani $T\\cdot T'=0$.", "So $2\\,T\\cdot T'=0$, that is $T\\cdot T'=0$."),
      s("end", "both", "İç çarpım sıfır: $T(t)\\perp T'(t)$.", "The dot product is zero: $T(t)\\perp T'(t)$."),
    ],
    stray: { text: { tr: "Boyu 1 olduğundan $T$ sabit bir vektördür.", en: "Its length is 1, so $T$ is a constant vector." }, no: { tr: "Sabit olan yalnız boyu. Eğri dönerken $T$ nin yönü değişir.", en: "Only its length is constant. The direction of $T$ changes as the curve turns." } },
    flawed: {
      claim: { tr: "“$|T(t)|=1$ ise $T\\perp T'$.” Sonuç doğru, ispat değil.", en: "“If $|T(t)|=1$ then $T\\perp T'$.” The result is right, the proof is not." },
      lines: [
        { tr: "Her $t$ için $|T(t)|=1$.", en: "$|T(t)|=1$ for every $t$." }, { tr: "Sabit bir fonksiyonun türevi sıfırdır, yani $\\left(|T(t)|\\right)'=0$.", en: "A constant function has derivative zero, so $\\left(|T(t)|\\right)'=0$." },
        { tr: "Demek ki $T'(t)=0$.", en: "Therefore $T'(t)=0$." }, { tr: "Sıfır vektör her vektöre diktir, öyleyse $T\\perp T'$.", en: "The zero vector is perpendicular to everything, so $T\\perp T'$." },
      ],
      bad: 2, why: { tr: "Boyun türevi sıfır, vektörün türevi değil. Çemberde $T=(-\\sin t,\\cos t)$ için $T'=(-\\cos t,-\\sin t)$, sıfır değil.", en: "The derivative of the length is zero, not that of the vector. On a circle $T=(-\\sin t,\\cos t)$ has $T'=(-\\cos t,-\\sin t)$, which is not zero." },
    },
  },
  {
    id: "asal", course: "cebir",
    name: { tr: "Asal mertebeli grup devirlidir", en: "A group of prime order is cyclic" },
    claim: { tr: "$p$ asal ve $|G|=p$ ise $G$ devirlidir.", en: "If $p$ is prime and $|G|=p$, then $G$ is cyclic." },
    steps: [
      s("pick", "", "$p\\ge 2$ olduğu için $e$ den farklı bir $a\\in G$ seç.", "Since $p\\ge 2$, pick some $a\\in G$ with $a\\ne e$."),
      s("take", "pick", "$H=\\langle a\\rangle$ alt grubunu al.", "Take the subgroup $H=\\langle a\\rangle$."),
      s("divides", "take", "$|H|$, $p$ yi böler.", "$|H|$ divides $p$.",
        [["Lagrange teoremi: alt grubun mertebesi grubun mertebesini böler.", "$H$ devirli olduğu için.", "$a$ nın mertebesi asaldır."], ["Lagrange's theorem: the order of a subgroup divides the order of the group.", "Because $H$ is cyclic.", "The order of $a$ is prime."]]),
      s("prime", "divides", "Öyleyse $|H|=1$ ya da $|H|=p$.", "So $|H|=1$ or $|H|=p$.",
        [["$p$ asal, başka böleni yok.", "$H$ devirli, başka alt grubu yok.", "$G$ değişmeli."], ["$p$ is prime and has no other divisors.", "$H$ is cyclic and has no other subgroups.", "$G$ is abelian."]]),
      s("two", "pick take", "$e$ ile $a$ farklı ve ikisi de $H$ de: $|H|\\ge 2$.", "$e$ and $a$ are different and both in $H$: $|H|\\ge 2$."),
      s("all", "prime two", "Demek ki $|H|=p=|G|$, yani $H=G$.", "Therefore $|H|=p=|G|$, that is $H=G$."),
      s("end", "all", "$G=\\langle a\\rangle$: $G$ devirlidir.", "$G=\\langle a\\rangle$: $G$ is cyclic."),
    ],
    stray: { text: { tr: "Her $a\\in G$ için $\\langle a\\rangle=G$ dir.", en: "$\\langle a\\rangle=G$ for every $a\\in G$." }, no: { tr: "$a=e$ için doğru değil: $\\langle e\\rangle=\\{e\\}$.", en: "Not for $a=e$: $\\langle e\\rangle=\\{e\\}$." } },
    flawed: {
      claim: { tr: "“$|G|=4$ ise $G$ devirlidir.”", en: "“If $|G|=4$, then $G$ is cyclic.”" },
      lines: [
        { tr: "$e$ den farklı bir $a\\in G$ seç.", en: "Pick $a\\in G$ with $a\\ne e$." }, { tr: "Lagrange a göre $|\\langle a\\rangle|$, 4 ü böler.", en: "By Lagrange $|\\langle a\\rangle|$ divides 4." },
        { tr: "$a\\ne e$ olduğu için $|\\langle a\\rangle|=4$.", en: "Since $a\\ne e$, $|\\langle a\\rangle|=4$." }, { tr: "Öyleyse $G=\\langle a\\rangle$ devirlidir.", en: "So $G=\\langle a\\rangle$ is cyclic." },
      ],
      bad: 2, why: { tr: "4 asal değil: $|\\langle a\\rangle|=2$ de olabilir. $\\mathbb{Z}_2\\times\\mathbb{Z}_2$ de her elemanın mertebesi en çok 2.", en: "4 is not prime: $|\\langle a\\rangle|=2$ is possible. In $\\mathbb{Z}_2\\times\\mathbb{Z}_2$ no element has order above 2." },
    },
  },
  {
    id: "devirli", course: "cebir",
    name: { tr: "Devirli grubun alt grupları devirlidir", en: "Subgroups of cyclic groups are cyclic" },
    claim: { tr: "$G=\\langle a\\rangle$ ve $H\\le G$ ise $H$ devirlidir.", en: "If $G=\\langle a\\rangle$ and $H\\le G$, then $H$ is cyclic." },
    steps: [
      s("trivial", "", "$H=\\{e\\}$ ise $H=\\langle e\\rangle$. Bundan sonra $H\\ne\\{e\\}$ olsun.", "If $H=\\{e\\}$, then $H=\\langle e\\rangle$. From now on let $H\\ne\\{e\\}$."),
      s("least", "trivial", "$a^m\\in H$ olan en küçük $m>0$ sayısını al.", "Take the smallest $m>0$ with $a^m\\in H$.",
        [["$H$ de $a^k$ ile birlikte $a^{-k}$ da var; pozitif üsler boş değil ve en küçükleri var.", "$H$ sonlu olduğu için.", "$a\\in H$ olduğu için."], ["With $a^k$ also $a^{-k}$ is in $H$, so there are positive exponents, and one is the smallest.", "Because $H$ is finite.", "Because $a\\in H$."]]),
      s("divide", "least", "$a^n\\in H$ al ve $n=qm+r$, $0\\le r<m$ yaz.", "Take $a^n\\in H$ and write $n=qm+r$ with $0\\le r<m$.",
        [["Kalanlı bölme.", "$m$, $n$ yi böldüğü için.", "Lagrange teoremi."], ["Division with remainder.", "Because $m$ divides $n$.", "Lagrange's theorem."]]),
      s("inside", "divide", "$a^r=a^n\\left(a^m\\right)^{-q}\\in H$.", "$a^r=a^n\\left(a^m\\right)^{-q}\\in H$.",
        [["$H$ alt grup: çarpım ve ters $H$ de kalır.", "$r<m$ olduğu için.", "$G$ devirli olduğu için."], ["$H$ is a subgroup: products and inverses stay in $H$.", "Because $r<m$.", "Because $G$ is cyclic."]]),
      s("zero", "inside", "$r=0$ olmak zorunda; yoksa $r$, $m$ den küçük bir üs olurdu.", "$r$ must be $0$, otherwise $r$ would be a smaller exponent than $m$."),
      s("end", "zero", "Her $a^n\\in H$ için $a^n=\\left(a^m\\right)^q$: $H=\\langle a^m\\rangle$.", "So $a^n=\\left(a^m\\right)^q$ for every $a^n\\in H$: $H=\\langle a^m\\rangle$."),
    ],
    stray: { text: { tr: "$H$, $G$ nin alt grubu olduğundan $a\\in H$.", en: "Since $H$ is a subgroup of $G$, $a\\in H$." }, no: { tr: "O zaman $H=G$ olurdu. $\\mathbb{Z}_{12}$ de $\\langle 3\\rangle$, 1 i içermez.", en: "Then $H$ would be $G$. In $\\mathbb{Z}_{12}$, $\\langle 3\\rangle$ does not contain 1." } },
    flawed: {
      claim: { tr: "“Devirli grubun alt grubu devirlidir.” Sonuç doğru, ispat değil.", en: "“Subgroups of cyclic groups are cyclic.” The result is right, the proof is not." },
      lines: [
        { tr: "$H$ de $m>0$ olan bir $a^m$ al.", en: "Take some $a^m$ in $H$ with $m>0$." }, { tr: "$a^n\\in H$ için $n=qm+r$, $0\\le r<m$ yaz.", en: "For $a^n\\in H$ write $n=qm+r$ with $0\\le r<m$." }, { tr: "$a^r=a^n\\left(a^m\\right)^{-q}$ da $H$ dedir.", en: "$a^r=a^n\\left(a^m\\right)^{-q}$ is in $H$ too." },
        { tr: "$r<m$ olduğu için $r=0$.", en: "Since $r<m$, $r=0$." }, { tr: "Öyleyse $H=\\langle a^m\\rangle$.", en: "So $H=\\langle a^m\\rangle$." },
      ],
      bad: 3, why: { tr: "$r=0$ demek için $m$ nin en küçük pozitif üs olması gerekir; ilk satırda herhangi bir $m$ alındı.", en: "To get $r=0$, $m$ has to be the smallest positive exponent; the first line took any $m$." },
    },
  },
  {
    id: "lagrange", course: "cebir",
    name: { tr: "Lagrange teoremi", en: "Lagrange's theorem" },
    claim: { tr: "$G$ sonlu ve $H\\le G$ ise $|H|$, $|G|$ yi böler.", en: "If $G$ is finite and $H\\le G$, then $|H|$ divides $|G|$." },
    steps: [
      s("cosets", "", "$H$ nin sol kosetlerini al: $gH=\\{gh : h\\in H\\}$.", "Take the left cosets of $H$: $gH=\\{gh : h\\in H\\}$."),
      s("cover", "cosets", "Her $g\\in G$, $gH$ nin içindedir: kosetler $G$ yi örter.", "Every $g\\in G$ lies in $gH$: the cosets cover $G$.",
        [["$e\\in H$ olduğu için $g=ge\\in gH$.", "$G$ sonlu olduğu için.", "$gH$ bir alt grup olduğu için."], ["$e\\in H$, so $g=ge\\in gH$.", "Because $G$ is finite.", "Because $gH$ is a subgroup."]]),
      s("apart", "cosets", "İki koset ya eşittir ya da ortak elemanı yoktur.", "Two cosets are either equal or have nothing in common.",
        [["$ah_1=bh_2$ ise $a=bh_2h_1^{-1}\\in bH$, buradan $aH=bH$.", "Farklı $g$ ler farklı koset verir.", "$H$ normal olduğu için."], ["If $ah_1=bh_2$ then $a=bh_2h_1^{-1}\\in bH$, hence $aH=bH$.", "Different $g$ give different cosets.", "Because $H$ is normal."]]),
      s("size", "cosets", "Her koset $|H|$ elemanlıdır.", "Every coset has $|H|$ elements.",
        [["$h\\mapsto gh$ birebir ve örtendir; $gh_1=gh_2$ ise $h_1=h_2$.", "Her koset bir alt gruptur.", "$G$ değişmeli olduğu için."], ["$h\\mapsto gh$ is one-to-one and onto; $gh_1=gh_2$ gives $h_1=h_2$.", "Every coset is a subgroup.", "Because $G$ is abelian."]]),
      s("count", "cover apart size", "$k$ farklı koset varsa $|G|=k\\,|H|$.", "With $k$ different cosets, $|G|=k\\,|H|$."),
      s("end", "count", "Yani $|H|$, $|G|$ yi böler.", "So $|H|$ divides $|G|$."),
    ],
    stray: { text: { tr: "Her $gH$ koseti $G$ nin bir alt grubudur.", en: "Every coset $gH$ is a subgroup of $G$." }, no: { tr: "Yalnız $g\\in H$ iken. Öbür kosetlerde birim eleman yok.", en: "Only when $g\\in H$. The other cosets don't contain the identity." } },
    flawed: {
      claim: { tr: "“$A_4$ ün 6 elemanlı bir alt grubu vardır.”", en: "“$A_4$ has a subgroup with 6 elements.”" },
      lines: [
        { tr: "$|A_4|=12$ ve 6, 12 yi böler.", en: "$|A_4|=12$ and 6 divides 12." }, { tr: "Lagrange a göre alt grupların mertebesi 12 yi böler.", en: "By Lagrange the order of a subgroup divides 12." }, { tr: "Öyleyse her bölen için bir alt grup vardır, 6 için de.", en: "So there is a subgroup for every divisor, for 6 too." },
      ],
      bad: 2, why: { tr: "Teoremin tersi kullanılmış. Lagrange “alt grup varsa mertebesi böler” der, “her bölen için alt grup var” demez. $A_4$ ün 6 elemanlı alt grubu yoktur.", en: "This is the converse. Lagrange says the order of a subgroup divides, not that every divisor has a subgroup. $A_4$ has none with 6 elements." },
    },
  },
  {
    id: "cekirdek", course: "cebir",
    name: { tr: "Çekirdek normal alt gruptur", en: "The kernel is a normal subgroup" },
    claim: { tr: "$f:G\\to K$ homomorfizma ise $\\ker f$, $G$ nin normal alt grubudur.", en: "If $f:G\\to K$ is a homomorphism, $\\ker f$ is a normal subgroup of $G$." },
    steps: [
      s("unit", "", "$f(e)=e$, yani $e\\in\\ker f$.", "$f(e)=e$, so $e\\in\\ker f$."),
      s("closed", "", "$x,y\\in\\ker f$ ise $f\\left(xy^{-1}\\right)=f(x)f(y)^{-1}=e$.", "If $x,y\\in\\ker f$, then $f\\left(xy^{-1}\\right)=f(x)f(y)^{-1}=e$.",
        [["$f$ homomorfizma: çarpımı ve tersi korur.", "$f$ birebir olduğu için.", "$G$ değişmeli olduğu için."], ["$f$ is a homomorphism: it keeps products and inverses.", "Because $f$ is one-to-one.", "Because $G$ is abelian."]]),
      s("sub", "unit closed", "Öyleyse $\\ker f$ bir alt gruptur.", "So $\\ker f$ is a subgroup."),
      s("take", "", "$g\\in G$ ve $x\\in\\ker f$ al.", "Take $g\\in G$ and $x\\in\\ker f$."),
      s("image", "take", "$f\\left(gxg^{-1}\\right)=f(g)\\,f(x)\\,f(g)^{-1}$.", "$f\\left(gxg^{-1}\\right)=f(g)\\,f(x)\\,f(g)^{-1}$."),
      s("cancel", "image", "$f(x)=e$ olduğu için bu, $f(g)f(g)^{-1}=e$ dir.", "Since $f(x)=e$, this is $f(g)f(g)^{-1}=e$."),
      s("end", "sub cancel", "$gxg^{-1}\\in\\ker f$: $\\ker f$ normaldir.", "$gxg^{-1}\\in\\ker f$: the kernel is normal."),
    ],
    stray: { text: { tr: "$gxg^{-1}=x$ olduğu için $gxg^{-1}\\in\\ker f$.", en: "Since $gxg^{-1}=x$, $gxg^{-1}\\in\\ker f$." }, no: { tr: "Bu yalnız $g$ ile $x$ yer değiştirebiliyorsa doğru. $G$ nin değişmeli olduğu verilmedi.", en: "That holds only when $g$ and $x$ commute, and $G$ is not given to be abelian." } },
    flawed: {
      claim: { tr: "“$f:G\\to K$ homomorfizma ise $\\text{im}f$, $K$ da normaldir.”", en: "“If $f:G\\to K$ is a homomorphism, its image is normal in $K$.”" },
      lines: [
        { tr: "$y\\in\\text{im}f$ ve $k\\in K$ al; $y=f(x)$ olsun.", en: "Take $y$ in the image and $k\\in K$; let $y=f(x)$." }, { tr: "$k=f(g)$ olacak bir $g\\in G$ seç.", en: "Pick $g\\in G$ with $k=f(g)$." }, { tr: "$kyk^{-1}=f\\left(gxg^{-1}\\right)$.", en: "$kyk^{-1}=f\\left(gxg^{-1}\\right)$." }, { tr: "Öyleyse $kyk^{-1}\\in\\text{im}f$.", en: "So $kyk^{-1}$ is in the image." },
      ],
      bad: 1, why: { tr: "Böyle bir $g$ ancak $f$ örtense vardır. $\\mathbb{Z}_2\\to S_3$, $1\\mapsto(1\\ 2)$ dönüşümünün görüntüsü normal değildir.", en: "Such a $g$ exists only when $f$ is onto. The image of $\\mathbb{Z}_2\\to S_3$, $1\\mapsto(1\\ 2)$ is not normal." },
    },
  },
];

/** Steps that can be written now, given what is on the page. */
export const ready = (p: Proof, done: string[]): Step[] => p.steps.filter((q) => !done.includes(q.id) && q.needs.every((n) => done.includes(n)));
