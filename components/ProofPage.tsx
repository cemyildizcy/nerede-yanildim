"use client";

// A proof put together step by step: any order the graph allows, a reason where one is needed, then a flawed proof.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Lang } from "../lib/kinds.ts";
import { PROOFS } from "../lib/proofs.ts";
import type { Proof, Step } from "../lib/proofs.ts";
import { PATHS, T } from "../lib/words.ts";
import { Rich } from "./Maths.tsx";

/** The same shuffle every time, so that nothing jumps. */
function mixed<X>(list: X[], seed: number): X[] {
  return list.map((x, i) => ({ x, k: ((i + 1) * 7919 + seed * 104729) % 1009 })).sort((a, b) => a.k - b.k).map((q) => q.x);
}

const Tick = (): React.ReactNode => <svg viewBox="0 0 40 36" aria-hidden="true" className="tick"><path d="M6 20c4 3 7 7 9 11C19 20 26 9 36 4" /></svg>;

function Work({ p, lang, onNext }: { p: Proof; lang: Lang; onNext: () => void }) {
  const t = T[lang], seed = PROOFS.indexOf(p) + 1;
  const [done, setDone] = useState<string[]>([]);
  const [asking, setAsking] = useState<Step | null>(null);
  const [says, setSays] = useState<{ at: string; lines: string[] } | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const cards = useMemo(() => mixed([...p.steps.map((s) => ({ id: s.id, text: s.text })), { id: "stray", text: p.stray.text }], seed), [p, seed]);
  const finished = done.length === p.steps.length;
  // after a card is used up the focus would be lost
  useEffect(() => { if (asking || done.length) box.current?.focus({ preventScroll: true }); }, [asking, done.length]);

  const place = (s: Step): void => { setDone([...done, s.id]); setAsking(null); setSays(null); };
  const pick = (id: string): void => {
    if (id === "stray") { setSays({ at: id, lines: [p.stray.no[lang]] }); return; }
    const s = p.steps.find((q) => q.id === id)!;
    const missing = s.needs.filter((n) => !done.includes(n));
    if (missing.length) { setSays({ at: id, lines: [t.notYet, ...missing.slice(0, 1).map((n) => p.steps.find((q) => q.id === n)!.text[lang])] }); return; }
    if (s.why) { setAsking(s); setSays(null); } else place(s);
  };
  const said = (at: string): React.ReactNode => (says?.at === at ? <div className="pen-says" role="status">{says.lines.map((l) => <p key={l}><Rich text={l} /></p>)}</div> : null);

  return (
    <>
      <section className="page proof">
        <p className="where">{t.claim}</p>
        <h1 className="ask"><Rich text={p.claim[lang]} /></h1>
        <ol className="written-steps">{done.map((id) => <li key={id}><Tick /><span><Rich text={p.steps.find((q) => q.id === id)!.text[lang]} /></span></li>)}</ol>
        <div ref={box} tabIndex={-1} className="table">
          {asking && (
            <div className="reasons">
              <p className="chosen"><Rich text={asking.text[lang]} /></p>
              <h2>{t.whyStep}</h2>
              <ul>{mixed(asking.why![lang].map((w, i) => ({ w, i })), seed + done.length).map(({ w, i }) => (
                <li key={w}><button type="button" onClick={() => (i === 0 ? place(asking) : setSays({ at: w, lines: [t.wrongWhy] }))}><Rich text={w} /></button>{said(w)}</li>
              ))}</ul>
            </div>
          )}
          {!asking && !finished && (
            <>
              <h2>{t.cardsLead}</h2>
              <ul className="cards">{cards.filter((c) => !done.includes(c.id)).map((c) => <li key={c.id}><button type="button" onClick={() => pick(c.id)}><Rich text={c.text[lang]} /></button>{said(c.id)}</li>)}</ul>
            </>
          )}
          {finished && <p className="stamp">{t.proofDone}</p>}
        </div>
      </section>
      {finished && (
        <section className="page proof">
          <h2>{t.flawedTitle}</h2>
          <p className="ask"><Rich text={p.flawed.claim[lang]} /></p>
          <p className="under">{t.flawedLead}</p>
          <ol className="cards numbered">
            {p.flawed.lines.map((l, i) => (
              <li key={l.tr} className={guess === p.flawed.bad && i === p.flawed.bad ? "is-bad" : undefined}>
                <button type="button" onClick={() => setGuess(i)} disabled={guess === p.flawed.bad}><Rich text={l[lang]} /></button>
                {guess === i && <div className="pen-says" role="status">{i === p.flawed.bad ? <><p>{t.found}</p><p><Rich text={p.flawed.why[lang]} /></p></> : <p>{t.notThat}</p>}</div>}
              </li>
            ))}
          </ol>
          {guess === p.flawed.bad && <div className="choices"><button type="button" className="main" onClick={onNext}>{t.nextProof}</button><Link className="plain" href={`${PATHS[lang].bank}#ispatlar`}>{t.backBank}</Link></div>}
        </section>
      )}
    </>
  );
}

export function ProofPage({ lang }: { lang: Lang }) {
  const [i, setI] = useState<number | null>(null);
  useEffect(() => { setI(Math.max(0, PROOFS.findIndex((p) => p.id === new URLSearchParams(window.location.search).get("i")))); }, []);
  if (i === null) return <main className="book"><section className="page proof" /></main>;
  return (
    <main className="book">
      <Work key={i} p={PROOFS[i]} lang={lang} onNext={() => { const n = (i + 1) % PROOFS.length; setI(n); window.history.replaceState(null, "", `${PATHS[lang].proof}?i=${PROOFS[n].id}`); window.scrollTo({ top: 0 }); }} />
    </main>
  );
}
