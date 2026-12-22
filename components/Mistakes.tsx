"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { COURSE_QUESTIONS, COURSES } from "../lib/courses.ts";
import { courseOf } from "../lib/math/parse.ts";
import { KINDS } from "../lib/kinds.ts";
import type { Lang } from "../lib/kinds.ts";
import { drop, forgetAll, readSlips, switchOn } from "../lib/memory.ts";
import type { Slip } from "../lib/memory.ts";
import { PRACTISED } from "../lib/practice.ts";
import { PATHS, T } from "../lib/words.ts";
import { Line } from "./desk/More.tsx";
import { Rich } from "./Maths.tsx";

function Slipped({ s, lang }: { s: Slip; lang: Lang }) {
  const q = s.task ? COURSE_QUESTIONS.find((c) => c.id === s.task) : undefined;
  const course = q ? COURSES[q.course].engine : courseOf(s.lines);
  return <div className="slip">{q ? <p><Rich text={q.text[lang]} /></p> : <Line text={s.lines[0]} lang={lang} course={course} />}<Line text={s.lines[s.line] ?? ""} lang={lang} course={course} /></div>;
}

export function Mistakes({ lang }: { lang: Lang }) {
  const t = T[lang];
  const [list, setList] = useState<Slip[] | null | undefined>(undefined);
  const [sure, setSure] = useState(false);
  const load = useCallback(() => setList(readSlips()), []);
  useEffect(load, [load]);

  const save = (): void => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(list, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "hata-defteri.json" });
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const counts = new Map<string, number>();
  for (const s of list ?? []) counts.set(s.kind ?? "", (counts.get(s.kind ?? "") ?? 0) + 1);
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  const most = sorted[0]?.[1] ?? 1;
  const name = (k: string): string => KINDS[k]?.[lang][0] ?? t.unnamed;
  const day = new Intl.DateTimeFormat(lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "long" });

  return (
    <main className="book">
      <h1>{t.myTitle}</h1>
      {list === null && <><p className="lead">{t.myOff}</p><button type="button" className="main big" onClick={() => { switchOn(); load(); }}>{t.myOn}</button></>}
      {list && list.length === 0 && <><p className="lead">{t.myEmpty}</p><Link className="main big" href={PATHS[lang].write}>{t.heroWrite}</Link></>}
      {list && list.length > 0 && (
        <>
          <section className="page tally">
            <ol>
              {sorted.map(([k, n]) => (
                <li key={k}>
                  <span className="what"><Rich text={name(k)} /></span>
                  {/* five strokes to a bundle, the way one counts on paper */}
                  <svg className="strokes" viewBox={`0 0 ${Math.max(most, 5) * 11 + 10} 30`} role="img" aria-label={t.times(n)} style={{ maxWidth: `${(Math.max(most, 5) * 11 + 10) * 1.2}px` }}>
                    {Array.from({ length: n }, (_, i) => (i % 5 === 4 ? <path key={i} d={`M${(i - 4) * 11 + 1} 22L${(i - 1) * 11 + 11} 8`} /> : <path key={i} d={`M${i * 11 + 7} 4l${i % 2 ? -1.6 : 1.4} 22`} />))}
                  </svg>
                  <span className="count">{t.times(n)}</span>
                  {PRACTISED.includes(k) && <Link href={`${PATHS[lang].write}?tur=${k}`}>{t.train}</Link>}
                </li>
              ))}
            </ol>
          </section>
          <section className="page latest">
            <h2>{t.lastOnes}</h2>
            <ul>
              {[...list].reverse().slice(0, 12).map((s) => (
                <li key={s.at}>
                  <p><time dateTime={s.at}>{day.format(new Date(s.at))}</time> <span><Rich text={name(s.kind ?? "")} /></span></p>
                  <Slipped s={s} lang={lang} />
                  <p><Link href={`${PATHS[lang].write}?kayit=${encodeURIComponent(s.at)}`}>{t.openAgain}</Link><button type="button" onClick={() => { drop(s.at); load(); }}>{t.removeOne}</button></p>
                </li>
              ))}
            </ul>
          </section>
          <div className="keepers">
            <button type="button" onClick={save}>{t.export}</button>
            {sure ? <span role="group" aria-label={t.forgetSure}>{t.forgetSure} <button type="button" onClick={() => { forgetAll(); setSure(false); load(); }}>{t.yes}</button> <button type="button" onClick={() => setSure(false)}>{t.no}</button></span> : <button type="button" onClick={() => setSure(true)}>{t.forget}</button>}
          </div>
        </>
      )}
    </main>
  );
}
