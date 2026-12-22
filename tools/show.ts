// node tools/show.ts "line" ... : print how lines are read (development aid)
import { parseLine } from "../lib/math/parse.ts";
for (const l of process.argv.slice(2)) {
  const p = parseLine(l);
  console.log(l, "\n   ", p.ok ? p.latex + (p.alts.length ? `   [${p.alts.length} other reading(s)]` : "") : `ERROR ${p.code} @${p.pos} ${p.detail}`);
}
