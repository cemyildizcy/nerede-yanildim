// Reads JSON lines of { id, lines: string[] } on stdin and writes the parsed trees.
// Used by the Python tests, so that they run on exactly what the website sends to the engine.
import { createInterface } from "node:readline";
import { parseLine } from "../lib/math/parse.ts";

for await (const row of createInterface({ input: process.stdin })) {
  if (!row.trim()) continue;
  const c = JSON.parse(row) as { id: string; lines: string[] };
  process.stdout.write(JSON.stringify({ id: c.id, lines: c.lines.map(parseLine) }) + "\n");
}
