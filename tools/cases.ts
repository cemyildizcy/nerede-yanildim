// Runs case files on the engine exactly as it ships (Pyodide, public/engine), several workers at a time.
// node tools/cases.ts [--json out.json] [--show] files...
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { parseLines } from "../lib/math/parse.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
type Case = { id: string; topic: string; lines: string[]; wrong_at: number | null };
type Verdict = { status: string; code: string; kind?: string; error?: string; proof?: unknown };

export function loadCases(file: string): Case[] {
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".json")) return JSON.parse(text);
  const out: Case[] = [];
  let topic = "";
  text.split(/\r?\n/).forEach((row, n) => {
    if (row.startsWith("## ")) topic = row.slice(3).trim();
    else if (row.trim() && !row.startsWith("#")) {
      const lines = row.split(";;").map((q) => q.trim());
      const bad = lines.findIndex((q) => q.startsWith("! "));
      if (bad >= 0) lines[bad] = lines[bad].slice(2);
      out.push({ id: `${topic}-${n + 1}`, topic, lines, wrong_at: bad >= 0 ? bad : null });
    }
  });
  return out;
}

async function startEngine() {
  const { stamp } = JSON.parse(readFileSync(path.join(root, "public", "engine", "manifest.json"), "utf8"));
  const dir = path.join(root, "public", "engine", stamp);
  const { loadPyodide } = await import("pyodide");
  const py = await loadPyodide();
  py.FS.writeFile("/lib.zip", new Uint8Array(readFileSync(path.join(dir, "lib.zip"))));
  py.runPython("import sys; sys.path.insert(0, '/lib.zip'); import checker");
  return py.globals.get("__import__")("checker").check_json as (s: string) => string;
}

if (!isMainThread) {
  const t0 = performance.now();
  const check = await startEngine();
  parentPort!.postMessage({ ready: performance.now() - t0 });
  parentPort!.on("message", (c: Case | null) => {
    if (!c) process.exit(0);
    const parsed = parseLines(c.lines);
    const t = performance.now();
    const out = JSON.parse(check(JSON.stringify(parsed)));
    parentPort!.postMessage({ id: c.id, out, parsed, ms: performance.now() - t });
  });
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const show = args.includes("--show");
  const j = args.indexOf("--json");
  const jsonOut = j >= 0 ? args[j + 1] : null;
  const files = args.filter((a, i) => !a.startsWith("--") && (j < 0 || i !== j + 1));
  const report: Record<string, unknown> = {};
  const jobs = files.flatMap((f) => loadCases(f).map((c) => ({ f, c })));
  const results = new Map<string, { out: Verdict[]; ms: number; parsed: { ok: boolean }[] }>();
  let next = 0;
  let load = 0;
  await Promise.all(Array.from({ length: Math.min(6, Math.max(2, cpus().length >> 1)) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url));
    let job: (typeof jobs)[number] | null = null;
    const give = () => { job = jobs[next++] ?? null; if (job) w.postMessage(job.c); else { w.terminate(); done(); } };
    w.on("message", (m) => {
      if (m.ready) load = Math.max(load, m.ready);
      else results.set(job!.f + "#" + m.id, m);
      give();
    });
    w.on("error", fail);
  })));
  for (const f of files) {
    const s = { right_steps: 0, right_ok: 0, right_unsure: 0, FALSE_ALARM: 0, wrong_steps: 0, found: 0, wrong_unsure: 0, MISSED: 0 };
    const topics: Record<string, typeof s> = {};
    const times: [number, string][] = [];
    for (const c of loadCases(f)) {
      const r = results.get(f + "#" + c.id)!;
      times.push([Math.round(r.ms), c.id]);
      const t = (topics[c.topic] ??= { right_steps: 0, right_ok: 0, right_unsure: 0, FALSE_ALARM: 0, wrong_steps: 0, found: 0, wrong_unsure: 0, MISSED: 0 });
      const count = (k: keyof typeof s) => { s[k]++; t[k]++; };
      if (!Array.isArray(r.out)) r.out = c.lines.map(() => ({ status: "skipped", code: "refused" }) as Verdict); // too long to take
      const start = r.out.findIndex((v) => v.code !== "assumption");
      const last = c.wrong_at ?? c.lines.length - 1;
      for (let k = 0; k <= last; k++) {
        const v = r.out[k];
        if (k <= start && v.status !== "wrong" && k !== c.wrong_at) continue; // the problem itself isn't a step
        let key: keyof typeof s;
        if (k === c.wrong_at) {
          count("wrong_steps");
          key = v.status === "wrong" ? "found" : v.status === "unsure" || v.status === "skipped" ? "wrong_unsure" : "MISSED";
        } else {
          count("right_steps");
          key = v.status === "wrong" ? "FALSE_ALARM" : v.status === "unsure" || v.status === "skipped" ? "right_unsure" : "right_ok";
        }
        count(key);
        if (show && !["found", "right_ok"].includes(key)) console.log(key, c.id, JSON.stringify(c.lines), "line", k, JSON.stringify(v).slice(0, 300));
      }
    }
    times.sort((a, b) => b[0] - a[0]);
    const all = times.map((t) => t[0]);
    const summary = { ...s, median_ms: all[all.length >> 1], p95_ms: all[Math.floor(all.length * 0.05)], slowest: times.slice(0, 5) };
    report[path.basename(f)] = { ...summary, topics };
    console.log(path.basename(f), JSON.stringify(summary));
  }
  console.log(`engine start in Node: ${Math.round(load)} ms`);
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 1) + "\n");
}
