// node tools/courses.ts file... : which test solutions are read as a course other than the usual one
import { readFileSync } from "node:fs";
import { courseOf } from "../lib/math/parse.ts";
for (const f of process.argv.slice(2)) {
  const text = readFileSync(f, "utf8");
  const all: string[][] = f.endsWith(".json") ? JSON.parse(text).map((c: { lines: string[] }) => c.lines) : text.split("\n").filter((r) => r.trim() && !r.startsWith("#")).map((r) => r.split(";;").map((q) => q.trim().replace(/^! /, "")));
  for (const lines of all) { const c = courseOf(lines); if (c) console.log(c, JSON.stringify(lines)); }
}
