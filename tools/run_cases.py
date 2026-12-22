"""Runs the checker on a case file: python tools/run_cases.py tests/data/cases.json [--show] [--id x]"""

import argparse
import json
import os
import subprocess
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
from checker import check  # noqa: E402
from checker.tree import BadTree  # noqa: E402


def load(path):
    """JSON array of cases, or the short text form of own-cases.txt"""
    text = Path(path).read_text(encoding="utf-8")
    if str(path).endswith(".json"):
        return json.loads(text)
    out, topic = [], None
    for n, row in enumerate(text.splitlines(), 1):
        if row.startswith("## "):
            topic = row[3:].strip()
        elif row.strip() and not row.startswith("#"):
            lines = [q.strip() for q in row.split(";;")]
            bad = next((k for k, q in enumerate(lines) if q.startswith("! ")), None)
            if bad is not None:
                lines[bad] = lines[bad][2:]
            out.append({"id": f"{Path(path).stem[-1]}-{topic}-{n}", "topic": topic, "lines": lines, "wrong_at": bad})
    return out


def parse_all(cases):
    if len({c["id"] for c in cases}) != len(cases):
        raise ValueError("two cases share an id")
    text = "\n".join(json.dumps({"id": c["id"], "lines": c["lines"]}) for c in cases)
    r = subprocess.run(["node", str(ROOT / "tools" / "parse.ts")], input=text, capture_output=True, text=True, encoding="utf-8", check=True)
    return {q["id"]: q["lines"] for q in map(json.loads, r.stdout.splitlines())}


JOBS = max(2, min(8, (os.cpu_count() or 4) // 2))


def _one(job):
    lines, explained = job
    t = time.perf_counter()
    try:
        out = check(lines, explained=explained)
    except BadTree:  # more lines than the engine takes: refused, not judged
        out = [{"status": "skipped", "code": "refused"}] * len(lines)
    return json.loads(json.dumps(out, default=str)), time.perf_counter() - t


def check_all(cases, explained=False):
    """Checks every case, several processes at a time. Cases don't depend on each other."""
    parsed = parse_all(cases)
    work = [(parsed[c["id"]], explained) for c in cases]
    if len(work) < 6:
        return parsed, [_one(w) for w in work]
    with ProcessPoolExecutor(JOBS) as pool:
        return parsed, list(pool.map(_one, work, chunksize=4))


def score(cases, show=False, explained=False):
    """Counts single steps: every line after the first, up to and including the wrong one."""
    parsed, results = check_all(cases, explained)
    s = {"right_steps": 0, "right_ok": 0, "right_unsure": 0, "FALSE_ALARM": 0, "wrong_steps": 0, "found": 0, "wrong_unsure": 0, "MISSED": 0}
    rows, slow = [], []
    for c, (out, t) in zip(cases, results):
        slow.append((round(t, 2), c["id"]))
        bad = c["wrong_at"]
        end = len(c["lines"]) if bad is None else bad + 1
        problems = []
        first = next((k for k, l in enumerate(parsed[c["id"]]) if not (l["ok"] and out[k]["code"] == "assumption")), 0)
        for k in range(0 if any(out[k]["status"] == "wrong" for k in range(first + 1)) or bad == 0 else first + 1, end):
            st = out[k]["status"]
            if k == bad:
                s["wrong_steps"] += 1
                if st == "wrong":
                    s["found"] += 1
                elif st in ("unsure", "skipped"):
                    s["wrong_unsure"] += 1
                    problems.append((k, "not found", out[k]["code"]))
                else:
                    s["MISSED"] += 1
                    problems.append((k, "CALLED RIGHT", st + "/" + out[k]["code"]))
            else:
                s["right_steps"] += 1
                if st in ("right", "given"):
                    s["right_ok"] += 1
                elif st in ("unsure", "skipped"):
                    s["right_unsure"] += 1
                    problems.append((k, "unsure", out[k]["code"] + (" " + out[k]["error"] if "error" in out[k] else "")))
                else:
                    s["FALSE_ALARM"] += 1
                    problems.append((k, "FALSE ALARM", json.dumps(out[k].get("proof"), default=str)[:200]))
        rows.append((c, out, problems))
        if show and problems:
            print(c["id"], c.get("topic"))
            for k, l in enumerate(c["lines"]):
                p = parsed[c["id"]][k]
                print(f"   {k}{'*' if k == bad else ' '} {l}   -> {out[k]['status']}/{out[k]['code']}" + ("" if p["ok"] else f"  PARSE {p['code']} {p['detail']}"))
            for p in problems:
                print("   !!", *p)
    slow.sort(reverse=True)
    s["seconds"] = round(sum(t for t, _ in slow), 1)
    s["slowest"] = slow[:4]
    return s, rows


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("files", nargs="+")
    a.add_argument("--show", action="store_true")
    a.add_argument("--id")
    q = a.parse_args()
    for f in q.files:
        cases = load(f)
        if q.id:
            cases = [c for c in cases if c["id"] in q.id.split(",")]
        s, _ = score(cases, q.show)
        print(f, json.dumps(s))
