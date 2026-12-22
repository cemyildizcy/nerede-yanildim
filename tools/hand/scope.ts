// node tools/hand/scope.ts : after measure.py. Which of the lines could the site check, and how many were read as different but valid maths?
import { readFileSync } from "node:fs";
import { parseLine } from "../../lib/math/parse.ts";
const rows = JSON.parse(readFileSync(".cache/hand/test.json", "utf8")) as { label: string; read: string; exact: boolean }[];
const valid = (s: string): boolean => ([undefined, "space"] as const).some((c) => parseLine(s, c).ok);
const mine = rows.filter((r) => valid(r.label));
const other = mine.filter((r) => !r.exact && valid(r.read));
console.log(JSON.stringify({ lines_the_site_could_check: mine.length, exact: mine.filter((r) => r.exact).length, read_as_other_valid_maths: other.length }));
