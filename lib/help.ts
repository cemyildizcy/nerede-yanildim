import type { Lang } from "./kinds.ts";
type N = { right: number; alarm: number; wrong: number; found: number; missed: number };

const tr = {
  title: "Yardım", write: "Yazmak", writeLead: "Matematik klavyesi her satırda açılır, bir yazım kuralı bilmen gerekmez. Klavyeden hızlı yazmak istersen şunlar da çalışır:",
  spelling: [["Kuvvet, kesir, kök", "x^2   (x+1)/(x-1)   sqrt(x)"], ["Türev", "d/dx (x^2 sin x)   f'(x) = ..."], ["İntegral", "int x^2 dx   int_0^1 x dx   [x^2/2]_0^1"], ["Limit", "lim_(x->0) sin(x)/x"], ["Birden çok kök", "x = 2 veya x = 3   x = ±2"], ["Sistem", "x + y = 3; x - y = 1"], ["Matris", "[1, 2; 3, 4]   det([1, 2; 3, 4])"], ["Satır işlemi", "R2 -> R2 - 3R1 : [1, 2; 0, -2]"], ["Varsayım, en üste", "x > 0"]],
  paste: "LaTeX de yapıştırabilirsin. Birden çok satır yapıştırırsan her biri defterde kendi satırına geçer.",
  decide: "Karar nasıl veriliyor?", decideText: ["Yazdığın satırı önce kendi ayrıştırıcım çözümler, sonra sembolik bir hesap motoru onu önceki satırla karşılaştırır. Kararı bir yapay zekâ sohbet modeli vermez.", "Bir satıra yalnız elle sınayabileceğin bir kanıt varsa yanlış denir: iki satırın ayrıldığı bir değer ya da kaybolan bir çözüm.", "Hatanın adı yalnız bilinen bir hata senin satırını birebir verdiğinde söylenir. Emin olunamazsa “emin değilim” denir ve nedeni yazılır."],
  trust: "Ne kadar güvenilir?", numbers: (n: N): string => `${n.right} doğru ve ${n.wrong} hatalı adımla denendi. Doğru adımlardan ${n.alarm ? `${n.alarm} tanesine` : "hiçbirine"} yanlış demedi. Hataların ${n.found === n.wrong ? "hepsini" : `${n.found} tanesini`} buldu, ${n.missed ? `${n.missed} tanesine doğru dedi` : "hiçbirine doğru demedi; kalanlarda emin olmadığını söyledi"}.`,
  origin: "Adımların bir bölümünü, denetleyiciyi görmeden yazan yapay zekâ yardımcıları hazırladı. İlk bağımsız incelemede 375 doğru çözümün 40'ına haksız yere yanlış demişti; nedenleri düzeltildi ve o çözümler teste eklendi. Gerçek öğrencilerin defterleriyle henüz denenmedi. Haksız yere yanlış dediği bir satır görürsen lütfen yaz.",
  limits: "Neyi yapamaz?", limitsText: ["Karmaşık sayılar, çok katlı integraller, diferansiyel denklemler ve sözle yazılmış ispatlar yok.", "Fotoğraftan okuma yok.", "Çok ağır ifadelerde süre sınırına takılıp “emin değilim” diyebilir."],
  agents: "Yapay zekâ ajanları için", agentsText: "Aynı motor, kaynak kodunda bir Agent Skill ve küçük bir komut satırı aracı olarak da var. Ajan adımları verir, kanıtlı kararı JSON olarak alır.",
  privacy: "Gizlilik", privacyText: "Hesap tarayıcında yapılır, yazdıkların hiçbir yere gönderilmez. Hata defteri yalnız sen açarsan ve yalnız bu tarayıcıda tutulur; indirebilir ya da silebilirsin.",
  built: "SymPy, Pyodide, MathLive ve KaTeX ile yapıldı.", licences: "Lisanslar", contact: "Yazmak için:",
};
const en: typeof tr = {
  title: "Help", write: "Writing", writeLead: "The maths keyboard opens on every line, so there is no syntax to learn. If you prefer typing, these work too:",
  spelling: [["Power, fraction, root", "x^2   (x+1)/(x-1)   sqrt(x)"], ["Derivative", "d/dx (x^2 sin x)   f'(x) = ..."], ["Integral", "int x^2 dx   int_0^1 x dx   [x^2/2]_0^1"], ["Limit", "lim_(x->0) sin(x)/x"], ["Several roots", "x = 2 or x = 3   x = ±2"], ["System", "x + y = 3; x - y = 1"], ["Matrix", "[1, 2; 3, 4]   det([1, 2; 3, 4])"], ["Row operation", "R2 -> R2 - 3R1 : [1, 2; 0, -2]"], ["Assumption, at the top", "x > 0"]],
  paste: "You can paste LaTeX too. If you paste several lines, each goes on its own line.",
  decide: "How is it decided?", decideText: ["My own parser reads your line first, then a symbolic maths engine compares it with the line before. The decision is not made by an AI chat model.", "A line is called wrong only with proof that you can check by hand: a value where the two lines differ, or a solution that was lost.", "The mistake gets a name only when a known slip gives exactly your line. When it can't be certain it says “not sure” and tells you why."],
  trust: "How reliable is it?", numbers: (n) => `Tested on ${n.right} right and ${n.wrong} wrong steps. It called ${n.alarm || "none"} of the right steps wrong. It found ${n.found === n.wrong ? "all" : n.found} of the mistakes and called ${n.missed || "none"} of them right${n.found === n.wrong ? "" : "; for the rest it said it wasn't sure"}.`,
  origin: "Some of the steps were written by AI assistants that had not seen the checker. In the first independent review it wrongly rejected 40 of 375 right solutions; the causes were fixed and those solutions joined the test. It has not been tried on real students' notebooks yet. If it ever rejects a right line of yours, please write.",
  limits: "What can't it do?", limitsText: ["No complex numbers, multiple integrals, differential equations or proofs in words.", "It doesn't read photos.", "Very heavy expressions can hit the time limit and end as “not sure”."],
  agents: "For AI agents", agentsText: "The same engine comes as an Agent Skill and a small command-line tool in the source code. The agent sends steps and gets a verdict with proof as JSON.",
  privacy: "Privacy", privacyText: "The maths runs in your browser and what you write is sent nowhere. The mistake notebook exists only if you open it, and only in this browser; you can download or delete it.",
  built: "Built with SymPy, Pyodide, MathLive and KaTeX.", licences: "Licences", contact: "Contact:",
};
export const HELP: Record<Lang, typeof tr> = { tr, en };
