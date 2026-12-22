// Turns the engine's answer into sentences. $...$ is maths.

import { KINDS } from "./kinds.ts";
import type { Lang } from "./kinds.ts";
import type { Node, ParseErrorCode, Statement } from "./math/ast.ts";
import { relToLatex, statementToLatex, symbol, toLatex } from "./math/latex.ts";

export type At = { name: string; value: string }[];
type Side = { values?: (string | null)[]; undefined?: string; part?: Node; rel?: { e: Node[]; o: "="[] } };
export type Proof = {
  type: string; at?: At; left?: string; right?: string; part?: Node | null; why?: string; derivative?: Node; sides?: boolean;
  before?: Side | string[] | number | null; after?: Side | number; row?: number; col?: number; expected?: string[]; got?: string[] | string;
  sums?: [number, string][]; u?: string; x?: string; body?: Node; slope?: Node; vector?: string[]; value?: string; augmented?: boolean; a?: string; b?: string; c?: string;
};
/** lo, hi (null: no end), closed at lo, closed at hi */
export type Range = [number | null, number | null, boolean, boolean];
export type Graph = {
  kind: "two" | "shifted" | "limit" | "area" | "equation" | "ranges"; good?: Range[]; gotten?: Range[]; of?: "value" | "derivative" | "answer"; x: string; a: Node; b?: Node; at?: number | null; others?: Record<string, string>;
  roots?: number[]; got?: number[] | number | null; to?: number | null; far?: number; dir?: number; value?: number | null; lo?: number | null; hi?: number | null; endless?: boolean;
  other?: { x: string; a: Node; lo: number; hi: number };
};
export type Verdict = {
  status: "given" | "right" | "wrong" | "unsure" | "skipped"; code: string; notes?: string[]; points?: number;
  proof?: Proof; kind?: string; fix?: Node; fix_line?: Statement; factor_tree?: Node; factor?: string; sides?: string[]; name?: string; graph?: Graph; segment?: number;
  bounds?: { u: string; x: string; body: Node; lo: [Node, Node]; hi: [Node, Node] };
};

export const WORDS: Record<Lang, { or: string; none: string }> = { tr: { or: "veya", none: "çözüm yok" }, en: { or: "or", none: "no solution" } };
const local = (s: string, lang: Lang): string => (lang === "en" ? s.replaceAll("\\text{yok}", "\\text{does not exist}").replaceAll("\\text{yakınsak}", "\\text{converges}") : s);
const point = (at: At): string => at.map((q) => `$${symbol(q.name)}=${q.value}$`).join(", ");
const pick = (lang: Lang, tr: string, en: string): string => (lang === "tr" ? tr : en);

export function lineLatex(stmt: Statement, lang: Lang): string {
  return local(statementToLatex("", stmt, WORDS[lang]), lang);
}

const UNDEFINED: Record<string, [string, string]> = {
  zero: ["payda sıfır olur", "a denominator is zero"], log: ["logaritmanın içi pozitif olmaz", "the inside of a logarithm is not positive"],
  root: ["kökün içi negatif olur", "the inside of a root is negative"], arc: ["ters fonksiyonun tanım kümesinin dışına çıkılır", "the value is outside the domain of the inverse function"],
};
const why = (w: string | undefined, lang: Lang): string => (UNDEFINED[w ?? ""] ?? ["ifade tanımsız olur", "the expression is undefined"])[lang === "tr" ? 0 : 1];

/** The proof, one short sentence per item. */
export function proofSentences(v: Verdict, prevNumber: number, lang: Lang): string[] {
  const p = v.proof;
  if (!p) return [];
  const t = (tr: string, en: string): string => local(pick(lang, tr, en), lang);
  const at = p.at?.length ? point(p.at) : "";
  const sideText = (s: Side | undefined, name: string): string | null => {
    if (!s) return null;
    if (s.undefined) return t(`${name}: ${why(s.undefined, lang)}, ifade tanımsız.`, `${name}: ${why(s.undefined, lang)}, so it is undefined.`);
    if (s.rel && s.values && s.values.every((q) => q !== null)) return t(`${name}: $${relToLatex(s.rel)}$ için $${s.values[0]}$ ile $${s.values[1]}$ çıkıyor.`, `${name}: $${relToLatex(s.rel)}$ gives $${s.values[0]}$ and $${s.values[1]}$.`);
    if (s.values?.length === 2 && s.values.every((q) => q !== null)) {
      return s.values[0] === s.values[1]
        ? t(`${name}: iki taraf da $${s.values[0]}$.`, `${name}: both sides are $${s.values[0]}$.`)
        : t(`${name}: sol taraf $${s.values[0]}$, sağ taraf $${s.values[1]}$.`, `${name}: left side $${s.values[0]}$, right side $${s.values[1]}$.`);
    }
    return null;
  };
  if (v.bounds) {
    const { u, x, body, lo, hi } = v.bounds;
    const one = (q: [Node, Node]): string => t(`$${symbol(x)}=${toLatex(q[0])}$ olunca $${symbol(u)}=${toLatex(q[1])}$`, `when $${symbol(x)}=${toLatex(q[0])}$, $${symbol(u)}=${toLatex(q[1])}$`);
    return [t(`$${symbol(u)}=${toLatex(body)}$ dedin. O zaman ${one(lo)}, ${one(hi)} olur.`, `You set $${symbol(u)}=${toLatex(body)}$. Then ${one(lo)}, and ${one(hi)}.`),
      t("Bu satırdaki sınırlar hâlâ eski değişkenin sınırları.", "The bounds in this line still belong to the old variable.")];
  }
  const kept = (xs: (string | null)[]): string[] => xs.filter((x): x is string => !!x);
  switch (p.type) {
    case "values":
      if (p.sides) return [t(`${at} noktasında bu satırın sol tarafı $${p.left}$, sağ tarafı $${p.right}$.`, `At ${at} the left side of this line is $${p.left}$ and the right side is $${p.right}$.`)];
      if (v.sides) return [t(`Soldan yaklaşınca $${v.sides[0]}$, sağdan yaklaşınca $${v.sides[1]}$. İkisi farklı, limit yok.`, `From the left it is $${v.sides[0]}$, from the right $${v.sides[1]}$. They differ, so the limit does not exist.`)];
      return at
        ? [t(`${at} koy: önceki satır $${p.left}$, bu satır $${p.right}$.`, `Put ${at}: the previous line gives $${p.left}$, this line $${p.right}$.`)]
        : [t(`Önceki satırın değeri $${p.left}$, bu satırın değeri $${p.right}$.`, `The previous line is worth $${p.left}$, this line $${p.right}$.`)];
    case "series": {
      const sums = (p.sums ?? []).map(([m, s]) => t(`ilk ${m} terim: $${s}$`, `first ${m} terms: $${s}$`)).join(", ");
      return [t(`Terimleri topla: ${sums}.`, `Add up the terms: ${sums}.`), t("Toplam bir sayıya yerleşmiyor.", "The sum never settles on a number.")];
    }
    case "differential":
      return [t(`$${symbol(p.u!)}=${toLatex(p.body!)}$ ifadesinin türevi $${toLatex(p.slope!)}$.`, `The derivative of $${symbol(p.u!)}=${toLatex(p.body!)}$ is $${toLatex(p.slope!)}$.`),
        t(`Bu satırdaki çarpan $x$ yerine ${at.split(",")[0]} koyunca farklı çıkıyor: $${p.left}$ yerine $${p.right}$.`, `With ${at.split(",")[0]} the factor in this line differs: $${p.right}$ instead of $${p.left}$.`).replace("$x$ yerine ", "")];
    case "derivative":
      return [t("Bir integral sonucunu türevini alarak sınarsın.", "You test an integral by differentiating the answer."),
        at ? t(`${at} koy: integralin içi $${p.left}$, bu satırın türevi $${p.right}$.`, `Put ${at}: the integrand is $${p.left}$, the derivative of this line is $${p.right}$.`)
          : t(`İntegralin içi $${p.left}$, bu satırın türevi $${p.right}$.`, `The integrand is $${p.left}$, the derivative of this line is $${p.right}$.`)];
    case "domain": {
      const part = p.part ? `$${toLatex(p.part)}$` : "";
      return [t(`${at} koy: önceki satır $${p.left}$ verir.`, `Put ${at}: the previous line gives $${p.left}$.`),
        t(`Bu satır orada tanımsız: ${why(p.why, lang)}${part ? ` (${part})` : ""}.`, `This line is undefined there: ${why(p.why, lang)}${part ? ` (${part})` : ""}.`)];
    }
    case "constant":
      return [t("Bu satırın sonuna 1 eklesen de türevi aynı kalır; yani başka çözümler de var.", "Add 1 to this line and its derivative stays the same, so there are other solutions too.")];
    case "entry":
      return [t(`${p.row}. satır, ${p.col}. sütundaki eleman $${p.left}$ olmalı, burada $${p.right}$ yazıyor.`, `The entry in row ${p.row}, column ${p.col} should be $${p.left}$; here it is $${p.right}$.`) + (at ? ` (${at})` : "")];
    case "shape":
      return [p.left ? t(`Sonuç $${p.left}$ boyutunda olmalı, bu matris $${p.right}$.`, `The result should be $${p.left}$, this matrix is $${p.right}$.`) : t("Bu işlem bu boyutlarla yapılamaz.", "This operation can't be done with these sizes.")];
    case "row":
      return [t(`${p.row}. satır işlemden sonra $(${p.expected!.join(",\\;")})$ olur, burada $(${(p.got as string[]).join(",\\;")})$ yazıyor.`, `After the operation row ${p.row} is $(${p.expected!.join(",\\;")})$; here it is $(${(p.got as string[]).join(",\\;")})$.`)];
    case "row_vector":
      return [t(`$(${p.vector!.join(",\\;")})$ vektörünü önceki matrisin her satırıyla çarp: hep $0$ çıkar.`, `Multiply $(${p.vector!.join(",\\;")})$ with every row of the previous matrix: always $0$.`),
        t(`Bu matrisin ${p.row}. satırıyla çarpınca $${p.value}$ çıkıyor. Satır işlemleri bunu değiştiremez.`, `With row ${p.row} of this matrix it is $${p.value}$. Row operations can't change that.`)];
    case "row_rank":
      return [t(`Önceki matriste ${p.before} bağımsız satır var, burada ${p.after} kalmış.`, `The previous matrix has ${p.before} independent rows, here only ${p.after} are left.`)];
    case "discriminant":
      return [t(`$a=${p.a}$, $b=${p.b}$, $c=${p.c}$ için $b^2-4ac=${p.value}$, burada $${p.got as string}$ yazıyor.`, `With $a=${p.a}$, $b=${p.b}$, $c=${p.c}$ we get $b^2-4ac=${p.value}$; here it says $${p.got as string}$.`)];
    case "lost":
      return kept([t(`${at} sorunun çözümü ama bu satırı sağlamıyor.`, `${at} solves the problem but not this line.`),
        sideText(p.before as Side, t("Soruda", "In the problem")), sideText(p.after as Side, t("Bu satırda", "In this line"))]);
    case "added":
      return kept([t(`${at} bu satırı sağlıyor ama sorunun çözümü değil.`, `${at} satisfies this line but does not solve the problem.`), sideText(p.before as Side, t("Yerine koyunca", "Substituting"))]);
    default: return [];
  }
}

export function kindText(v: Verdict, lang: Lang): { name: string; hint: string } | null {
  const k = v.kind ? KINDS[v.kind] : undefined;
  if (!k) return null;
  let [name, hint] = k[lang];
  if (v.kind === "divided_by_zero" && v.factor_tree) {
    const f = toLatex(v.factor_tree);
    name = pick(lang, `Sıfır olabilen $${f}$ ifadesine bölünmüş`, `Both sides were divided by $${f}$, which can be zero`);
    hint = pick(lang, `$${f}=0$ olduğunda ne olur? Bölmek yerine $${f}$ parantezine al.`, `What if $${f}=0$? Factor $${f}$ out instead of dividing.`);
  }
  return { name, hint };
}

export function fixLatex(v: Verdict, lead: string | null, lang: Lang): string | null {
  if (v.fix_line) return lineLatex(v.fix_line, lang);
  if (v.fix) return (lead === "=" ? "= " : "") + local(toLatex(v.fix), lang);
  return null;
}

const NOTES: Record<string, [string, string]> = {
  squared: ["Kare almak kök ekleyebilir. Bulduğun değerleri sonunda ilk denklemde dene.", "Squaring can add roots. Try your values in the first equation at the end."],
  multiplied: ["Bir ifadeyle çarpmak kök ekleyebilir. Sonunda ilk denklemde dene.", "Multiplying by an expression can add roots. Check in the first equation at the end."],
  domain: ["Bu satır, sorunun tanımsız olduğu değerleri de kabul ediyor. Sonunda tanım kümesine bak.", "This line also accepts values where the problem is undefined. Check the domain at the end."],
  discarded: ["Sahte kökü elemişsin, iyi.", "You removed the false root. Good."],
  extends: ["Sadeleşince tanım kümesi genişledi. Baştaki kısıtı aklında tut.", "The domain grew after simplifying. Keep the original restriction in mind."],
  parameter: ["Bölünen harfin sıfır olmadığı varsayıldı.", "This assumes that the letter you divide by is not zero."],
  constant_later: ["İntegral sabitini burada da yazmak iyi olur.", "It would be good to write the constant here too."],
  and_or: ["Burada “ve” değil “veya” olmalı: bilinmeyen iki değeri aynı anda alamaz. Kökler doğru.", "This should say “or”, not “and”: the unknown can't have two values at once. The roots are right."],
  case: ["Bu satır tek bir durumu ele alıyor; öbür durum başka satırda.", "This line treats one case; the other case is on another line."],
};
export function noteText(v: Verdict, lang: Lang): string[] {
  return (v.notes ?? []).map((n) => NOTES[n]?.[lang === "tr" ? 0 : 1]).filter((x): x is string => !!x);
}

const UNSURE: Record<string, [string, string]> = {
  ambiguous: ["Bu satır iki türlü okunabiliyor ve birinde doğru. Parantez ekle, örneğin $1/(2x)$.", "This line can be read in two ways and is right in one of them. Add brackets, for example $1/(2x)$."],
  system_lines: ["Bunu sistemin ikinci denklemi saydım. Denklemleri tek satırda noktalı virgülle yazarsan her adıma bakabilirim.", "I took this as another equation of the system. Write the equations on one line with semicolons and I can check every step."],
  log_split: ["Bu açılım yalnız iki parça da pozitifken geçerli. Soruda böyle bir koşul varsa en üste yaz, örneğin $x>1$.", "This split only holds while both parts are positive. If the problem says so, write it at the top, for example $x>1$."],
  period: ["Bu değerler doğru, ama aralık yazmadığın için başka çözümler de var. En üste $0\\le x<2\\pi$ yaz ya da $+2\\pi k$ ekle.", "These values are right, but without a range there are more solutions. Write $0\\le x<2\\pi$ at the top or add $+2\\pi k$."],
  side: ["Bu satır tanımın devamı mı, yoksa ana çözümün mü, anlayamadım. Hangisiyse sol tarafını da yaz.", "I can't tell whether this goes on from the definition or from the main solution. Write the left side as well."],
  after_gap: ["Bir önceki satırı okuyamadığım için bu işlemi denetleyemedim. Buradan devam ediyorum.", "I couldn't read the line before, so I can't check this operation. I go on from here."],
  rounded: ["Yuvarlanmış bir sayı gibi görünüyor. Kesir ya da kök olarak yazarsan kesin bakarım.", "This looks like a rounded number. Write it as a fraction or a root and I can check exactly."],
  log_base: ["$\\log$ için taban belli değil: 10 ise yanlış, $e$ ise doğru. $\\ln$ ya da $\\log_{10}$ yaz.", "The base of $\\log$ isn't clear: wrong for 10, right for $e$. Write $\\ln$ or $\\log_{10}$."],
  degrees: ["Açı derece ise doğru. Ben radyan okuyorum; $30$ yerine $\\pi/6$ yaz.", "Right if the angle is in degrees. I read radians; write $\\pi/6$ instead of $30$."],
  indeterminate: ["$\\frac00$ gibi bir belirsizlik bir değer değildir, bu satıra karar veremem.", "An indeterminate form such as $\\frac00$ is not a value, so I can't judge this line."],
  limit_sign_missing: ["$\\lim$ işareti düşmüş. Limit alınana kadar her satırda yaz.", "The $\\lim$ sign is gone. Keep it on every line until you take the limit."],
  bounds_missing: ["Sınırlar düşmüş görünüyor. $[F]_a^b$ biçiminde yaz.", "The bounds seem to be missing. Write it as $[F]_a^b$."],
  new_symbol: ["Bu satırda ne olduğunu bilmediğim bir harf var. Önce tanımla, örneğin $u=x^2$.", "There is a letter here that I don't know. Define it first, for example $u=x^2$."],
  coincidence: ["Değer tutuyor ama köşeli parantezin içi integralin ters türevi değil. Rastlantı olabilir.", "The value matches, but the bracket isn't an antiderivative of the integrand. It may be luck."],
  claim_or_question: ["Bu bir sonuç mu, yoksa çözmek istediğin bir denklem mi, anlayamadım.", "I can't tell whether this is a result or an equation you want to solve."],
  unrelated: ["Bu satırı öncekilere bağlayamadım.", "I couldn't connect this line to the ones before it."],
  inequality: ["İki bilinmeyenli eşitsizlikler henüz kapsamda değil.", "Inequalities with two unknowns are not covered yet."],
  complex: ["Karmaşık sayılar henüz kapsamda değil.", "Complex numbers are not covered yet."],
  row_which: ["Bu matris satır işlemleriyle elde edilebilir ama hangi işlemi yaptığını göremedim. Yazarsan bakarım: $R_2 \\to R_2-3R_1$.", "This matrix can be reached by row operations, but I can't see which one you used. Write it and I will check: $R_2 \\to R_2-3R_1$."],
  row_lost: ["Bu işlem satırın kendisini hiç kullanmıyor, bilgi kaybolur. İşlemi yeniden yaz.", "This operation doesn't use the row itself, so information is lost. Rewrite the operation."],
  row_operation: ["Satır işlemini okuyamadım. Şöyle yaz: $R_2 \\to R_2-3R_1$.", "I couldn't read the row operation. Write it like this: $R_2 \\to R_2-3R_1$."],
  row_symbols: ["Harf içeren matrislerde satır işlemlerine henüz bakamıyorum.", "I can't check row operations on matrices with letters yet."],
  row_no_matrix: ["Bu satır işlemini uygulayacağım bir matris bulamadım.", "I couldn't find a matrix to apply this row operation to."],
  implicit: ["Kapalı türevde bu satıra karar veremedim.", "I couldn't decide about this line of the implicit derivative."],
  one_way: ["Bu adım yeni çözüm getiriyor ama nasıl geldiğini göremedim. Ara adımı yaz.", "This step brings in new solutions, but I can't see how. Write the step in between."],
  shape: ["Matris boyutları ya da sayı ile matris karışmış görünüyor.", "The matrix sizes, or a number and a matrix, seem to be mixed up."],
  time: ["Bu satır süre sınırına takıldı. Adımı ikiye bölmek yardımcı olabilir.", "This line ran into the time limit. Splitting the step may help."],
  expression_in_equation: ["Denklem çözerken bir ifade geldi. Eşitliğiyle birlikte yaz.", "This is an expression in the middle of an equation. Write it with its equals sign."],
  mixed: ["Bu satırda denklem ve ifade karışmış. Ayrı satırlara böl.", "This line mixes an equation and an expression. Split it into two lines."],
};
export function unsureText(v: Verdict, lang: Lang): string {
  const m = UNSURE[v.code] ?? ["Bu adımı ne doğrulayabildim ne çürütebildim. Araya bir adım yazmak yardımcı olabilir.", "I could neither confirm nor refute this step. Writing a step in between may help."];
  return m[lang === "tr" ? 0 : 1];
}

const PARSE: Record<ParseErrorCode, [string, string]> = {
  empty: ["Satır boş.", "The line is empty."], too_long: ["Satır çok uzun.", "The line is too long."],
  too_deep: ["Çok fazla iç içe parantez var.", "There are too many nested brackets."], too_big: ["Bu ifade benim için çok büyük.", "This expression is too big for me."],
  bad_number: ["Sayı çok uzun.", "The number is too long."], unknown_symbol: ["Tanımadığım bir işaret var", "There is a sign I don't know"],
  unknown_word: ["Tanımadığım bir sözcük var", "There is a word I don't know"], unexpected: ["Beklemediğim bir işaret var", "I didn't expect this"],
  unclosed: ["Kapanmamış bir parantez var.", "A bracket is not closed."], missing_dx: ["İntegralde $dx$ eksik.", "The integral needs $dx$."],
  missing_operand: ["İşaretin yanında bir şey eksik.", "Something is missing next to a sign."], bad_matrix: ["Matrisin satırları aynı uzunlukta olmalı.", "The rows of the matrix must have the same length."],
  unsupported: ["Bu yazım henüz kapsamda değil", "This notation is not covered yet"],
};
export function parseText(code: ParseErrorCode, detail: string, lang: Lang): string {
  const m = PARSE[code][lang === "tr" ? 0 : 1];
  return /[.$]$/.test(m) ? m : `${m}${detail ? `: ${detail}` : ""}.`;
}
