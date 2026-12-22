"use client";

// Draws the two lines of a mistake and lets the student slide a value along them.
import { useId, useMemo, useRef, useState } from "react";
import type { Lang } from "../../lib/kinds.ts";
import { compile } from "../../lib/math/evaluate.ts";
import { symbol } from "../../lib/math/latex.ts";
import type { Graph as Data, Range } from "../../lib/messages.ts";
import { T } from "../../lib/words.ts";
import { Maths, Rich } from "../Maths.tsx";

const W = 520, H = 300, PAD = 14, FLOOR = 24;
type F = (x: number) => number;
const near = (v: number): string => (Math.abs(v) < 0.005 ? "0" : Math.abs(v) >= 1000 || Math.abs(v) < 0.05 ? v.toPrecision(2) : String(Math.round(v * 100) / 100)).replace(".", ",");

function step(span: number): number {
  const raw = span / 6, p = 10 ** Math.floor(Math.log10(raw)), k = raw / p;
  return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p;
}

/** Path of f, broken where it is undefined or jumps. */
function path(f: F, x0: number, x1: number, y0: number, y1: number, X: F, Y: F): string {
  let out = "", down = false, before = NaN;
  const n = 360, tall = (y1 - y0) * 3;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = f(x);
    const ok: boolean = Number.isFinite(y) && y > y0 - tall && y < y1 + tall && !(down && Math.abs(y - before) > (y1 - y0) * 1.2);
    if (ok) { out += `${down ? "L" : "M"}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`; before = y; }
    down = ok;
  }
  return out;
}

function frame(d: Data, fs: F[]): { x0: number; x1: number; y0: number; y1: number } {
  let c = d.at ?? 0, r = 4;
  if (d.kind === "equation") {
    const marks = [...(d.roots ?? []), ...(Array.isArray(d.got) ? d.got : [])];
    if (marks.length) { const lo = Math.min(...marks), hi = Math.max(...marks); c = (lo + hi) / 2; r = Math.max(2, (hi - lo) * 0.75 + 1); }
  } else if (d.kind === "limit") { if (d.far) { c = d.far * 15; r = 15; } else { c = d.to ?? 0; r = 3; } }
  else if (d.kind === "area") {
    const lo = d.lo ?? (d.hi ?? 0) - 6, hi = d.hi ?? (d.lo ?? 0) + 6;
    c = (lo + hi) / 2; r = Math.max(0.6, Math.abs(hi - lo) * 0.62);
  } else if (Math.abs(c) < 3) c = 0; 
  const x0 = c - r, x1 = c + r;
  const vals: number[] = [];
  for (const f of fs) for (let i = 0; i <= 120; i++) { const v = f(x0 + ((x1 - x0) * i) / 120); if (Number.isFinite(v)) vals.push(v); }
  vals.sort((a, b) => a - b);
  const q = (p: number): number => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] ?? 0;
  let y0 = q(0.06), y1 = q(0.9);
  if (d.at != null) for (const f of fs) { const v = f(d.at); if (Number.isFinite(v) && Math.abs(v) < 60) { y0 = Math.min(y0, v); y1 = Math.max(y1, v); } }
  if (d.kind === "equation") for (const m of d.roots ?? []) { const v = fs[0](m); if (Number.isFinite(v)) { y0 = Math.min(y0, v); y1 = Math.max(y1, v); } }
  if (d.kind === "limit") for (const v of [d.value, typeof d.got === "number" ? d.got : null]) if (typeof v === "number") { y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  y0 = Math.min(y0, 0); y1 = Math.max(y1, 0);
  if (y1 - y0 < 1e-6) { y0 -= 1; y1 += 1; }
  const m = (y1 - y0) * 0.14;
  return { x0, x1, y0: y0 - m, y1: y1 + m };
}

/** Solution sets of an inequality on two number lines. */
function Ranges({ d, lang }: { d: Data; lang: Lang }) {
  const t = T[lang], good = d.good ?? [], got = d.gotten ?? [];
  const ends = [...good, ...got].flatMap((r) => [r[0], r[1]]).filter((v): v is number => v !== null).concat(d.at ?? 0);
  const lo = Math.min(...ends), hi = Math.max(...ends), pad = Math.max(1.5, (hi - lo) * 0.35);
  const x0 = lo - pad, x1 = hi + pad, s = step(x1 - x0);
  const X = (v: number): number => 20 + ((v - x0) / (x1 - x0)) * (W - 40);
  const bar = (list: Range[], y: number, c: string) => list.map((r, i) => (
    <g key={i} className={c}>
      <path d={`M${X(r[0] ?? x0)} ${y}H${X(r[1] ?? x1)}`} />
      {r[0] !== null && <circle cx={X(r[0])} cy={y} r={7} className={r[2] ? "closed" : "open"} />}
      {r[1] !== null && <circle cx={X(r[1])} cy={y} r={7} className={r[3] ? "closed" : "open"} />}
    </g>));
  const marks: number[] = [];
  for (let v = Math.ceil(x0 / s) * s; v <= x1; v += s) marks.push(Math.abs(v) < s / 1e6 ? 0 : v);
  return (
    <figure className="graph">
      <svg viewBox={`0 0 ${W} 190`} role="img" aria-label={t.graphText.ranges}>
        <g className="ranges">
          <path className="axis" d={`M12 62H${W - 12}M12 132H${W - 12}`} />
          {bar(good, 62, "first")}{bar(got, 132, "second")}
          {d.at != null && <path className="false" d={`M${X(d.at)} 34V150`} />}
        </g>
        <text x={14} y={28} className="note-text blue">{t.theProblem}</text><text x={14} y={104} className="note-text">{t.thisLine}</text>
        {d.at != null && <text x={X(d.at)} y={24} textAnchor="middle" className="note-text">{`${d.x} = ${near(d.at)}`}</text>}
        {marks.map((v) => <text key={v} x={X(v)} y={178} textAnchor="middle">{near(v)}</text>)}
      </svg>
      <figcaption>{t.graphText.ranges}</figcaption>
    </figure>
  );
}

export function Graph({ d, lang }: { d: Data; lang: Lang }) {
  return d.kind === "ranges" ? <Ranges d={d} lang={lang} /> : <Curves d={d} lang={lang} />;
}

function Curves({ d, lang }: { d: Data; lang: Lang }) {
  const t = T[lang];
  const uid = useId();
  const box = useRef<SVGSVGElement>(null);
  const g = useMemo(() => {
    const a = compile(d.a, d.x);
    if (!a) return null;
    const b = d.b ? compile(d.b, d.x) : null;
    if ((d.kind === "two" || d.kind === "equation") && !b) return null;
    const fs = d.kind === "shifted" ? [a, (v: number) => a(v) + 1.5, (v: number) => a(v) - 1.5] : b ? [a, b] : [a];
    const v = frame(d, d.kind === "limit" ? [a] : fs);
    const X = (x: number): number => PAD + ((x - v.x0) / (v.x1 - v.x0)) * (W - 2 * PAD);
    const Y = (y: number): number => PAD + ((v.y1 - y) / (v.y1 - v.y0)) * (H - PAD - FLOOR);
    return { a, b, fs, ...v, X, Y };
  }, [d]);
  const start = d.at ?? (d.kind === "limit" ? (d.far ? d.far * 6 : (d.to ?? 0) + 1.5) : d.kind === "equation" ? (d.roots?.find((q) => !(d.got as number[])?.some((z) => Math.abs(z - q) < 1e-6)) ?? d.roots?.[0] ?? 1) : 1);
  const [x, setX] = useState(start);
  if (!g) return null;

  const { X, Y, x0, x1, y0, y1 } = g;
  const slide = d.kind === "two" || d.kind === "limit" || d.kind === "equation";
  const names = d.kind === "equation" ? [t.leftSide, t.rightSide] : d.of === "derivative" ? [t.integrand, t.slope] : d.of === "answer" ? [t.integrand, t.answer] : [t.prevLine, t.thisLine];
  const va = g.a(x), vb = g.b ? g.b(x) : NaN;
  const sx = step(x1 - x0), sy = step(y1 - y0);
  const ticks = (a: number, b: number, s: number): number[] => { const out: number[] = []; for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) out.push(Math.abs(v) < s / 1e6 ? 0 : v); return out; };
  const ground = Math.min(H - FLOOR, Math.max(PAD, Y(0)));
  const say = (v: number): string => (Number.isFinite(v) ? near(v) : t.undefinedHere);
  const drag = (e: React.PointerEvent): void => {
    if (!slide || (e.type === "pointermove" && e.buttons === 0)) return;
    const r = box.current!.getBoundingClientRect();
    const v = x0 + (((e.clientX - r.left) / r.width) * W - PAD) / (W - 2 * PAD) * (x1 - x0);
    const snap = [...(d.roots ?? []), ...(d.to != null ? [d.to] : [])].find((q) => Math.abs(q - v) < (x1 - x0) * 0.018);
    setX(Math.min(x1, Math.max(x0, snap ?? Math.round(v * 20) / 20)));
  };
  const area = (f: F, lo: number, hi: number): string => {
    const pts: string[] = [];
    for (let i = 0; i <= 160; i++) { const p = lo + ((hi - lo) * i) / 160, v = f(p); if (Number.isFinite(v)) pts.push(`${X(p).toFixed(1)} ${Y(Math.max(y0 - (y1 - y0), Math.min(y1 + (y1 - y0), v))).toFixed(1)}`); }
    return pts.length ? `M${X(lo)} ${Y(0)}L${pts.join("L")}L${X(hi)} ${Y(0)}Z` : "";
  };
  const text = d.kind === "area" ? (d.endless ? t.graphText.endless : t.graphText.area) : d.kind === "two" ? t.graphText[d.of === "derivative" ? "derivative" : d.of === "answer" ? "answer" : "two"] : t.graphText[d.kind];
  const lostAt = d.kind === "equation" ? (d.roots ?? []).filter((q) => !(d.got as number[]).some((z) => Math.abs(z - q) < 1e-6)) : [];
  const falseAt = d.kind === "equation" ? (d.got as number[]).filter((q) => !(d.roots ?? []).some((z) => Math.abs(z - q) < 1e-6)) : [];

  return (
    <figure className="graph">
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}c`} className={slide ? "slides" : undefined} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={drag}>
        <defs><clipPath id={`${uid}k`}><rect x={PAD} y={PAD - 6} width={W - 2 * PAD} height={H - PAD - FLOOR + 10} /></clipPath></defs>
        <g className="net">
          {ticks(x0, x1, sx).map((v) => <path key={`x${v}`} d={`M${X(v)} ${PAD}V${H - FLOOR}`} />)}
          {ticks(y0, y1, sy).map((v) => <path key={`y${v}`} d={`M${PAD} ${Y(v)}H${W - PAD}`} />)}
        </g>
        <path className="axis" d={`M${PAD} ${ground}H${W - PAD}${x0 < 0 && x1 > 0 ? `M${X(0)} ${PAD}V${H - FLOOR}` : ""}`} />
        {ticks(x0, x1, sx).map((v) => <text key={v} x={X(v)} y={H - 7} textAnchor="middle">{near(v)}</text>)}
        <g clipPath={`url(#${uid}k)`}>
          {d.kind === "area" && <path className="area" d={area(g.a, Math.max(x0, d.lo ?? x0), Math.min(x1, d.hi ?? x1))} />}
          {d.kind === "two" && Number.isFinite(va) && Number.isFinite(vb) && <path className="between" d={`M${X(x)} ${Y(va)}V${Y(vb)}`} />}
          {d.kind === "shifted" && g.fs.slice(1).map((f, i) => <path key={i} className="curve ghost" d={path(f, x0, x1, y0, y1, X, Y)} />)}
          <path className="curve first" d={path(g.a, x0, x1, y0, y1, X, Y)} />
          {g.b && d.kind !== "limit" && <path className="curve second" d={path(g.b, x0, x1, y0, y1, X, Y)} />}
          {slide && <path className="hand" d={`M${X(x)} ${PAD}V${H - FLOOR}`} />}
          {slide && Number.isFinite(va) && <circle className="dot first" cx={X(x)} cy={Y(va)} r={6} />}
          {slide && d.kind !== "limit" && Number.isFinite(vb) && <circle className="dot second" cx={X(x)} cy={Y(vb)} r={6} />}
          {d.kind === "limit" && d.value != null && <path className="goal" d={`M${PAD} ${Y(d.value)}H${W - PAD}`} />}
          {d.kind === "limit" && typeof d.got === "number" && <path className="goal wrong" d={`M${PAD} ${Y(d.got)}H${W - PAD}`} />}
          {(d.roots ?? []).map((q) => <circle key={q} className={lostAt.includes(q) ? "root lost" : "root"} cx={X(q)} cy={Y(g.a(q))} r={lostAt.includes(q) ? 13 : 8} />)}
        </g>
        {lostAt.map((q) => <text key={q} className="note-text" x={Math.min(W - 74, Math.max(74, X(q)))} y={Math.max(24, Y(g.a(q)) - 22)} textAnchor="middle">{t.lostRoot}</text>)}
        {falseAt.map((q) => <g key={q}><path className="false" d={`M${X(q)} ${PAD}V${H - FLOOR}`} /><text className="note-text" x={Math.min(W - 74, Math.max(74, X(q)))} y={26} textAnchor="middle">{t.falseRoot}</text></g>)}
        {d.kind === "limit" && d.value != null && <text className="note-text blue" x={W - PAD - 4} y={Y(d.value) - 7} textAnchor="end">{`${t.trueValue} ${near(d.value)}`}</text>}
        {d.kind === "limit" && typeof d.got === "number" && <text className="note-text" x={PAD + 4} y={Y(d.got) - 7}>{`${t.yourValue} ${near(d.got)}`}</text>}
      </svg>
      {slide && (
        <label className="slider">
          <Maths tex={`${symbol(d.x)}=${near(x).replace(",", "{,}")}`} />
          <input type="range" min={x0} max={x1} step={0.05} value={x} aria-label={t.graphValue(d.x)} onChange={(e) => setX(Number(e.target.value))} />
        </label>
      )}
      {(d.kind === "two" || d.kind === "equation") && (
        <dl className="readout">
          <div className="first"><dt>{names[0]}</dt><dd>{say(va)}</dd></div>
          <div className="second"><dt>{names[1]}</dt><dd>{say(vb)}</dd></div>
          {d.kind === "two" && <div><dt>{t.gap}</dt><dd>{Number.isFinite(va) && Number.isFinite(vb) ? near(Math.abs(va - vb)) : "–"}</dd></div>}
        </dl>
      )}
      <figcaption id={`${uid}c`}><Rich text={text} /></figcaption>
    </figure>
  );
}
