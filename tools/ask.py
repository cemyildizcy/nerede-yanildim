"""python tools/ask.py < file : one solution per row, steps separated by ;; ; prints the answer to the last judged line"""
import json
import sys

from run_cases import check_all


def main():
    sys.stdin.reconfigure(encoding="utf-8")
    rows = [r.strip() for r in sys.stdin.read().splitlines() if r.strip()]
    cases = [{"id": str(i), "lines": [q.strip().removeprefix("! ") for q in r.split(";;")]} for i, r in enumerate(rows)]
    parsed, results = check_all(cases, explained=True)
    for c, (out, _) in zip(cases, results):
        k = next((k for k, v in enumerate(out) if v["status"] == "wrong"), len(out) - 1)
        v = {q: w for q, w in out[k].items() if q not in ("graph", "points", "notes", "segment")}
        g = out[k].get("graph")
        print(f"{c['lines'][max(0, k - 1)]}  =>  {c['lines'][k]}\n    {json.dumps(v, ensure_ascii=False)[:420]}\n    graph: {json.dumps(g)[:160] if g else None}")


if __name__ == "__main__":
    main()
