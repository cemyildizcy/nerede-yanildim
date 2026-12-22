// The engine as it ships, inside Node. Shared by the unit tests.
import { existsSync, readFileSync } from "node:fs";
import { loadPyodide } from "pyodide";
import { courseCall } from "../../lib/courses.ts";
import type { CourseQuestion } from "../../lib/courses.ts";
import { parseLines } from "../../lib/math/parse.ts";

export type Verdict = { status: string; code: string; kind?: string; proof?: Record<string, unknown>; [k: string]: unknown };

let ready: Promise<(s: string) => string> | null = null;
export function engine(): Promise<(s: string) => string> {
  ready ??= (async () => {
    if (!existsSync("public/engine/manifest.json")) throw new Error("run `npm run engine` first");
    const { stamp } = JSON.parse(readFileSync("public/engine/manifest.json", "utf8"));
    const py = await loadPyodide();
    py.FS.writeFile("/lib.zip", new Uint8Array(readFileSync(`public/engine/${stamp}/lib.zip`)));
    py.runPython("import sys; sys.path.insert(0, '/lib.zip'); import checker");
    return py.globals.get("__import__")("checker").check_json;
  })();
  return ready;
}

export async function solve(...lines: string[]): Promise<Verdict[]> {
  const check = await engine();
  return JSON.parse(check(JSON.stringify(parseLines(lines))));
}

/** The solution of a course question, without the hidden lines of the problem. */
export async function solveCourse(q: CourseQuestion, solution: string[]): Promise<Verdict[]> {
  const check = await engine();
  const out = JSON.parse(check(JSON.stringify(courseCall(q, solution)))) as Verdict[];
  if (!Array.isArray(out)) throw new Error(`${q.id}: ${JSON.stringify(out)}`);
  out.slice(0, q.given.length).forEach((v, i) => { if (v.status !== "given") throw new Error(`${q.id}: the problem was not understood: ${q.given[i]} ${JSON.stringify(v)}`); });
  return out.slice(q.given.length);
}
