"use client";

import { useEffect, useState } from "react";
import { BANK, TOPICS } from "../lib/bank.ts";
import { COURSE_QUESTIONS, COURSES } from "../lib/courses.ts";
import type { CourseQuestion } from "../lib/courses.ts";
import { DEMOS } from "../lib/demo.ts";
import type { Lang } from "../lib/kinds.ts";
import { courseOf } from "../lib/math/parse.ts";
import type { Course } from "../lib/math/ast.ts";
import { readSlips } from "../lib/memory.ts";
import { practice } from "../lib/practice.ts";
import { PATHS, T } from "../lib/words.ts";
import { Rich } from "./Maths.tsx";
import { Line, More } from "./desk/More.tsx";
import { Sheet } from "./desk/Sheet.tsx";

type Work = { key: string; start: string[]; title?: string; task?: CourseQuestion; solution?: string[]; next?: string };

function open(id: string | null, lang: Lang): Work | null {
  const task = COURSE_QUESTIONS.find((q) => q.id === id);
  if (task) {
    const same = COURSE_QUESTIONS.filter((q) => q.course === task.course);
    return { key: task.id, start: [""], task, solution: task.solution, next: same[(same.indexOf(task) + 1) % same.length].id };
  }
  const i = BANK.findIndex((q) => q.id === id);
  if (i < 0) return null;
  const q = BANK[i], same = BANK.filter((o) => o.topic === q.topic);
  return { key: q.id, start: [q.ask, ""], title: TOPICS[q.topic][lang][1], solution: q.solution, next: same[(same.indexOf(q) + 1) % same.length].id };
}

export function Write({ lang }: { lang: Lang }) {
  const t = T[lang];
  const [work, setWork] = useState<Work | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const kind = p.get("tur"), slip = p.get("kayit"), demo = p.get("ornek");
    const old = slip ? readSlips()?.find((s) => s.at === slip) : undefined;
    const [drill] = kind ? practice(kind, [], Date.now() % 1_000_003, 1) : [];
    const again: Work | null = old ? { ...open(old.task ?? null, lang), key: old.at, start: old.lines } : null;
    setWork(open(p.get("soru"), lang) ?? again ?? (drill ? { key: drill.ask, start: [drill.ask, ""], solution: drill.solution } : demo ? { key: "demo", start: (DEMOS[Number(demo) - 1] ?? DEMOS[0]).lines } : { key: "blank", start: [] }));
  }, [lang]);
  // the other language keeps the question
  useEffect(() => {
    const keep = (e: MouseEvent): void => {
      const a = (e.target as Element).closest?.("a.language");
      if (!a || !window.location.search || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      window.location.assign((a.getAttribute("href") ?? "/") + window.location.search);
    };
    document.addEventListener("click", keep, true);
    return () => document.removeEventListener("click", keep, true);
  }, []);
  const go = (w: Work): void => {
    setWork(w);
    setShown(false);
    if (w.task) window.history.replaceState(null, "", `${PATHS[lang].write}?soru=${w.key}`);
    window.scrollTo({ top: 0 });
  };
  if (!work) return <div className="stage"><div className="page" /></div>;
  const { task } = work;
  const title = task
    ? <><p className="where">{COURSES[task.course].name[lang]}: {COURSES[task.course].topics[task.topic][lang]}</p><h2 className="ask"><Rich text={task.text[lang]} /></h2></>
    : work.title ?? (work.key.startsWith("blank") ? t.ownNote : undefined);
  const course: Course | undefined = task && COURSES[task.course].engine;
  return (
    <Sheet key={work.key} draft={work.key} lang={lang} start={work.start} task={task} title={title}>
      {(f, verify) => (
        <>
          <More f={f} verify={verify} lang={lang} task={task?.id} onOpen={task || courseOf(f.lines) ? undefined : (p) => go({ key: p.ask + Date.now(), start: [p.ask, ""], solution: p.solution })} />
          {work.solution && (
            <div className="model">
              {shown ? <><h2>{t.hintTitles[2]}</h2><ol>{work.solution.map((l) => <li key={l}><Line text={l} lang={lang} course={course} /></li>)}</ol></> : <button type="button" onClick={() => setShown(true)}>{t.model}</button>}
              {work.next && <button type="button" onClick={() => go(open(work.next!, lang)!)}>{t.next}</button>}
            </div>
          )}
          <button type="button" className="fresh" onClick={() => go({ key: `blank${Date.now()}`, start: [] })}>{t.another}</button>
        </>
      )}
    </Sheet>
  );
}
