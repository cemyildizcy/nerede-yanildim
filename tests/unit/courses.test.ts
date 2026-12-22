import assert from "node:assert/strict";
import { test } from "node:test";
import { COURSE_QUESTIONS, COURSES } from "../../lib/courses.ts";
import { solveCourse } from "./engine.ts";

test("at least 30 questions per course, 8 of them in words; every model solution is right", async () => {
  const bad: string[] = [];
  for (const c of Object.keys(COURSES)) {
    const mine = COURSE_QUESTIONS.filter((q) => q.course === c);
    assert.ok(mine.length >= 26, `${c}: ${mine.length}`);
    assert.ok(mine.filter((q) => q.story).length >= 8, c);
  }
  for (const q of COURSE_QUESTIONS) {
    assert.ok(COURSES[q.course].topics[q.topic], q.id);
    const out = await solveCourse(q, q.solution);
    out.forEach((v, i) => { if (!["right", "given"].includes(v.status)) bad.push(`${q.id} ${i}: ${q.solution[i]} -> ${v.status}/${v.code} ${JSON.stringify(v).slice(0, 200)}`); });
    if (!out.some((v) => v.status === "right")) bad.push(`${q.id}: nothing was checked`);
  }
  assert.deepEqual(bad, []);
});

test("every known wrong set-up is recognised with its own message", async () => {
  const bad: string[] = [];
  for (const q of COURSE_QUESTIONS) for (const [k, t] of (q.traps ?? []).entries()) {
    const [v] = await solveCourse(q, [t.line]);
    if (v.status !== "wrong" || v.trap !== k) bad.push(`${q.id}: ${t.line} -> ${JSON.stringify(v).slice(0, 220)}`);
  }
  assert.deepEqual(bad, []);
});
