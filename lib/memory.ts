// The mistake notebook. Kept in this browser, only after the student asks for it.
const KEY = "nerede-yanildim/hatalar/1";
export type Slip = { at: string; kind: string | null; lines: string[]; line: number; /** id of the course question */ task?: string };

export function readSlips(): Slip[] | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!Array.isArray(v)) return null; // never switched on
    return v.filter((s): s is Slip => !!s && typeof s === "object" && Array.isArray((s as Slip).lines) && (s as Slip).lines.every((l) => typeof l === "string") && typeof (s as Slip).at === "string" && typeof (s as Slip).line === "number");
  } catch { return null; }
}
function write(list: Slip[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(-300))); return true; } catch { return false; }
}
export const switchOn = (): boolean => (readSlips() ? true : write([]));
export function remember(s: Slip): boolean {
  const list = readSlips();
  if (!list) return false;
  const same = list.at(-1);
  if (same && same.line === s.line && JSON.stringify(same.lines) === JSON.stringify(s.lines)) return true;
  return write([...list, s]);
}
export const drop = (at: string): void => { const l = readSlips(); if (l) write(l.filter((s) => s.at !== at)); };
export function forgetAll(): void { try { localStorage.removeItem(KEY); } catch { /* private mode */ } }
