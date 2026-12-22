import Link from "next/link";
import gate from "../docs/gate1.json";
import type { Lang } from "../lib/kinds.ts";
import { TEXT } from "../lib/site.ts";
import { Notebook } from "./Notebook.tsx";

const sets = Object.values(gate.sets);
const sum = (k: "right_steps" | "FALSE_ALARM" | "wrong_steps" | "found" | "MISSED"): number => sets.reduce((a, s) => a + s[k], 0);

export function Page({ lang }: { lang: Lang }) {
  const t = TEXT[lang];
  const n = { right: sum("right_steps"), alarm: sum("FALSE_ALARM"), wrong: sum("wrong_steps"), found: sum("found"), missed: sum("MISSED") };
  return (
    <div className="page">
      <header>
        <Link className="language" href={t.other.href} hrefLang={lang === "tr" ? "en" : "tr"} lang={lang === "tr" ? "en" : "tr"}>{t.other.label}</Link>
        <h1>{t.title}</h1>
        <p className="lead">{t.lead}</p>
      </header>
      <main>
        <Notebook lang={lang} />
        <p className="privacy">{t.privacy}</p>
        <section className="read">
          <h2>{t.write}</h2>
          <dl className="spelling">
            {t.writeRows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}
          </dl>
          <p>{t.writeMore}</p>
        </section>
        <section className="read">
          <h2>{t.how}</h2>
          {t.howText.map((p) => <p key={p}>{p}</p>)}
        </section>
        <section className="read">
          <h2>{t.numbers}</h2>
          {lang === "tr" ? (
            <p>{n.right} doğru ve {n.wrong} hatalı adımla denendi. Doğru adımlardan {n.alarm === 0 ? "hiçbirine" : `${n.alarm} tanesine`} yanlış demedi. {n.found === n.wrong ? "Hataların hepsini" : `Hataların ${n.found} tanesini`} buldu, {n.missed === 0 ? "hiçbirine doğru demedi" : `${n.missed} tanesine doğru dedi`}. Adımların bir bölümünü, denetleyiciyi görmemiş bir yardımcı yazdı. Gerçek öğrencilerin defterleriyle henüz denenmedi.</p>
          ) : (
            <p>Tested on {n.right} right and {n.wrong} wrong steps. It called {n.alarm === 0 ? "none" : n.alarm} of the right steps wrong. It found {n.found === n.wrong ? "all" : n.found} of the mistakes and called {n.missed === 0 ? "none" : n.missed} of them right. Part of the steps were written by an assistant that had not seen the checker. It has not been tried on real students&apos; notebooks yet.</p>
          )}
        </section>
        <section className="read">
          <h2>{t.cannot}</h2>
          <ul>{t.cannotText.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      </main>
      <footer>
        <p>{t.by} <a href="https://cemyildiz.net">Cem Yıldız</a>, <a href="mailto:cemyildizcy@hotmail.com">cemyildizcy@hotmail.com</a></p>
        <p>{t.source}</p>
      </footer>
    </div>
  );
}
