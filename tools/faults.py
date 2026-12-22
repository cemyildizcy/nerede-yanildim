"""python tools/faults.py cases.json : only the solutions with a right step called wrong or a mistake called right, short"""
import json
import sys

from run_cases import load, parse_all, score

if __name__ == "__main__":
    for f in sys.argv[1:]:
        s, rows = score(load(f))
        for c, out, problems in rows:
            for k, what, more in problems:
                if what in ("FALSE ALARM", "CALLED RIGHT"):
                    print(f"{c['id']} {what[:5]} | " + " ;; ".join(c["lines"][:k + 1]) + " | " + str(more)[:150])
        print({k: v for k, v in s.items() if k not in ("slowest",)})
