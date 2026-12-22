import Link from "next/link";
import { BANK, TOPICS } from "../lib/bank.ts";
import type { Topic } from "../lib/bank.ts";
import type { Lang } from "../lib/kinds.ts";
import { PATHS, T } from "../lib/words.ts";
import { Line } from "./desk/More.tsx";

export function Bank({ lang }: { lang: Lang }) {
  const t = T[lang];
  const topics = Object.keys(TOPICS) as Topic[];
  return (
    <main className="book">
      <h1>{t.bankTitle}</h1>
      <p className="lead">{t.bankLead}</p>
      <nav className="tabs" aria-label={t.bankTitle}>{topics.map((k) => <a key={k} href={`#${k}`}>{TOPICS[k][lang][0]}</a>)}</nav>
      {topics.map((k) => (
        <section key={k} id={k} className="page">
          <h2>{TOPICS[k][lang][0]}</h2>
          {[1, 2, 3].map((n) => {
            const list = BANK.filter((q) => q.topic === k && q.level === n);
            return list.length ? (
              <div key={n} className="level">
                <h3>{t.levels[n - 1]}</h3>
                <ul className="asks">{list.map((q) => <li key={q.id}><Link prefetch={false} href={`${PATHS[lang].write}?soru=${q.id}`}><Line text={q.ask} lang={lang} /></Link></li>)}</ul>
              </div>
            ) : null;
          })}
        </section>
      ))}
    </main>
  );
}
