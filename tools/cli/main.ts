// Command-line tool behind the Agent Skill. Bundled by tools/build-skill.mjs into one file that needs only Node.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Statement } from "../../lib/math/ast.ts";
import { toLatex } from "../../lib/math/latex.ts";
import { parseLine } from "../../lib/math/parse.ts";
import { fixLatex, kindText, lineLatex, noteText, parseText, proofSentences, unsureText } from "../../lib/messages.ts";
import type { Verdict } from "../../lib/messages.ts";
import type { Lang } from "../../lib/kinds.ts";
import { pack } from "../pack.mjs";

declare const CHECKER: Record<string, string>;
declare const PINNED: { version: string; files: { name: string; url: string; sha256: string }[] };
declare const STAMP: string;

const HELP = `Checks a worked maths solution line by line and proves the first mistake.

  node check.mjs "x^2 = 3x" "x = 3"          one argument per line of the solution
  node check.mjs --file solution.txt         one line of the solution per line of the file
  echo '{"steps":["x^2 = 3x","x = 3"]}' | node check.mjs -
  node check.mjs --batch solutions.jsonl     one {"id","steps"} object per line, one JSON answer per line

  --lang en|tr   language of the sentences (default en)

Prints JSON. Exit code: 0 every step is right, 1 a mistake was found, 2 not sure, 3 the input could not be used.
Steps are plain text (x^2, sqrt(x), int_0^1 x dx, [1, 2; 3, 4]) or LaTeX. The first line is the problem.`;

function fail(message: string): never {
  process.stderr.write(message + "\n");
  process.exit(3);
}

async function engine(): Promise<(s: string) => string> {
  const base = process.env.NEREDE_YANILDIM_CACHE ?? path.join(process.env.XDG_CACHE_HOME ?? (process.platform === "win32" ? process.env.LOCALAPPDATA ?? tmpdir() : path.join(homedir(), ".cache")), "nerede-yanildim");
  const dir = path.join(base, `${PINNED.version}-${STAMP}`);
  const files = path.join(base, PINNED.version);
  mkdirSync(files, { recursive: true });
  const good = (f: { name: string; sha256: string }): boolean => { const p = path.join(files, f.name); return existsSync(p) && createHash("sha256").update(readFileSync(p)).digest("hex") === f.sha256; };
  const missing = PINNED.files.filter((f) => !good(f));
  if (missing.length) process.stderr.write("First run: downloading the engine (about 20 MB)...\n");
  await Promise.all(missing.map(async (f) => {
    const r = await fetch(f.url).catch((e: unknown) => fail(`Could not download ${f.url}: ${String(e)}`));
    if (!r.ok) fail(`Could not download ${f.url}: HTTP ${r.status}`);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (createHash("sha256").update(bytes).digest("hex") !== f.sha256) fail(`${f.name}: wrong checksum, not used`);
    const part = path.join(files, `${f.name}.${process.pid}`);
    writeFileSync(part, bytes);
    renameSync(part, path.join(files, f.name));
  }));
  const { loadPyodide } = (await import(pathToFileURL(path.join(files, "pyodide.mjs")).href)) as { loadPyodide: (o: object) => Promise<any> };
  const py = await loadPyodide({ indexURL: files + path.sep, stdout: () => undefined, stderr: () => undefined });
  const lib = path.join(dir, "lib.zip");
  if (!existsSync(lib)) {
    const wheels = Object.fromEntries(PINNED.files.filter((f) => f.name.endsWith(".whl")).map((f) => [f.name, new Uint8Array(readFileSync(path.join(files, f.name)))]));
    const made = pack(py, wheels, CHECKER);
    mkdirSync(dir, { recursive: true });
    const part = `${lib}.${process.pid}`;
    writeFileSync(part, made.lib);
    writeFileSync(path.join(dir, "LICENCES.txt"), made.notices);
    try { renameSync(part, lib); } catch { rmSync(part, { force: true }); }
  } else {
    py.FS.writeFile("/lib.zip", new Uint8Array(readFileSync(lib)));
    py.runPython("import sys; sys.path.insert(0, '/lib.zip'); import checker");
  }
  return py.globals.get("__import__")("checker").check_json as (s: string) => string;
}

const words = (s: string): string => s.replaceAll("\\;\\text{veya}\\;", "\\text{ or }");
function answer(check: (s: string) => string, steps: string[], lang: Lang): Record<string, unknown> {
  const lines = steps.map((s) => String(s).trim()).filter(Boolean);
  if (lines.length < 2) return { verdict: "invalid", message: "At least two lines are needed: the problem and one step." };
  if (lines.length > 30) return { verdict: "invalid", message: "At most 30 lines. Split the solution." };
  const parsed = lines.map(parseLine);
  const out = JSON.parse(check(JSON.stringify(parsed))) as Verdict[] | { error: string };
  if (!Array.isArray(out)) return { verdict: "invalid", message: out.error };
  const bad = out.findIndex((v) => v.status === "wrong");
  const doubt = out.map((v, i) => ({ v, i })).filter(({ v }) => v.status === "unsure");
  const text = (i: number): string | undefined => { const p = parsed[i], v = out[i]; return !p.ok ? parseText(p.code, p.detail, lang) : v.status === "unsure" ? unsureText(v, lang) : noteText(v, lang).join(" ") || undefined; };
  const wrong = bad >= 0 ? out[bad] : null;
  const p = bad >= 0 ? parsed[bad] : null;
  const kind = wrong && kindText(wrong, lang);
  return {
    verdict: wrong ? "wrong" : doubt.length ? "unsure" : "right",
    first_wrong_line: wrong ? bad + 1 : null,
    unsure_lines: doubt.map(({ i }) => i + 1),
    ...(wrong && p ? {
      proof: proofSentences(wrong, bad, lang),
      mistake: kind ? { kind: wrong.kind, name: kind.name, hint: kind.hint } : null,
      correction: fixLatex(wrong, p.ok ? (p.stmt as Statement).lead : null, lang),
    } : {}),
    lines: lines.map((line, i) => ({ line: i + 1, text: line, read_as: parsed[i].ok ? words(lineLatex((parsed[i] as { stmt: Statement }).stmt, lang)) : null, status: parsed[i].ok ? out[i].status : "unread", ...(text(i) ? { note: text(i) } : {}) })),
  };
}
const CODE: Record<string, number> = { right: 0, wrong: 1, unsure: 2, invalid: 3 };

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) { process.stdout.write(HELP + "\n"); return; }
  const take = (name: string): string | null => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; if (v === undefined) fail(`${name} needs a value`); args.splice(i, 2); return v; };
  const lang = (take("--lang") ?? "en") as Lang;
  if (lang !== "en" && lang !== "tr") fail("--lang is en or tr");
  const batch = take("--batch"), file = take("--file");
  const read = (f: string): string => { try { return readFileSync(f === "-" ? 0 : f, "utf8"); } catch { return fail(`Could not read ${f}`); } };
  const jobs: { id?: unknown; steps: string[] }[] = [];
  const one = (s: string): { id?: unknown; steps: string[] } => {
    let v: unknown;
    try { v = JSON.parse(s); } catch { return fail("Not valid JSON"); }
    const steps = Array.isArray(v) ? v : (v as { steps?: unknown })?.steps;
    if (!Array.isArray(steps) || !steps.every((x) => typeof x === "string")) fail('Expected {"steps": ["...", "..."]}');
    return { id: (v as { id?: unknown }).id, steps: steps as string[] };
  };
  if (batch) for (const row of read(batch).split(/\r?\n/)) { if (row.trim()) jobs.push(one(row)); }
  else if (file) jobs.push({ steps: read(file).split(/\r?\n/) });
  else if (args.length === 1 && args[0] === "-") { const s = read("-").trim(); jobs.push(/^[[{]\s*"/.test(s) ? one(s) : { steps: s.split(/\r?\n/) }); }
  else if (args.length) jobs.push({ steps: args });
  else fail(HELP);
  const check = await engine();
  let code = 0;
  for (const j of jobs) {
    const a = answer(check, j.steps, lang);
    process.stdout.write(JSON.stringify({ ...(j.id !== undefined ? { id: j.id } : {}), ...a }, null, batch ? 0 : 2) + "\n");
    code = Math.max(code, CODE[a.verdict as string]);
  }
  process.exit(batch ? 0 : code);
}
void toLatex;
void main();
