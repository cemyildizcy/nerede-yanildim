"use client";

// The notebook page: lines of a solution, the keyboard, and the red pen.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Engine } from "../../lib/engine.ts";
import type { EngineState } from "../../lib/engine.ts";
import { COURSES, courseCall } from "../../lib/courses.ts";
import type { CourseQuestion } from "../../lib/courses.ts";
import type { Key } from "../../lib/keys.ts";
import type { Lang } from "../../lib/kinds.ts";
import { penMarks } from "../../lib/marks.ts";
import type { Marks } from "../../lib/math/diff.ts";
import type { Statement } from "../../lib/math/ast.ts";
import { editLatex, markedLatex, toLatex } from "../../lib/math/latex.ts";
import { courseOf, parseLine, parseLines } from "../../lib/math/parse.ts";
import { lineLatex, noteText, parseText, unsureText, WORDS } from "../../lib/messages.ts";
import type { Verdict } from "../../lib/messages.ts";
import { T } from "../../lib/words.ts";
import { Maths, Rich } from "../Maths.tsx";
import { Correction } from "./Correction.tsx";
import { Keyboard } from "./Keyboard.tsx";
import type { Piece } from "./Keyboard.tsx";
import { loadEditor, MathField } from "./MathField.tsx";
import type { FieldHandle } from "./MathField.tsx";
import { Pen } from "./Pen.tsx";
import type { Order } from "./Pen.tsx";

type Line = { id: number; text: string };
const MAX = 30;
let serial = 1;
const make = (text = ""): Line => ({ id: serial++, text });

export type Finished = { lines: string[]; wrong: { kind?: string; line: number } | null; steps: number; doubt: boolean };

export type Verify = (lines: string[]) => Promise<Verdict[] | null>;

export function Sheet({ lang, start, task, title, onFinish, children, draft }: { lang: Lang; start: string[]; /** name under which the lines are kept for this tab, so that a reload loses nothing */ draft?: string; /** a question whose problem stays above the page */ task?: CourseQuestion; title?: React.ReactNode; onFinish?: (f: Finished) => void; children?: (f: Finished, verify: Verify) => React.ReactNode }) {
  const t = T[lang];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [lines, setLines] = useState<Line[]>(() => {
    // kept in this tab's history entry, which survives a reload and "back" and is not the browser's storage
    const kept: unknown = draft ? (window.history.state as { draft?: Record<string, unknown> } | null)?.draft?.[draft] : null;
    const from = Array.isArray(kept) && kept.length && kept.every((q) => typeof q === "string") ? kept.slice(0, MAX) : start;
    return from.length ? from.map((s) => make(s)) : [make()];
  });
  useEffect(() => {
    if (!draft) return;
    const id = window.setTimeout(() => window.history.replaceState({ ...window.history.state, draft: { [draft]: lines.map((l) => l.text) } }, ""), 150);
    return () => window.clearTimeout(id);
  }, [lines, draft]);
  const [active, setActive] = useState<number | null>(null);
  const [verdicts, setVerdicts] = useState<Record<number, Verdict>>({});
  const [run, setRun] = useState("");
  const [written, setWritten] = useState(false);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [state, setState] = useState<EngineState>("idle");
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState("");
  const [keys, setKeys] = useState(true);
  const engine = useRef<Engine | null>(null);
  const field = useRef<FieldHandle>(null);
  const page = useRef<HTMLDivElement>(null);
  const checkedOnce = useRef(false);
  const askedAt = useRef(0);
  // the newest lines, also between two renders: a fast typist presses Enter before React has caught up
  const latest = useRef(lines);
  const put = useCallback((list: Line[]) => { latest.current = list; setLines(list); }, []);

  useEffect(() => {
    engine.current = new Engine(setState, setPercent);
    // the engine is large: fetch it while the student is still writing
    const idle = window.setTimeout(() => { engine.current?.warm(); void loadEditor().catch(() => undefined); }, 300);
    setActive(latest.current[latest.current.length - 1].id);
    return () => { window.clearTimeout(idle); engine.current?.stop(); };
  }, []);

  const fixed = task && COURSES[task.course].engine;
  const course = useMemo(() => fixed ?? courseOf(lines.map((l) => l.text)), [fixed, lines]);
  const parsed = useMemo(() => new Map(lines.map((l) => [l.id, l.text.trim() ? parseLine(l.text, course) : null])), [lines, course]);
  const filled = lines.filter((l) => l.text.trim());
  const marks = useMemo(() => {
    const out = new Map<number, Marks>();
    for (const l of lines) { const v = verdicts[l.id], p = parsed.get(l.id); if (v?.status === "wrong" && p?.ok) out.set(l.id, penMarks(v, p.stmt)); }
    return out;
  }, [lines, verdicts, parsed]);
  const wrongIndex = lines.findIndex((l) => verdicts[l.id]?.status === "wrong");

  const orders = useMemo((): Order[] => {
    const out: Order[] = [];
    for (const l of lines) {
      const v = verdicts[l.id];
      if (!v) continue;
      const at = `[data-line="${uid}${l.id}"]`;
      if (v.status === "right") out.push({ kind: "tick", target: `${at} .mark`, key: `t${l.id}` });
      else if (v.status === "unsure") out.push({ kind: "question", target: `${at} .mark`, key: `q${l.id}` });
      else if (v.status === "wrong") {
        out.push({ kind: "cross", target: `${at} .mark`, key: `x${l.id}` });
        out.push(marks.get(l.id)?.gap ? { kind: "gap", target: `${at} .pen-gap`, key: `g${l.id}` } : { kind: "circle", target: `${at} .pen-part`, key: `c${l.id}` });
      }
    }
    return out;
  }, [lines, verdicts, marks, uid]);

  const forget = useCallback((from: number, list: Line[]) => {
    // lines before the changed one keep their marks
    const keep = new Set(list.slice(0, from).map((l) => l.id));
    setVerdicts((old) => Object.fromEntries(Object.entries(old).filter(([id, v]) => keep.has(Number(id)) && v.status !== "wrong")));
    setFinished(null);
    setMessage("");
  }, []);

  const change = (id: number, text: string): void => {
    const i = latest.current.findIndex((l) => l.id === id);
    if (i < 0 || latest.current[i].text === text) return;
    put(latest.current.map((l) => (l.id === id ? { ...l, text } : l)));
    forget(i, latest.current);
  };
  const addAfter = (id: number, texts: string[] = [""]): void => {
    const added = texts.map((s) => make(s));
    const old = latest.current, i = old.findIndex((l) => l.id === id);
    put([...old.slice(0, i + 1), ...added, ...old.slice(i + 1)].slice(0, MAX));
    setActive(added[added.length - 1].id);
  };
  const enter = (id: number): void => {
    const lines = latest.current;
    const i = lines.findIndex((l) => l.id === id);
    const next = lines[i + 1];
    if (checkedOnce.current && lines[i].text.trim()) void check(false);
    if (next) setActive(next.id); else if (lines[i].text.trim() && lines.length < MAX) addAfter(id);
  };
  const remove = (id: number): void => {
    const lines = latest.current;
    const i = lines.findIndex((l) => l.id === id);
    const left = lines.filter((l) => l.id !== id);
    if (!left.length) left.push(make());
    put(left);
    forget(i, left);
    setActive(left[Math.max(0, i - 1)].id);
  };
  const paste = (id: number, texts: string[]): void => {
    const lines = latest.current;
    const i = lines.findIndex((l) => l.id === id);
    const empty = !lines[i].text.trim();
    const added = texts.slice(0, MAX).map((s) => make(s));
    const list = [...lines.slice(0, empty ? i : i + 1), ...added, ...lines.slice(i + 1).filter((l) => l.text.trim())].slice(0, MAX);
    put(list);
    forget(i, list);
    setActive(added[added.length - 1].id);
    const left = texts.length + list.length - added.length - MAX;
    if (left > 0) setMessage(t.pasteCut(left));
  };
  // what the open line can take over: the line above and its sides, or the parts of the question
  const pieces = useMemo((): Piece[] => {
    const i = lines.findIndex((l) => l.id === active);
    const above = i > 0 ? parsed.get(lines[i - 1].id) : null;
    const from: Statement[] = above?.ok ? [above.stmt] : [];
    const given = task && !task.story ? parseLines(task.given, fixed).flatMap((p) => (p.ok ? [p.stmt] : [])) : [];
    const parts = (list: Statement[]): string[] => list.flatMap((s) => s.or.flat().flatMap((r) => r.e)).filter((e) => !["num", "sym", "dne", "conv"].includes(e.t) && !(e.t === "g" && e.k === "claim")).map(toLatex);
    // in a word problem the question's equations stay hidden: finding them is the exercise
    const begin = task?.story && i === 0 && /^[A-Z]\([a-z,]+\)/.exec(task.solution[0]);
    const tex = [...(begin ? [`${begin[0]}=`] : []), ...parts(from).reverse(), ...parts(given)];
    return [...from.map((s) => ({ whole: true, tex: editLatex({ ...s, ops: [], lead: s.or[0]?.[0]?.o.length ? null : "=" }, WORDS[lang]) })), ...[...new Set(tex)].slice(0, 8).map((q) => ({ tex: q }))];
  }, [lines, active, parsed, task, fixed, lang]);
  const take = (q: Piece): void => {
    if (q.whole && active !== null) change(active, q.tex); else field.current?.insert(q.tex);
    field.current?.focus();
  };

  async function check(show = true): Promise<void> {
    const list = latest.current.filter((l) => l.text.trim());
    if (list.length < (task ? 1 : 2)) { setMessage(task ? t.needOne : t.needTwo); return; }
    checkedOnce.current = true;
    askedAt.current = Date.now();
    setBusy(true);
    setMessage("");
    const timer = window.setTimeout(() => setSlow(true), 7000);
    const texts = list.map((l) => l.text);
    const all = await engine.current!.check(task ? courseCall(task, texts) : parseLines(texts));
    const out = task && all ? all.slice(task.given.length) : all;
    window.clearTimeout(timer);
    setBusy(false);
    setSlow(false);
    if (!out || out.length !== list.length) { if (engine.current?.state === "failed") setMessage(t.failed); else if (show) setMessage(engine.current?.timedOut ? t.tooSlow : t.stopped); return; }
    // the page may have changed while the engine was busy
    const now = latest.current.filter((l) => l.text.trim());
    if (now.length !== list.length || now.some((l, i) => l.text !== list[i].text)) return;
    const bad = out.findIndex((v) => v.status === "wrong");
    const doubt = out.some((v) => v.status === "unsure");
    const f: Finished = { lines: list.map((l) => l.text), wrong: bad >= 0 ? { kind: out[bad].kind, line: bad } : null, steps: out.filter((v) => v.status === "right").length, doubt };
    setVerdicts(Object.fromEntries(list.map((l, i) => [l.id, out[i]])));
    setWritten(false);
    setRun(`${Date.now()}`);
    setFinished(f);
    setMessage(bad >= 0 ? t.firstMistake(latest.current.findIndex((l) => l.id === list[bad].id) + 1) : doubt ? t.noMistake : f.steps ? `${t.allRight} ${(course ? t.allTrue : t.allRightMore)(f.steps)}` : t.nothingYet);
    if (show) { setActive(null); setKeys(false); }
    onFinish?.(f);
  }

  // the keyboard lies over the page: keep the open line above it, however tall the keyboard and the line are
  useEffect(() => {
    const stage = page.current?.parentElement, dock = stage?.querySelector<HTMLElement>(".dock");
    if (!stage || !dock) return;
    const open = active === null ? null : page.current!.querySelector<HTMLElement>(".line.is-open");
    let frame = 0;
    const see = (): void => {
      stage.style.setProperty("--dock", `${dock.offsetHeight}px`);
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => open?.scrollIntoView({ block: "nearest" }));
    };
    const watch = new ResizeObserver(see);
    watch.observe(dock);
    if (open) watch.observe(open);
    window.addEventListener("resize", see);
    return () => { watch.disconnect(); window.removeEventListener("resize", see); window.cancelAnimationFrame(frame); };
  }, [active, keys]);

  const verify = useCallback<Verify>((texts) => engine.current!.check(parseLines(texts)), []);
  const press = (k: Key): void => {
    if (k.run) { field.current?.command(k.run); return; }
    if (!k.put) return;
    const line = latest.current.find((l) => l.id === active);
    const usual = course === "space" && [...(task?.given ?? []), ...lines.map((l) => l.text)].some((s) => /(?<![a-z])t(?![a-z])/i.test(s.replace(/\\[a-z]+/g, " "))) ? "t" : "x";
    field.current?.insert(k.start && !line?.text.trim() ? k.start : k.put, k.fill ? usual : undefined);
  };
  const word = (v: Verdict): string => (v.status === "given" ? (v.code === "definition" ? t.definition : v.code === "assumption" ? t.assumption : ["expression", "path"].includes(v.code) ? t.sideNote : t.given) : t[v.status]);
  const perfect = finished && !finished.wrong && !finished.doubt && finished.steps > 0;
  const label = (n: number): string => (task ? t.line(n) : t.lineLabel(n));
  const empty = (i: number): string => (task ? (i ? t.askStep : t.askFirst) : i ? t.askStep : t.askQuestion);
  const at = lines.findIndex((l) => l.id === active);

  return (
    <div className={`stage${keys && active !== null ? " with-keys" : ""}`}>
      <div className="page" ref={page}>
        {title && <div className="page-title">{title}</div>}
        <ol className="lines">
          {lines.map((l, i) => {
            const p = parsed.get(l.id) ?? null;
            const v = verdicts[l.id];
            const open = l.id === active;
            const m = marks.get(l.id);
            return (
              <li key={l.id} data-line={`${uid}${l.id}`} className={`line${v ? ` is-${v.status}` : ""}${open ? " is-open" : ""}`}>
                <div className="side"><span className="number">{i + 1}</span><span className="mark" aria-hidden="true" />{v && <span className="word">{word(v)}</span>}</div>
                <div className="ink">
                  {open ? (
                    <>
                      <MathField key={l.id} ref={field} ownKeys={keys} lang={lang} value={l.text} course={course} label={label(i + 1)} placeholder={empty(i)} autoFocus={run !== "" || lines.length > 1 || start.length > 0}
                        onChange={(s) => change(l.id, s)} onEnter={() => enter(l.id)} onEmptyDelete={() => lines.length > 1 && remove(l.id)} onPasteLines={(s) => paste(l.id, s)} onCheck={() => void check()}
                        onMove={(d) => { const q = lines[i + d]; if (q) setActive(q.id); }} />
                      {lines.length > 1 && <button type="button" className="drop" aria-label={`${t.removeLine}: ${t.line(i + 1)}`} onClick={() => remove(l.id)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg></button>}
                    </>
                  ) : (
                    <button type="button" className={l.text.length > 70 ? "written long-line" : "written"} onClick={() => { setActive(l.id); setKeys(true); }}>
                      <span className="away">{label(i + 1)}, {t.openLine}: </span>
                      {p?.ok ? <Maths block tex={m ? markedLatex(p.stmt, m, WORDS[lang]) : lineLatex(p.stmt, lang)} /> : l.text.trim() ? (l.text.includes("\\") ? <Maths block tex={l.text.replace(/\\placeholder(\[[^\]]*\])?\{[^{}]*\}/g, "\\square ")} /> : <span className="raw">{l.text}</span>) : <span className="empty">{empty(i)}</span>}
                    </button>
                  )}
                  {p && !p.ok && !open && <p className="cant-read">{t.readsAs}: <Rich text={parseText(p.code, p.detail, lang)} /></p>}
                  {v?.status === "unsure" && v.code !== "unread" && <p className="aside"><Rich text={unsureText(v, lang)} /></p>}
                  {v && noteText(v, lang).map((s) => <p key={s} className="aside"><Rich text={s} /></p>)}
                </div>
                {v?.status === "wrong" && m && (
                  <div className={written ? "answer shown" : "answer"}>
                    <Correction key={run} v={v} trap={v.trap !== undefined ? task?.traps?.[v.trap]?.[lang] : undefined} marks={m} n={i + 1} lead={p?.ok ? p.stmt.lead : null} lang={lang}
                      onFix={() => {
                        setActive(l.id);
                        setKeys(true);
                        // when the whole side is wrong it is selected, so the next key replaces it
                        const r = p?.ok && p.stmt.or.length === 1 && p.stmt.or[0].length === 1 ? p.stmt.or[0][0] : null;
                        const side = r && r.e.length > 1 ? r.e[r.e.length - 1] : null;
                        if (side && m.parts.has(side)) window.setTimeout(() => field.current?.select(toLatex(side)), 350);
                      }}
                      onWrite={(tex) => { change(l.id, tex); setActive(l.id); window.setTimeout(() => void check(), 60); }} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {perfect && written && <div className="praise"><p className="stamp">{t.praise[finished.lines.length % 3]}</p><p>{(course ? t.allTrue : t.allRightMore)(finished.steps)}{task && ` ${t.onlyWritten}`}</p></div>}
        {finished && written && children?.(finished, verify)}
        <Pen orders={orders} run={run} onDone={() => { setWritten(true); if (wrongIndex >= 0) page.current?.querySelector(".is-wrong")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }} />
      </div>

      <div className="dock">
        <p className="status" role="status" aria-live="polite">{busy ? (state === "loading" ? `${t.preparing}…${percent ? ` %${percent}` : ""}` : slow ? t.slow : `${t.checking}…`) : message}</p>
        {keys && active !== null && <Keyboard key={course ?? "usual"} course={course} lang={lang} onKey={press} onDelete={() => field.current?.command("deleteBackward")} onUndo={() => field.current?.command("undo")} onEnter={() => enter(active)} pieces={pieces} onPiece={take} first={at === 0} />}
        <div className="bar">
          {!busy && active !== null && <button type="button" className="toggle" aria-expanded={keys} onClick={() => setKeys(!keys)}>{keys ? t.hideKeys : t.showKeys}</button>}
          {busy ? <button type="button" onClick={() => { if (Date.now() - askedAt.current > 500) engine.current?.stop(); }}>{t.stop}</button>
            : state === "failed" ? <button type="button" className="main" onClick={() => { setMessage(""); void check(); }}>{t.retry}</button>
              : <button type="button" className="main" onClick={() => void check()} disabled={filled.length < 1}>{checkedOnce.current ? t.again : t.check}</button>}
        </div>
      </div>
    </div>
  );
}
