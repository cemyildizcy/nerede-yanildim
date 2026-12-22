// Chooses the part of a wrong line that the red pen marks.
import type { Node, Statement } from "./math/ast.ts";
import { differ, differStatement, key } from "./math/diff.ts";
import type { Marks } from "./math/diff.ts";
import { children } from "./math/parse.ts";
import type { Verdict } from "./messages.ts";

const none = (): Marks => ({ parts: new Set(), gap: null });
function find(n: Node, ok: (m: Node) => boolean): Node | null {
  if (ok(n)) return n;
  for (const c of children(n)) { const f = find(c, ok); if (f) return f; }
  return null;
}

export function penMarks(v: Verdict, s: Statement): Marks {
  if (v.status !== "wrong" || s.empty) return none();
  const rels = s.or.flat();
  const r = rels.length === 1 ? rels[0] : null;
  const mine = r ? (r.e.length > 1 ? r.e[Math.min(r.e.length - 1, (v.segment ?? r.e.length - 2) + 1)] : r.e[0]) : null;
  const p = v.proof;
  if (v.code === "model" && r) return { parts: new Set([r.e.length > 1 && r.e[0].t === "call" ? r.e[1] : r.e[0]]), gap: null };
  if (mine && p?.type === "component" && p.row) {
    const vec = find(mine, (q) => q.t === "vec" && q.a.length >= p.row!) as Extract<Node, { t: "vec" }> | null;
    if (vec) return { parts: new Set([vec.a[p.row - 1]]), gap: null };
  }
  if (mine && p?.row) {
    const m = find(mine, (q) => q.t === "mat") as Extract<Node, { t: "mat" }> | null;
    const row = m?.r[p.row - 1];
    if (row) return { parts: new Set(p.col ? [row[p.col - 1]] : row), gap: null };
  }
  if (mine && p?.part) {
    const want = key(p.part);
    const f = find(mine, (q) => q.t === "fn" && key(q.a[0]) === want) ?? find(mine, (q) => q.t === "div" && key(q.b) === want);
    if (f) return { parts: new Set([f]), gap: null };
  }
  if (v.kind === "constant" && mine) return { parts: new Set(), gap: { after: mine, tex: "+C" } };
  if (v.fix_line && !v.fix_line.empty) {
    const d = differStatement(s, v.fix_line);
    if (d.parts.size || d.gap) return d;
  }
  if (v.fix && mine) {
    const d = differ(mine, v.fix);
    if (d.parts.size || d.gap) return d;
  }
  // the whole last side
  return { parts: new Set(mine ? [mine] : rels.map((q) => q.e[q.e.length - 1])), gap: null };
}
