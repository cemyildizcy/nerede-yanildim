"use client";

// First screen: a solution is written in blue and the red pen corrects it.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DEMOS } from "../../lib/demo.ts";
import type { Lang } from "../../lib/kinds.ts";
import { penMarks } from "../../lib/marks.ts";
import { markedLatex } from "../../lib/math/latex.ts";
import { parseLine } from "../../lib/math/parse.ts";
import { lineLatex, WORDS } from "../../lib/messages.ts";
import { PATHS, T } from "../../lib/words.ts";
import { Maths } from "../Maths.tsx";
import { Pen } from "./Pen.tsx";
import type { Order } from "./Pen.tsx";

const orders = (wrong: number): Order[] => [
  ...Array.from({ length: wrong - 1 }, (_, i): Order => ({ kind: "tick", target: `[data-demo="${i + 1}"] .mark`, key: `d${i}` })),
  { kind: "cross", target: `[data-demo="${wrong}"] .mark`, key: "dx" },
  { kind: "circle", target: `[data-demo="${wrong}"] .pen-part`, key: "dc" },
];

export function Demo({ lang }: { lang: Lang }) {
  const t = T[lang];
  const [round, setRound] = useState(1);
  const at = (round - 1) % DEMOS.length, DEMO = DEMOS[at];
  const [noted, setNoted] = useState(false);
  const stmts = useMemo(() => DEMO.lines.map((l) => { const p = parseLine(l, DEMO.course); if (!p.ok) throw new Error(l); return p.stmt; }), [DEMO]);
  const marks = useMemo(() => penMarks(DEMO.verdict, stmts[DEMO.wrong]), [DEMO, stmts]);
  const pen = useMemo(() => orders(DEMO.wrong), [DEMO]);
  useEffect(() => { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setNoted(true); }, []);
  return (
    <figure className="demo" aria-label={t.demo}>
      <div className="page" key={round}>
        <p className="page-title">{DEMO.name[lang]}</p>
        <ol className="lines">
          {stmts.map((s, i) => (
            <li key={DEMO.lines[i]} data-demo={i} className={`line${i === DEMO.wrong ? " is-wrong" : i > DEMO.wrong ? " is-skipped" : ""}`}>
              <div className="side"><span className="number">{i + 1}</span><span className="mark" aria-hidden="true" /></div>
              <div className="ink writes" style={{ animationDelay: `${0.15 + i * 0.5}s` }}>
                <Maths block tex={i === DEMO.wrong ? markedLatex(s, marks, WORDS[lang]) : lineLatex(s, lang)} />
              </div>
              {i === DEMO.wrong && <p className={noted ? "teacher shown" : "teacher"}>{DEMO.note[lang]}</p>}
            </li>
          ))}
        </ol>
        <Pen orders={pen} run={`demo${round}`} delay={2500} onDone={() => setNoted(true)} />
      </div>
      <figcaption>
        <Link href={`${PATHS[lang].write}?ornek=${at + 1}`}>{t.heroFix}</Link>
        <button type="button" onClick={() => { setNoted(false); setRound(round + 1); }}>{t.replay}</button>
      </figcaption>
    </figure>
  );
}
