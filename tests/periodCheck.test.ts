import { test } from "node:test";
import assert from "node:assert/strict";
import { indexRange, periodCheck } from "../src/lib/periodCheck";

const n = 60;
const base = {
  side: Array.from({ length: n }, (_, i) => (i % 3 === 0 ? 1 : i % 3 === 1 ? -1 : 0) as 1 | -1 | 0),
  s1: Array.from({ length: n }, (_, i) => (i >= 40 ? null : i % 3 === 0 ? 2 : i % 3 === 1 ? -1 : 0.5)),
  day: Array.from({ length: n }, (_, i) => (i < 15 ? 1 : 0)),
  td: Array.from({ length: n }, (_, i) => (i < 30 ? 1 : 0)),
  dayMarket: "국내" as const, hasSwing: true,
};
test("groups past days by the verdict of that day; the last 20 days have no outcome yet", () => {
  const r = periodCheck(base, 0, n - 1);
  assert.deepEqual([r.swing!.good, r.swing!.hot, r.swing!.mid], [{ avg: 2, n: 14 }, { avg: -1, n: 13 }, { avg: 0.5, n: 13 }]);
  assert.equal(r.day!.up.n, 15);
  assert.ok(r.day!.up.avg! > r.day!.rest.avg!);
});
test("too few days → nothing to say; sectors without verdicts → null", () => {
  assert.equal(periodCheck(base, 0, 8).swing, null);
  assert.deepEqual(periodCheck({ ...base, hasSwing: false, dayMarket: null }, 0, n - 1), { swing: null, day: null });
});
test("index range snaps to trading days", () => {
  const t = ["2026-01-02", "2026-01-05", "2026-01-06"];
  assert.deepEqual(indexRange(t, "2026-01-03", "2026-01-05"), [1, 1]);
  assert.deepEqual(indexRange(t, "2020-01-01", "2030-01-01"), [0, 2]);
  assert.deepEqual(indexRange(t, "2027-01-01", "2027-02-01"), [2, 2]);
});
