import Link from "next/link";
import { BANK, TOPICS } from "../lib/bank.ts";
import type { Topic } from "../lib/bank.ts";
import { COURSE_QUESTIONS, COURSES } from "../lib/courses.ts";
import type { CourseId } from "../lib/courses.ts";
import type { Lang } from "../lib/kinds.ts";
import { PROOFS } from "../lib/proofs.ts";
import { PATHS, T } from "../lib/words.ts";
import { Rich } from "./Maths.tsx";
import { Line } from "./desk/More.tsx";

export function Bank({ lang }: { lang: Lang }) {
  const t = T[lang], p = PATHS[lang];
  const courses = Object.keys(COURSES) as CourseId[], topics = Object.keys(TOPICS) as Topic[];
  return (
    <main className="book">
      <h1>{t.bankTitle}</h1>
      <p className="lead">{t.bankLead}</p>
      <nav className="tabs" aria-label={t.bankTitle}>
        {courses.map((c) => <a key={c} href={`#${c}`}>{COURSES[c].name[lang]}</a>)}
        <a href="#ispatlar">{t.proofs}</a><a href="#temel">{t.basics}</a>
      </nav>
      {courses.map((c) => (
        <section key={c} id={c} className="page">
          <h2>{COURSES[c].name[lang]}</h2>
          <p className="under">{COURSES[c].lead[lang]}</p>
          {Object.entries(COURSES[c].topics).map(([k, name]) => (
            <div key={k} className="level">
              <h3>{name[lang]}</h3>
              <ul className="asks worded">
                {COURSE_QUESTIONS.filter((q) => q.course === c && q.topic === k).map((q) => <li key={q.id}><Link prefetch={false} href={`${p.write}?soru=${q.id}`}><span><Rich text={q.text[lang]} /></span></Link></li>)}
              </ul>
            </div>
          ))}
        </section>
      ))}
      <section id="ispatlar" className="page">
        <h2>{t.proofs}</h2>
        <p className="under">{t.proofsLead}</p>
        <ul className="asks worded">{PROOFS.map((q) => <li key={q.id}><Link prefetch={false} href={`${p.proof}?i=${q.id}`}><span><Rich text={q.name[lang]} /></span></Link></li>)}</ul>
      </section>
      <section id="temel" className="page">
        <h2>{t.basics}</h2>
        <p className="under">{t.basicsLead}</p>
        {topics.map((k) => (
          <details key={k} className="level">
            <summary>{TOPICS[k][lang][0]}</summary>
            <ul className="asks">{BANK.filter((q) => q.topic === k).map((q) => <li key={q.id}><Link prefetch={false} href={`${p.write}?soru=${q.id}`}><Line text={q.ask} lang={lang} /></Link></li>)}</ul>
          </details>
        ))}
      </section>
    </main>
  );
}
