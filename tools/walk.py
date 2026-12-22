"""python tools/walk.py < file : rows of steps separated by ;; ; prints the verdict of every line"""
import json
import sys

from run_cases import check_all


def main():
    sys.stdin.reconfigure(encoding="utf-8")
    rows = [r.strip() for r in sys.stdin.read().splitlines() if r.strip()]
    cases = [{"id": str(i), "lines": [q.strip().removeprefix("! ") for q in r.split(";;")]} for i, r in enumerate(rows)]
    parsed, results = check_all(cases, explained=True)
    for c, (out, t) in zip(cases, results):
        print(f"--- {c['id']}  {t:.1f}s")
        for q, p, v in zip(c["lines"], parsed[c["id"]], out):
            more = {k: w for k, w in v.items() if k not in ("status", "code", "points", "notes", "segment", "graph")}
            print(f"  {v['status']:8}{v['code']:12}{q}" + ("" if p["ok"] else f"   PARSE {p['code']} {p['detail']}") + (f"\n        {json.dumps(more, ensure_ascii=False)[:330]}" if more else ""))


if __name__ == "__main__":
    main()
