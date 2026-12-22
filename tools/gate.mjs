// Runs every case file on the shipped engine and writes docs/gate1.json, which the page prints.
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";

const files = ["own-cases.txt", "own-cases-2.txt", "hard-truths.txt", "blind-a.json", "blind-b.json", "review-right.txt", "review-wrong.txt", "blind-c.json", "blind-d.json", "blind-an3.json", "blind-an3b.json", "blind-an3c.json", "blind-alg.json", "blind-algb.json", "blind-algc.json", "blind-algd.json", "review2-right.json", "review2-wrong.json", "review2-attack.json", "review2-disputed.json"].map((f) => "tests/data/" + f).filter((f) => { try { readFileSync(f); return true; } catch { return false; } });
const r = spawnSync(process.execPath, ["tools/cases.ts", "--show", "--json", ".cache/gate.json", ...files], { stdio: "inherit" });
if (r.status) process.exit(r.status);
const sets = JSON.parse(readFileSync(".cache/gate.json", "utf8"));
rmSync(".cache/gate.json");
writeFileSync("docs/gate1.json", JSON.stringify({ date: new Date().toISOString().slice(0, 10), engine: "shipped Pyodide engine, run in Node", sets }, null, 1) + "\n");
const sum = (k) => Object.values(sets).reduce((a, s) => a + s[k], 0);
console.log({ right_steps: sum("right_steps"), FALSE_ALARM: sum("FALSE_ALARM"), right_unsure: sum("right_unsure"), wrong_steps: sum("wrong_steps"), found: sum("found"), MISSED: sum("MISSED") });
process.exit(sum("FALSE_ALARM") || sum("MISSED") ? 1 : 0);
