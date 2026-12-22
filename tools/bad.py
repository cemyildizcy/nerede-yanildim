"""python tools/bad.py cases.json : solutions the engine refuses as a whole"""
import sys

from run_cases import check, load, parse_all

if __name__ == "__main__":
    cases = load(sys.argv[1])
    parsed = parse_all(cases)
    for c in cases:
        try:
            check(parsed[c["id"]], explained=False)
        except Exception as e:
            print(c["id"], type(e).__name__, e, c["lines"], {q.get("course") for q in parsed[c["id"]]})
