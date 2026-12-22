"use client";

// The red pen: a layer over the page that writes ticks, circles and gaps as strokes.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type Order = { kind: "tick" | "circle" | "gap" | "cross" | "question"; target: string; key: string };
type Stroke = { key: string; d: string; kind: Order["kind"]; at: number; time: number };

/** same hand every time for the same key, a little different between keys */
function shake(key: string): () => number {
  let s = 7;
  for (const c of key) s = (s * 31 + c.charCodeAt(0)) % 100003;
  return () => { s = (s * 1103 + 12345) % 100003; return s / 100003 - 0.5; };
}

type Box = { x: number; y: number; w: number; h: number };

/** Where an element lies in the page's own coordinates, also when the page is turned a little. */
function place(el: Element, page: HTMLElement): Box {
  const b = el.getBoundingClientRect(), o = page.getBoundingClientRect();
  const m = new DOMMatrix(getComputedStyle(page).transform).inverse();
  const p = m.transformPoint({ x: b.left + b.width / 2 - (o.left + o.width / 2), y: b.top + b.height / 2 - (o.top + o.height / 2) });
  return { x: p.x + page.offsetWidth / 2 - b.width / 2, y: p.y + page.offsetHeight / 2 - b.height / 2, w: b.width, h: b.height };
}

function shape(kind: Order["kind"], { x, y, w, h }: Box, key: string): string {
  const r = shake(key);
  const f = (n: number): string => n.toFixed(1);
  if (kind === "tick") {
    const cx = x + w / 2, cy = y + h / 2, k = Math.min(w, h, 34) / 34;
    return `M${f(cx - 13 * k)} ${f(cy + (1 + r() * 3) * k)}q${f(6 * k)} ${f(5 * k)} ${f(9 * k)} ${f(12 * k)}q${f(6 * k)} ${f(-18 * k)} ${f(21 * k)} ${f((-29 + r() * 4) * k)}`;
  }
  if (kind === "question") {
    const cx = x + w / 2, cy = y + h / 2;
    return `M${f(cx - 7)} ${f(cy - 7)}c0-9 16-10 16 0c0 7-8 7-8 14m0 7l.2 1`;
  }
  if (kind === "cross") {
    const cx = x + w / 2, cy = y + h / 2;
    return `M${f(cx - 12)} ${f(cy - 11)}q12 11 23 24M${f(cx + 13)} ${f(cy - 12)}q-13 11-26 23`;
  }
  if (kind === "gap") {
    const cx = x + w / 2, by = y + h + 9;
    return `M${f(cx - 9)} ${f(by + 13)}Q${f(cx - 3)} ${f(by + 4)} ${f(cx)} ${f(by - 2)}Q${f(cx + 4)} ${f(by + 5)} ${f(cx + 10)} ${f(by + 12)}`;
  }
  // a circle drawn by hand: starts at the top right, overshoots its own beginning
  const px = Math.max(9, h * 0.22), py = Math.max(6, h * 0.16);
  const L = x - px, R = x + w + px, U = y - py, D = y + h + py, mx = (L + R) / 2, my = (U + D) / 2;
  const kx = (R - L) / 2 * 0.56, ky = (D - U) / 2 * 0.56;
  return `M${f(R - (R - L) * 0.2)} ${f(U + 1 + r() * 3)}C${f(mx)} ${f(U - 5)} ${f(L + 1)} ${f(U + 2)} ${f(L)} ${f(my + r() * 4)}`
    + `C${f(L - 1)} ${f(my + ky)} ${f(mx - kx)} ${f(D + 1)} ${f(mx + r() * 6)} ${f(D)}`
    + `C${f(mx + kx)} ${f(D)} ${f(R + 2)} ${f(my + ky)} ${f(R + 1)} ${f(my)}`
    + `C${f(R)} ${f(my - ky)} ${f(mx + kx)} ${f(U - 1)} ${f(mx - (R - L) * 0.12)} ${f(U + 4 + r() * 3)}`;
}

const TIME: Record<Order["kind"], number> = { tick: 260, circle: 760, gap: 320, cross: 380, question: 420 };

export function Pen({ orders, run, onDone, delay = 0 }: { orders: Order[]; run: string; onDone?: () => void; delay?: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const pen = useRef<HTMLImageElement>(null);
  // strokes belong to one run; a run is only played with its own strokes
  const [{ of, strokes }, setDrawn] = useState<{ of: string; strokes: Stroke[] }>({ of: "", strokes: [] });
  const played = useRef<string>("");
  const done = useRef(onDone);
  done.current = onDone;

  const measure = useCallback(() => {
    const page = svg.current?.parentElement;
    if (!page) return;
    let at = delay;
    const out: Stroke[] = [];
    for (const q of orders) {
      page.querySelectorAll(q.target).forEach((el, i) => {
        const b = place(el, page);
        if (!b.w && q.kind !== "gap") return;
        out.push({ key: `${q.key}-${i}`, kind: q.kind, d: shape(q.kind, b, q.key + i), at, time: TIME[q.kind] });
        at += TIME[q.kind] + 90;
      });
    }
    setDrawn((old) => (old.of === run && old.strokes.length === out.length && old.strokes.every((s, i) => s.d === out[i].d && s.key === out[i].key) ? old : { of: run, strokes: out }));
  }, [orders, delay, run]);

  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    const page = svg.current?.parentElement;
    if (!page) return;
    const seen = new ResizeObserver(measure);
    seen.observe(page);
    void document.fonts?.ready.then(measure);
    return () => seen.disconnect();
  }, [measure]);

  useEffect(() => {
    if (!run || of !== run || played.current === run) return;
    played.current = run;
    if (!strokes.length) { done.current?.(); return; }
    const paths = [...svg.current!.querySelectorAll("path")];
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const total = strokes[strokes.length - 1].at + strokes[strokes.length - 1].time;
    if (calm) { done.current?.(); return; }
    const lengths = paths.map((p) => p.getTotalLength());
    paths.forEach((p, i) => { p.style.strokeDasharray = `${lengths[i]}`; p.style.strokeDashoffset = `${lengths[i]}`; });
    let frame = 0, t0 = 0, last: { x: number; y: number } | null = null;
    const step = (t: number): void => {
      t0 ||= t;
      const now = t - t0;
      let tip: { x: number; y: number } | null = null;
      paths.forEach((p, i) => {
        const s = strokes[i];
        if (!s) return;
        const q = Math.min(1, Math.max(0, (now - s.at) / s.time));
        const eased = q < 0.5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2;
        p.style.strokeDashoffset = `${lengths[i] * (1 - eased)}`;
        if (now >= s.at - 90 && now <= s.at + s.time) { const a = p.getPointAtLength(lengths[i] * eased); tip = { x: a.x, y: a.y }; }
      });
      tip ??= last;
      if (tip && pen.current) {
        // glide between strokes instead of jumping
        const from: { x: number; y: number } = last ?? { x: tip.x + 120, y: tip.y - 90 };
        const k = last && now > delay ? 0.55 : 0.18;
        last = { x: from.x + (tip.x - from.x) * k, y: from.y + (tip.y - from.y) * k };
        pen.current.style.transform = `translate(${last.x}px, ${last.y}px)`;
        pen.current.style.opacity = now < total + 250 ? "1" : "0";
      }
      if (now < total + 700) frame = requestAnimationFrame(step);
      else { paths.forEach((p) => { p.style.strokeDasharray = ""; p.style.strokeDashoffset = ""; }); done.current?.(); }
    };
    const end = performance.now() + total + 700;
    frame = requestAnimationFrame(step);
    return () => {
      // measured again in the middle (fonts, a new width): show the end at once
      if (performance.now() < end) done.current?.();
      cancelAnimationFrame(frame); paths.forEach((p) => { p.style.strokeDasharray = ""; p.style.strokeDashoffset = ""; }); if (pen.current) pen.current.style.opacity = "0"; };
  }, [strokes, of, run, delay]);

  return (
    <>
      <svg ref={svg} className="pen-layer" aria-hidden="true">{strokes.map((s) => <path key={s.key} d={s.d} className={`stroke-${s.kind}`} />)}</svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={pen} className="pen-body" src="/desk/pen-red-hold.webp" alt="" width={360} height={360} draggable={false} />
    </>
  );
}
