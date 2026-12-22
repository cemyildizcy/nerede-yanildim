"""python tools/one.py "line" "line" ... : full answer of the engine for one solution"""
import json
import sys

from run_cases import parse_all
from checker import check


def main():
    lines = sys.argv[1:]
    parsed = parse_all([{"id": "q", "lines": lines}])["q"]
    for text, v in zip(lines, check(parsed)):
        print(text, "\n    ", json.dumps(v, default=str, ensure_ascii=False)[:900])


if __name__ == "__main__":
    main()
