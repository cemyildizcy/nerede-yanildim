"use client";

// Under a finished page: remember the mistake, and three new questions of the same kind.
import { useEffect, useRef, useState } from "react";
import type { Lang } from "../../lib/kinds.ts";
import { remember, readSlips, switchOn } from "../../lib/memory.ts";
import { lineLatex } from "../../lib/messages.ts";
import type { Course } from "../../lib/math/ast.ts";
import { parseLine } from "../../lib/math/parse.ts";
import { practice } from "../../lib/practice.ts";
import type { Practice } from "../../lib/practice.ts";
import { T } from "../../lib/words.ts";
import { Maths } from "../Maths.tsx";
import type { Finished, Verify } from "./Sheet.tsx";

export function Line({ text, lang, course }: { text: string; lang: Lang; course?: Course }) {
  const p = parseLine(text, course);
  return p.ok ? <><Maths block hidden tex={lineLatex(p.stmt, lang)} /><span className="away">{text}</span></> : <span>{text}</span>;
}

export function More({ f, verify, lang, task, onOpen }: { f: Finished; verify: Verify; lang: Lang; task?: string; onOpen?: (p: Practice) => void }) {
  const t = T[lang];
  const [set, setSet] = useState<Practice[] | null>(null);
  const [making, setMaking] = useState(false);
  const [kept, setKept] = useState<boolean | null>(null);
  const [blocked, setBlocked] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    if (f.wrong) setKept(remember({ at: new Date().toISOString(), kind: f.wrong.kind ?? null, lines: f.lines, line: f.wrong.line, task }));
    return () => { alive.current = false; };
  }, [f, task]);

  async function make(): Promise<void> {
    setMaking(true);
    const good: Practice[] = [];
    for (const p of practice(f.wrong?.kind, f.lines, Date.now() % 1_000_003, 8)) {
      const out = await verify([p.ask, ...p.solution]);
      if (!alive.current) return;
      if (out?.every((v) => v.status === "right" || v.status === "given")) good.push(p);
      if (good.length === 3) break;
    }
    setMaking(false);
    setSet(good);
  }

  return (
    <div className="more">
      {f.wrong && (kept
        ? <p className="kept">{t.keepOn}</p>
        : kept === false && readSlips() !== null || blocked ? <p className="kept" role="status">{t.notKept}</p>
        : <div className="keep"><button type="button" onClick={() => { if (switchOn()) setKept(remember({ at: new Date().toISOString(), kind: f.wrong!.kind ?? null, lines: f.lines, line: f.wrong!.line, task })); else setBlocked(true); }}>{t.keep}</button><p>{t.keepWhy}</p></div>)}
      {onOpen && !set && <button type="button" onClick={() => void make()} disabled={making}>{making ? `${t.making}…` : t.more}</button>}
      {set && (
        <>
          <p>{t.moreIntro}</p>
          <ul className="asks">
            {set.map((p) => <li key={p.ask}><button type="button" onClick={() => onOpen?.(p)}><Line text={p.ask} lang={lang} /></button></li>)}
          </ul>
        </>
      )}
    </div>
  );
}
