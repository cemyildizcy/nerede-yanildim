"use client";

import { useEffect, useState } from "react";
import { BANK, TOPICS } from "../lib/bank.ts";
import { DEMO } from "../lib/demo.ts";
import type { Lang } from "../lib/kinds.ts";
import { readSlips } from "../lib/memory.ts";
import { practice } from "../lib/practice.ts";
import { T } from "../lib/words.ts";
import { Line, More } from "./desk/More.tsx";
import { Sheet } from "./desk/Sheet.tsx";

type Work = { key: string; start: string[]; task?: string; solution?: string[]; next?: string };

function open(id: string | null, lang: Lang): Work | null {
  const i = BANK.findIndex((q) => q.id === id);
  if (i < 0) return null;
  const q = BANK[i], same = BANK.filter((o) => o.topic === q.topic);
  return { key: q.id, start: [q.ask, ""], task: TOPICS[q.topic][lang][1], solution: q.solution, next: same[(same.indexOf(q) + 1) % same.length].id };
}

export function Write({ lang }: { lang: Lang }) {
  const t = T[lang];
  const [work, setWork] = useState<Work | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const kind = p.get("tur"), slip = p.get("kayit");
    const old = slip ? readSlips()?.find((s) => s.at === slip) : undefined;
    const [drill] = kind ? practice(kind, [], Date.now() % 1_000_003, 1) : [];
    setWork(open(p.get("soru"), lang) ?? (old ? { key: old.at, start: old.lines } : drill ? { key: drill.ask, start: [drill.ask, ""], solution: drill.solution } : p.has("ornek") ? { key: "demo", start: DEMO.lines } : { key: "blank", start: [] }));
  }, [lang]);
  const go = (w: Work): void => { setWork(w); setShown(false); window.scrollTo({ top: 0 }); };
  if (!work) return <div className="stage"><div className="page" /></div>;
  return (
    <>
      <Sheet key={work.key} lang={lang} start={work.start} title={work.task}>
        {(f, verify) => (
          <>
            <More f={f} verify={verify} lang={lang} onOpen={(p) => go({ key: p.ask + Date.now(), start: [p.ask, ""], solution: p.solution })} />
            {work.solution && (
              <div className="model">
                {shown ? <><h2>{t.hintTitles[2]}</h2><ol>{work.solution.map((l) => <li key={l}><Line text={l} lang={lang} /></li>)}</ol></> : <button type="button" onClick={() => setShown(true)}>{t.model}</button>}
                {work.next && <button type="button" onClick={() => go(open(work.next!, lang)!)}>{t.next}</button>}
              </div>
            )}
            <button type="button" className="fresh" onClick={() => go({ key: `blank${Date.now()}`, start: [] })}>{t.another}</button>
          </>
        )}
      </Sheet>
    </>
  );
}
