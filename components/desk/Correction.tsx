"use client";

// What the red pen has to say about the wrong line: proof, graph, hints one at a time, then back to work.
import { useEffect, useRef, useState } from "react";
import { filmOf } from "../../lib/films.ts";
import type { Lang } from "../../lib/kinds.ts";
import type { Marks } from "../../lib/math/diff.ts";
import { fixLatex, kindText, proofSentences } from "../../lib/messages.ts";
import type { Verdict } from "../../lib/messages.ts";
import { T } from "../../lib/words.ts";
import { Maths, Rich } from "../Maths.tsx";
import { Graph } from "./Graph.tsx";

export function Correction({ v, marks, n, lead, lang, trap, onFix, onWrite }: { v: Verdict; trap?: string; marks: Marks; n: number; lead: string | null; lang: Lang; onFix: () => void; onWrite: (tex: string) => void }) {
  const t = T[lang];
  const [step, setStep] = useState(0);
  const [film, setFilm] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  // the button that opened a hint may be gone, so the cursor goes to the hint itself
  useEffect(() => { if (step) (list.current?.lastElementChild as HTMLElement | null)?.focus({ preventScroll: false }); }, [step]);
  const kind = kindText(v, lang);
  const fix = fixLatex(v, lead, lang);
  const file = filmOf(v.kind);
  const seen = marks.parts.size > 0 || !!marks.gap; // the circle already says where to look
  const last = seen ? 2 : 3;
  const look = marks.gap ? t.missing : v.fix || v.fix_line || v.proof?.row || v.proof?.part ? t.lookAt : t.lookLine;
  return (
    <div className="correction">
      <div className="says">
        <h2>{t.firstMistake(n)}</h2>
        {trap && <p><Rich text={trap} /></p>}
        {proofSentences(v, n, lang).map((s) => <p key={s}><Rich text={s} /></p>)}
        <ol className="hints" ref={list}>
          {!seen && step > 0 && <li tabIndex={-1}><h3>{t.hintTitles[0]}</h3><p>{look}</p></li>}
          {step > last - 2 && (
            <li tabIndex={-1}>
              <h3>{t.hintTitles[1]}</h3>
              {kind ? <p><strong><Rich text={kind.name} />.</strong> <Rich text={kind.hint} /></p> : <p>{t.noKind}</p>}
            </li>
          )}
          {step > last - 1 && (
            <li tabIndex={-1}>
              <h3>{t.hintTitles[2]}</h3>
              {fix ? <><div className="fixed-line"><Maths block tex={fix} /></div><button type="button" onClick={() => onWrite(fix)}>{t.writeIt}</button></> : v.truth ? <div className="fixed-line"><Maths block tex={v.truth} /></div> : <p>{t.noFix}</p>}
            </li>
          )}
        </ol>
        <div className="choices">
          {step < last && v.code !== "model" && <button type="button" className="hint" onClick={() => setStep(step + 1)}>{step ? t.hintNext : t.hintAsk}</button>}
          {file && !film && <button type="button" className="film-open" onClick={() => setFilm(true)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l12 7-12 7z" /></svg>{t.watch}</button>}
          <button type="button" className="go" onClick={onFix}>{t.fixGo}</button>
        </div>
        {file && film && (
          <div className="film">
            <video src={`/films/${file}-${lang}.mp4`} poster={`/films/${file}-${lang}.webp`} controls muted autoPlay playsInline aria-label={kind?.name.replaceAll("$", "")} />
            <button type="button" onClick={() => setFilm(false)}>{t.closeFilm}</button>
          </div>
        )}
      </div>
      {v.graph && <Graph d={v.graph} lang={lang} />}
    </div>
  );
}
