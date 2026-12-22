"""Lists every mistake found in the case files with the name and the correction it got."""
import collections
import json
import sys

from run_cases import check_all, load


def main():
    files = sys.argv[1:] or ["tests/data/own-cases.txt", "tests/data/own-cases-2.txt"]
    cases = [c for f in files for c in load(f) if c["wrong_at"] is not None]
    parsed, results = check_all(cases, explained=True)
    n = collections.Counter()
    for c, (out, t) in zip(cases, results):
        v = next((q for q in out if q["status"] == "wrong"), None)
        if v is None:
            continue
        k = c["wrong_at"]
        n[v.get("kind")] += 1
        fix = v.get("fix") or v.get("fix_line")
        print(f"{v.get('kind') or '-':20} {c['lines'][k - 1][:44]:44} => {c['lines'][k][:44]:44} fix:{'yes' if fix else 'NO '} {t:.1f}s")
    print(json.dumps(n))


if __name__ == "__main__":
    main()
