import Link from "next/link";
import { COURSES } from "../lib/courses.ts";
import type { CourseId } from "../lib/courses.ts";
import type { Lang } from "../lib/kinds.ts";
import { PATHS, T } from "../lib/words.ts";
import { Demo } from "./desk/Demo.tsx";
import { Shell } from "./Shell.tsx";

export function Home({ lang }: { lang: Lang }) {
  const t = T[lang], p = PATHS[lang];
  return (
    <Shell lang={lang} here="home">
      <main className="hero">
        <div className="pitch">
          <h1>{t.name}</h1>
          <p>{t.heroLead}</p>
          <div className="doors">{(Object.keys(COURSES) as CourseId[]).map((c) => <Link key={c} className="main" href={`${p.bank}#${c}`}>{COURSES[c].name[lang]}</Link>)}</div>
          <p className="own"><Link href={p.write}>{t.heroWrite}</Link></p>
        </div>
        <Demo lang={lang} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="thing eraser" src="/desk/eraser.webp" alt="" width={460} height={288} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="thing sharpener" src="/desk/sharpener.webp" alt="" width={320} height={240} />
      </main>
    </Shell>
  );
}
