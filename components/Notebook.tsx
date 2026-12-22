"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Engine } from "../lib/engine.ts";
import type { EngineState } from "../lib/engine.ts";
import type { Lang } from "../lib/kinds.ts";
import { parseLine } from "../lib/math/parse.ts";
import { fixLatex, kindText, lineLatex, noteText, parseText, proofSentences, unsureText } from "../lib/messages.ts";
import type { Verdict } from "../lib/messages.ts";
import { EXAMPLES, KEYS, TEXT } from "../lib/site.ts";
import { Mark, Underline } from "./Marks.tsx";
import { Maths, Rich } from "./Maths.tsx";

type Row = { id: number; text: string };
const MAX_ROWS = 30;
let nextId = 100;
const row = (text = ""): Row => ({ id: nextId++, text });

export function Notebook({ lang }: { lang: Lang }) {
  const t = TEXT[lang];
  const [rows, setRows] = useState<Row[]>([{ id: 1, text: "" }, { id: 2, text: "" }]);
  const [verdicts, setVerdicts] = useState<Record<number, Verdict>>({});
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [state, setState] = useState<EngineState>("idle");
  const [message, setMessage] = useState("");
  const [example, setExample] = useState<string | null>(null);
  const [opened, setOpened] = useState<{ hint: boolean; fix: boolean }>({ hint: false, fix: false });
  const engine = useRef<Engine | null>(null);
  const fields = useRef(new Map<number, HTMLInputElement>());
  const active = useRef<number>(1);
  const focusNext = useRef<{ id: number; at?: number } | null>(null);
  const summary = useRef<HTMLParagraphElement>(null);
  const uid = useId();

  useEffect(() => {
    engine.current = new Engine(setState);
    return () => engine.current?.stop();
  }, []);
  useEffect(() => {
    const f = focusNext.current;
    if (!f) return;
    focusNext.current = null;
    const el = fields.current.get(f.id);
    if (el) { el.focus(); if (f.at !== undefined) el.setSelectionRange(f.at, f.at); }
  });

  const parsed = useMemo(() => new Map(rows.map((r) => [r.id, r.text.trim() ? parseLine(r.text) : null])), [rows]);
  const filled = rows.filter((r) => r.text.trim());
  const wrongId = rows.find((r) => verdicts[r.id]?.status === "wrong")?.id;

  const reset = useCallback(() => { setVerdicts({}); setMessage(""); setOpened({ hint: false, fix: false }); }, []);

  function change(id: number, text: string): void {
    setRows((old) => old.map((r) => (r.id === id ? { ...r, text } : r)));
    setExample(null);
    reset();
  }
  function insertAfter(id: number, texts: string[] = [""]): void {
    const added = texts.slice(0, MAX_ROWS).map((x) => row(x));
    setRows((old) => {
      const i = old.findIndex((r) => r.id === id);
      return [...old.slice(0, i + 1), ...added, ...old.slice(i + 1)].slice(0, MAX_ROWS);
    });
    reset();
    if (added.length) focusNext.current = { id: added[added.length - 1].id };
  }
  function remove(id: number): void {
    const i = rows.findIndex((r) => r.id === id);
    const left = rows.filter((r) => r.id !== id);
    if (!left.length) left.push(row());
    setRows(left);
    reset();
    const to = left[Math.max(0, i - 1)];
    focusNext.current = { id: to.id, at: to.text.length };
  }
  function onKey(e: React.KeyboardEvent<HTMLInputElement>, r: Row, i: number): void {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void run(); return; }
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const next = rows[i + 1];
      if (next && !next.text) fields.current.get(next.id)?.focus(); else if (rows.length < MAX_ROWS) insertAfter(r.id);
    } else if (e.key === "ArrowDown" && rows[i + 1]) { e.preventDefault(); fields.current.get(rows[i + 1].id)?.focus(); }
    else if (e.key === "ArrowUp" && rows[i - 1]) { e.preventDefault(); fields.current.get(rows[i - 1].id)?.focus(); }
    else if (e.key === "Backspace" && !r.text && rows.length > 1) { e.preventDefault(); remove(r.id); }
  }
  function onPaste(e: React.ClipboardEvent<HTMLInputElement>, r: Row): void {
    const text = e.clipboardData.getData("text");
    if (!/\n/.test(text.trim())) return;
    e.preventDefault();
    const parts = text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, MAX_ROWS);
    const added = parts.slice(1).map((x) => row(x));
    setRows((old) => {
      const i = old.findIndex((q) => q.id === r.id);
      return [...old.slice(0, i), { ...r, text: r.text + parts[0] }, ...added, ...old.slice(i + 1).filter((q) => q.text)].slice(0, MAX_ROWS);
    });
    setExample(null);
    reset();
    if (added.length) focusNext.current = { id: added[added.length - 1].id };
  }
  function press(put: string, back: number): void {
    const el = fields.current.get(active.current) ?? fields.current.get(rows[0].id);
    if (!el) return;
    const id = active.current;
    const a = el.selectionStart ?? el.value.length;
    const b = el.selectionEnd ?? a;
    const chosen = el.value.slice(a, b);
    const word = lang === "en" ? put.replace("veya", "or") : put;
    // selected text goes inside the brackets the key brings
    const text = chosen && back ? word.slice(0, word.length - back) + chosen + word.slice(word.length - back) : word;
    const value = el.value.slice(0, a) + text + el.value.slice(b);
    change(fields.current.has(id) ? id : rows[0].id, value);
    focusNext.current = { id: fields.current.has(id) ? id : rows[0].id, at: a + text.length - back };
  }
  function open(id: string): void {
    const x = EXAMPLES.find((q) => q.id === id)!;
    engine.current?.warm();
    setRows(((lang === "en" && x.en) || x.lines).map((s) => row(s)));
    reset();
    setExample(id);
  }
  function clear(): void {
    const first = row();
    setRows([first, row()]);
    setExample(null);
    reset();
    focusNext.current = { id: first.id };
  }

  async function run(): Promise<void> {
    if (busy) return;
    if (filled.length < 2) { setMessage(t.needTwo); return; }
    reset();
    setBusy(true);
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), 6000);
    const asked = rows;
    const out = await engine.current!.check(filled.map((r) => parsed.get(r.id)!));
    window.clearTimeout(timer);
    setBusy(false);
    setSlow(false);
    if (!out || out.length !== filled.length) {
      setMessage(engine.current!.state === "failed" ? t.failed : t.stopped);
      return;
    }
    setVerdicts(Object.fromEntries(filled.map((r, i) => [r.id, out[i]])));
    const bad = out.findIndex((v) => v.status === "wrong");
    const doubt = out.some((v) => v.status === "unsure");
    setMessage(bad >= 0 ? `${t.foundTitle(asked.findIndex((r) => r.id === filled[bad].id) + 1)}.` : doubt ? t.noneFound : `${t.allRight} ${t.allRightMore}`);
    requestAnimationFrame(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const target = bad >= 0 ? document.getElementById(`${uid}-note`) : summary.current;
      target?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    });
  }

  const label = (v: Verdict): string => (v.status === "given" ? (v.code === "definition" ? t.definition : v.code === "assumption" ? t.assumption : t.given) : t[v.status]);
  const prevTrusted = (id: number): number => rows.findIndex((r) => r.id === id);

  return (
    <div className="notebook">
      <div className="examples">
        <h2 id={`${uid}-ex`}>{t.examples}</h2>
        <ul aria-labelledby={`${uid}-ex`}>
          {EXAMPLES.map((x) => (
            <li key={x.id}><button type="button" className="plain" aria-pressed={example === x.id} onClick={() => open(x.id)}>{x.title[lang]}</button></li>
          ))}
        </ul>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); void run(); }} onFocus={() => engine.current?.warm()}>
        <div className="keys" role="group" aria-label={t.keys}>
          {KEYS.map((k) => {
            const shown = k.show === "veya" && lang === "en" ? "or" : k.show;
            return <button key={k.show} type="button" aria-label={shown === k[lang] ? undefined : `${shown} ${k[lang]}`} title={k[lang]} onPointerDown={(e) => e.preventDefault()} onClick={() => press(k.put, k.back)}>{shown}</button>;
          })}
        </div>

        <ol className="lines">
          {rows.map((r, i) => {
            const p = parsed.get(r.id) ?? null;
            const v = verdicts[r.id];
            const bad = v?.status === "wrong";
            const describe = [p && !p.ok ? `${uid}-e${r.id}` : "", v ? `${uid}-v${r.id}` : "", bad ? `${uid}-note` : ""].filter(Boolean).join(" ");
            return (
              <li key={r.id} className={v ? `row row-${v.status}` : "row"}>
                <div className="margin" id={v ? `${uid}-v${r.id}` : undefined}>
                  <span className="number" aria-hidden="true">{i + 1}</span>
                  {v && <Mark status={v.status} label={label(v)} />}
                </div>
                <div className="ink">
                  <div className="field">
                    <input
                      ref={(el) => { if (el) fields.current.set(r.id, el); else fields.current.delete(r.id); }}
                      type="text" value={r.text} aria-label={t.lineInput(i + 1)} aria-describedby={describe || undefined} aria-invalid={p && !p.ok ? true : undefined}
                      placeholder={i < 2 ? t.placeholder[i] : ""} maxLength={400}
                      autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="next"
                      onFocus={() => { active.current = r.id; }} onChange={(e) => change(r.id, e.target.value)} onKeyDown={(e) => onKey(e, r, i)} onPaste={(e) => onPaste(e, r)} />
                    {rows.length > 1 && <button type="button" className="remove" aria-label={t.remove(i + 1)} onClick={() => remove(r.id)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg></button>}
                  </div>
                  {p?.ok && <div className="preview" tabIndex={-1}><span className="written"><Maths block tex={lineLatex(p.stmt, lang)} />{bad && <Underline />}</span></div>}
                  {p && !p.ok && <p className="cant-read" id={`${uid}-e${r.id}`}><Rich text={parseText(p.code, p.detail, lang)} /></p>}
                </div>
                {v && note(v)}
                {bad && (
                  <div className="note" id={`${uid}-note`}>
                    <h3>{t.foundTitle(i + 1)}</h3>
                    {proofSentences(v, prevTrusted(r.id), lang).map((s) => <p key={s}><Rich text={s} /></p>)}
                    <div className="steps">
                      {!opened.hint && <button type="button" onClick={() => setOpened({ hint: true, fix: false })}>{t.hint}</button>}
                      {opened.hint && hint(v)}
                      {opened.hint && !opened.fix && <button type="button" onClick={() => setOpened({ hint: true, fix: true })}>{t.showFix}</button>}
                      {opened.fix && fix(v, p?.ok ? p.stmt.lead : null)}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <div className="actions">
          <button type="submit" className="check" disabled={busy}>{busy ? t.checking : t.check}</button>
          {busy && <button type="button" onClick={() => engine.current?.stop()}>{t.stop}</button>}
          {!busy && rows.length < MAX_ROWS && <button type="button" onClick={() => insertAfter(rows[rows.length - 1].id)}>{t.add}</button>}
          {!busy && filled.length > 0 && <button type="button" onClick={clear}>{t.clear}</button>}
        </div>
        <p className={`summary${wrongId !== undefined ? " summary-wrong" : ""}`} ref={summary} role="status" aria-live="polite">
          {busy ? (state === "loading" ? `${t.loading}…` : slow ? t.slow : `${t.checking}…`) : message}
          {!busy && Object.values(verdicts).some((v) => v.status === "skipped") && <span className="after"> {t.after}</span>}
        </p>
        {state === "failed" && !busy && <button type="button" onClick={() => { setMessage(""); engine.current?.warm(); }}>{t.retry}</button>}
        {state === "loading" && !busy && <p className="engine">{t.loading}…</p>}
      </form>
    </div>
  );

  function note(v: Verdict) {
    if (v.status === "unsure" && v.code !== "unread") return <p className="aside aside-unsure"><Rich text={unsureText(v, lang)} /></p>;
    const notes = noteText(v, lang);
    return notes.length ? <div className="aside">{notes.map((n) => <p key={n}><Rich text={n} /></p>)}</div> : null;
  }
  function hint(v: Verdict) {
    const k = kindText(v, lang);
    return k ? <p className="hint"><strong><Rich text={k.name} />.</strong> <Rich text={k.hint} /></p> : <p className="hint">{t.noKind}</p>;
  }
  function fix(v: Verdict, lead: string | null) {
    const tex = fixLatex(v, lead, lang);
    return tex ? <div className="fix"><p>{t.fixTitle}</p><Maths block tex={tex} /></div> : <p className="hint">{t.noFix}</p>;
  }
}
