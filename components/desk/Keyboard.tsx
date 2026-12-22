"use client";

import { useState } from "react";
import { panesFor } from "../../lib/keys.ts";
import type { Key } from "../../lib/keys.ts";
import type { Course } from "../../lib/math/ast.ts";
import type { Lang } from "../../lib/kinds.ts";
import { T } from "../../lib/words.ts";
import { Maths } from "../Maths.tsx";

export type Piece = { tex: string; whole?: boolean };

export function Keyboard({ lang, course, onKey, onDelete, onUndo, onEnter, pieces, onPiece, first }: {
  lang: Lang; course?: Course; onKey: (k: Key) => void; onDelete: () => void; onUndo: () => void; onEnter: () => void;
  /** the line above and its sides, or what the question gives */
  pieces: Piece[]; onPiece: (p: Piece) => void; first: boolean;
}) {
  const panes = panesFor(course);
  const [pane, setPane] = useState(panes[0].id);
  const t = T[lang];
  const [open, setOpen] = useState(false);
  const copying = open && pieces.length > 0;
  const hold = (e: React.PointerEvent): void => e.preventDefault(); // the line keeps the cursor
  const shown = panes.find((p) => p.id === pane)!;
  const face = (k: Key): string => (lang === "en" ? { veya: "or", yok: "none", "yakınsak": "conv.", "ıraksak": "div.", devirli: "cyclic", "değil": "not", ebob: "gcd", ekok: "lcm" }[k.show] ?? k.show : k.show);
  const word = (k: Key): Key => (lang === "en" && k.put ? { ...k, put: k.put.replace("{ebob}", "{gcd}").replace("{ekok}", "{lcm}").replace(" veya ", " or ").replace("çözüm yok", "no solution").replace("yakınsak", "converges").replace("ıraksak", "diverges").replace("devirli", "is cyclic").replace(/^\\text\{ değil\}$/, "\\text{ is not }") } : k);
  return (
    <div className="keyboard" role="group" aria-label={t.keyboard}>
      <div className={copying ? "panes pieces" : "panes"}>
        {copying ? pieces.map((q) => (
          <button key={(q.whole ? "all" : "") + q.tex} type="button" onPointerDown={hold} onClick={() => { onPiece(q); setOpen(false); }}>{q.whole ? t.wholeLine : <Maths tex={q.tex} />}</button>
        )) : panes.map((p) => <button key={p.id} type="button" aria-pressed={p.id === pane} onPointerDown={hold} onClick={() => setPane(p.id)}>{p.name[lang]}</button>)}
      </div>
      <div className="keys" style={{ "--rows": Math.max(...panes.map((p) => p.rows.length)) } as React.CSSProperties}>
        {shown.rows.flat().map((k, i) => (
          <button key={`${pane}${i}`} type="button" className={[k.tone, !k.tex && k.show.length > 5 ? "long" : ""].filter(Boolean).join(" ") || undefined} onPointerDown={hold} onClick={() => onKey(word(k))}>
            {k.tex ? <Maths tex={k.show} hidden={!!k.say} /> : <span aria-hidden={!!k.say || undefined}>{face(k)}</span>}
            {k.say && <span className="away">{k.say[lang]}</span>}
          </button>
        ))}
      </div>
      <div className="bottom">
        <button type="button" className="act" aria-expanded={copying} onPointerDown={hold} onClick={() => setOpen(!open)} disabled={!pieces.length}>{first ? t.copyAsk : t.copyLine}</button>
        <button type="button" className="act" aria-label={t.undo} onPointerDown={hold} onClick={onUndo}><svg viewBox="0 0 28 20" aria-hidden="true"><path d="M9 3L4 8l5 5M4 8h12a5 5 0 0 1 0 10h-5" /></svg></button>
        <button type="button" className="act" aria-label={t.erase} onPointerDown={hold} onClick={onDelete}>
          <svg viewBox="0 0 28 20" aria-hidden="true"><path d="M9 2h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H9L2 10zM13 7l7 7M20 7l-7 7" /></svg>
        </button>
        <button type="button" className="enter" onPointerDown={hold} onClick={onEnter}>{t.newLine}</button>
      </div>
    </div>
  );
}
