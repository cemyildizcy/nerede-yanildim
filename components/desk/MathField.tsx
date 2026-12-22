"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { MathfieldElement } from "mathlive";
import type { Lang } from "../../lib/kinds.ts";
import { WORDS } from "../../lib/messages.ts";
import { editLatex } from "../../lib/math/latex.ts";
import type { Course } from "../../lib/math/ast.ts";
import { parseLine } from "../../lib/math/parse.ts";

export type FieldHandle = { insert: (tex: string, fill?: string) => void; /** selects a side of the line so that the next key replaces it */ select: (tex: string) => void; command: (name: string) => void; focus: () => void };
type Props = {
  value: string; course?: Course; label: string; lang: Lang; describedBy?: string; ownKeys: boolean; placeholder: string; autoFocus: boolean;
  onChange: (v: string) => void; onEnter: () => void; onMove: (d: -1 | 1) => void; onEmptyDelete: () => void; onPasteLines: (lines: string[]) => void; onCheck: () => void;
  ref?: React.Ref<FieldHandle>;
};

let loading: Promise<typeof import("mathlive")> | null = null;
export function loadEditor(): Promise<typeof import("mathlive")> {
  loading ??= import("mathlive").then((m) => {
    m.MathfieldElement.fontsDirectory = null; // the page already has these fonts through KaTeX
    m.MathfieldElement.soundsDirectory = null;
    return m;
  }).catch((e) => { loading = null; throw e; }); // a broken download is asked for again the next time
  return loading;
}

/** the letter is only waiting while it is still selected; after a tap somewhere else it is an ordinary letter */
const waiting = (mf: MathfieldElement, letter: string | null): string | null => (letter && !mf.selectionIsCollapsed && mf.getValue(mf.selection, "latex") === letter ? letter : null);
const end = (mf: MathfieldElement): number => Math.max(...mf.selection.ranges.flat());

/** What a line opens with: typed syntax is turned into maths, LaTeX stays as it is. */
export function toEditor(text: string, lang: Lang, course?: Course): string {
  if (!text.trim() || text.includes("\\")) return text;
  const p = parseLine(text, course);
  return p.ok ? editLatex(p.stmt, WORDS[lang]) : text;
}

const SHORTCUTS = {
  int: "\\int", lim: "\\lim", sum: "\\sum", sqrt: "\\sqrt{#?}", arcsin: "\\arcsin", arccos: "\\arccos", arctan: "\\arctan", inf: "\\infty", det: "\\det", ord: "\\operatorname{ord}", ebob: "\\operatorname{ebob}", ekok: "\\operatorname{ekok}", sgn: "\\operatorname{sgn}", ker: "\\ker", kappa: "\\kappa", mod: "\\bmod",
  "+-": "\\pm", "->": "\\to", veya: "\\text{ veya }", "çözüm yok": "\\text{çözüm yok}",
};

export function MathField(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const field = useRef<MathfieldElement | null>(null);
  const text = useRef<HTMLInputElement>(null);
  const now = useRef(p);
  /** the letter that was put into sin( ) by itself and is still selected */
  const filled = useRef<string | null>(null);
  /** a wrong side is selected: the next key takes its place instead of going around it */
  const swap = useRef(false);
  now.current = p;
  const [state, setState] = useState<"loading" | "visual" | "text">("loading");

  useEffect(() => {
    let alive = true;
    loadEditor().then((m) => {
      if (!alive || !host.current) return;
      const mf = new m.MathfieldElement();
      host.current.replaceChildren(mf); // most settings only exist once it is in the page
      mf.mathVirtualKeyboardPolicy = "manual";
      mf.popoverPolicy = "off";
      mf.environmentPopoverPolicy = "off";
      mf.smartFence = true;
      mf.scriptDepth = 4;
      mf.menuItems = [];
      // MathLive's own shortcuts turn words into symbols ("in", "or", "to"); keep only the signs, and ours
      mf.inlineShortcuts = { "<=": "\\le", ">=": "\\ge", "!=": "\\ne", pi: "\\pi", theta: "\\theta", lambda: "\\lambda", alpha: "\\alpha", beta: "\\beta", sigma: "\\sigma", tau: "\\tau", sin: "\\sin", cos: "\\cos", tan: "\\tan", cot: "\\cot", sec: "\\sec", csc: "\\csc", ln: "\\ln", log: "\\log", exp: "\\exp", ...SHORTCUTS };
      mf.value = toEditor(now.current.value, now.current.lang, now.current.course);
      mf.setAttribute("aria-label", now.current.label);
      if (now.current.placeholder) mf.setAttribute("placeholder", `\\text{${now.current.placeholder}}`);
      mf.addEventListener("input", () => now.current.onChange(mf.getValue("latex")));
      mf.addEventListener("keydown", (e) => {
        // the box the cursor is in: "superscript", "subscript", "below" (a denominator) or "body"
        const branch = (): unknown => (mf as unknown as { _mathfield?: { model: { at(i: number): { parentBranch?: unknown } | undefined } } })._mathfield?.model.at(mf.position)?.parentBranch;
        if (e.key === " " && !e.ctrlKey && !e.metaKey && !e.altKey) {
          // MathLive's space jumps out of a bracket; a student's space only finishes an exponent, an index or a denominator
          e.preventDefault();
          e.stopPropagation();
          mf.executeCommand("complete");
          if (["superscript", "subscript", "below"].includes(String(branch()))) mf.executeCommand("moveAfterParent");
          else mf.insert("\\:"); // a visible, harmless space the parser reads as one
          now.current.onChange(mf.getValue("latex"));
          return;
        }
        // int_0^1, f_x, f_xy, [x^2/2]: an index ends at anything but a letter or a digit, a closing bracket or a comma ends the box it is typed in
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          const at = String(branch());
          if (at === "subscript" && !/^[\p{L}\p{N}(]$/u.test(e.key) || (at === "superscript" || at === "below") && /^[\])},;]$/.test(e.key)) { mf.executeCommand("complete"); mf.executeCommand("moveAfterParent"); }
          // MathLive takes "?" for an empty box and "|" for an opening fence that swallows the rest
          if (e.key === "?" || e.key === "|") { e.preventDefault(); e.stopPropagation(); mf.insert(e.key === "?" ? "\\text{?}" : "\\vert "); now.current.onChange(mf.getValue("latex")); return; }
        }
        if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (e.ctrlKey || e.metaKey) now.current.onCheck(); else now.current.onEnter(); }
        else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey) {
          // inside a fraction the arrow moves in the formula; when it can't, it goes to the next line
          const at = mf.position, d = e.key === "ArrowUp" ? -1 : 1;
          window.setTimeout(() => { if (field.current === mf && mf.position === at) now.current.onMove(d); }, 0);
        }
        else if (e.key === "Backspace" && !mf.value) { e.preventDefault(); now.current.onEmptyDelete(); }
      }, { capture: true });
      mf.addEventListener("paste", (e) => {
        const raw = e.clipboardData?.getData("text/plain") ?? "";
        const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        if (!lines.length) return;
        e.preventDefault();
        e.stopPropagation();
        if (lines.length > 1) now.current.onPasteLines(lines);
        else { mf.insert(toEditor(lines[0], now.current.lang, now.current.course)); now.current.onChange(mf.getValue("latex")); }
      }, { capture: true });
      field.current = mf;
      setState("visual");
    }).catch(() => { if (alive) setState("text"); });
    return () => { alive = false; field.current = null; };
  }, []);

  useEffect(() => {
    const mf = field.current;
    // changed from outside, for example by "write this line"
    if (mf && mf.getValue("latex") !== p.value && toEditor(p.value, p.lang, p.course) !== mf.getValue("latex")) mf.value = toEditor(p.value, p.lang, p.course);
  }, [p.value, p.lang, p.course]);
  // on a phone our keyboard replaces the system one; when ours is closed the system one may come
  useEffect(() => {
    const sink = field.current?.shadowRoot?.querySelector("[part=keyboard-sink]");
    if (!sink) return;
    if (p.ownKeys && window.matchMedia("(pointer: coarse)").matches) sink.setAttribute("inputmode", "none"); else sink.setAttribute("inputmode", "text");
  }, [p.ownKeys, state]);
  const had = useRef(false);
  useEffect(() => {
    if (state === "text" && now.current.autoFocus) text.current?.focus();
    // a hidden field can't take the cursor, so this waits until the visual one is on the page
    if (state === "visual" && (now.current.autoFocus || had.current)) { field.current?.focus(); field.current?.executeCommand("moveToMathfieldEnd"); }
  }, [state]);

  useImperativeHandle(p.ref, () => ({
    insert(tex, fill) {
      const mf = field.current;
      if (!mf) { now.current.onChange(now.current.value + tex.replace(/#[@?0]/g, "")); return; }
      mf.focus();
      const letter = waiting(mf, filled.current);
      filled.current = null;
      if (letter && /^(?:[+=,-]|\\(?:cdot|times|pm|equiv|cong)(?![a-z]))/.test(tex)) { mf.position = end(mf); mf.executeCommand("moveAfterParent"); } // sin t and then +
      else if (letter && /^\d$/.test(tex)) tex += letter; // sin 2t
      if (swap.current && !mf.selectionIsCollapsed) tex = tex.replace(/#[@0]/g, "#?");
      swap.current = false;
      const empty = mf.selectionIsCollapsed || /^\\placeholder/.test(mf.getValue(mf.selection, "latex"));
      mf.insert(fill && empty ? tex.replace("#0", "#?") : tex, { selectionMode: "placeholder", focus: true });
      if (fill && empty) { mf.insert(fill, { selectionMode: "item" }); filled.current = fill; }
      now.current.onChange(mf.getValue("latex"));
    },
    select(tex) {
      const mf = field.current;
      if (!mf) return;
      const same = (s: string): string => s.replace(/\\(?:left|right|mleft|mright)|[\s{}]|\\[,;]/g, "");
      for (let i = mf.lastOffset - 1; i >= 0; i--) {
        if (same(mf.getValue(i, mf.lastOffset, "latex")) === same(tex)) { mf.selection = { ranges: [[i, mf.lastOffset]] }; swap.current = true; return; }
      }
    },
    command(name) {
      const mf = field.current;
      if (!mf) { if (name === "deleteBackward") now.current.onChange(now.current.value.slice(0, -1)); return; }
      mf.focus();
      const letter = waiting(mf, filled.current);
      filled.current = null;
      swap.current = false;
      if (name === "jump") {
        // to the next empty box when this place is finished, otherwise one step
        mf.position = end(mf);
        const rest = (): string => mf.getValue(mf.position, mf.lastOffset, "latex");
        const box = (): boolean => mf.getValue("latex").includes("\\placeholder") && rest().includes("\\placeholder");
        if (letter && box()) { mf.executeCommand("moveToNextPlaceholder"); return; }
        if (letter) { mf.executeCommand("moveAfterParent"); return; }
        if (box() && /^\s*[,=]/.test(rest())) { mf.executeCommand("moveToNextPlaceholder"); return; }
        mf.executeCommand("moveToNextChar");
        if (box() && /^\s*=/.test(rest())) mf.executeCommand("moveToNextPlaceholder");
        return;
      }
      const before = mf.getValue("latex");
      mf.executeCommand(name as "deleteBackward");
      if (name === "deleteBackward") {
        // stepping into an empty box is not deleting: go on until something is gone, and take a frame of empty boxes as a whole
        for (let k = 0; k < 8 && before && mf.getValue("latex") === before; k++) mf.executeCommand("deleteBackward");
        const left = mf.getValue("latex").replace(/\\placeholder(?:\[[^\]]*\])?\{[^{}]*\}/g, "").replace(/\\(?:left|right|sqrt|frac|sin|cos|langle|rangle|lbrace|rbrace|vert)(?![a-z])|[\\{}()[\],|\s]/g, "");
        if (!left && mf.getValue("latex")) mf.value = "";
      }
      now.current.onChange(mf.getValue("latex"));
    },
    focus() { (field.current ?? text.current)?.focus(); },
  }), []);

  return (
    <div className="field">
      <div ref={host} className="visual" hidden={state !== "visual"} />
      {state !== "visual" && (
        // works before the visual editor has arrived, and instead of it when it can't be loaded
        <input ref={text} type="text" value={p.value} aria-label={p.label} aria-describedby={p.describedBy} placeholder={p.placeholder} maxLength={400}
          autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} autoFocus={p.autoFocus}
          onFocus={() => { had.current = true; }} onChange={(e) => p.onChange(e.target.value)}
          onPaste={(e) => { const lines = e.clipboardData.getData("text").split(/\r?\n/).map((s) => s.trim()).filter(Boolean); if (lines.length > 1) { e.preventDefault(); p.onPasteLines(lines); } }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (e.ctrlKey || e.metaKey) p.onCheck(); else p.onEnter(); }
            else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); p.onMove(e.key === "ArrowUp" ? -1 : 1); }
            else if (e.key === "Backspace" && !p.value) { e.preventDefault(); p.onEmptyDelete(); }
          }} />
      )}
    </div>
  );
}
