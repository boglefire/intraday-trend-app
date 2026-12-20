import { test } from "node:test";
import assert from "node:assert/strict";
import type { Bar } from "../src/lib/bars";
import { computeNiti } from "../src/lib/niti";
import { annotate } from "../src/lib/annotate";

const day = (i: number) => new Date(Date.UTC(2020, 0, 1) + i * 86400_000).toISOString().slice(0, 10);

test("annotate: regime uses only the past, ER is 0..1, trend days are marked", () => {
  // 300 calm days, then 100 strong clean up days
  const bars: Bar[] = Array.from({ length: 400 }, (_, i) =>
    i < 300
      ? { date: day(i), open: 100, high: 100.5 + (i % 2) * 0.5, low: 99.5, close: 100 + (i % 2 ? 0.2 : -0.2) }
      : { date: day(i), open: 100 + (i - 300) * 2, high: 102.1 + (i - 300) * 2, low: 99.9 + (i - 300) * 2, close: 102 + (i - 300) * 2 }
  );
  const pts = annotate(computeNiti(bars, 20, 20), bars);
  assert.equal(pts.length, 400);
  assert.equal(pts[100].regime, null); // not enough history yet
  assert.equal(pts[350].regime, true); // strong days after a calm year
  assert.equal(pts[350].td, 1); // opens at the low, closes at the high
  assert.ok(pts[350].er! > 0.9 && pts[350].er! <= 1);
  assert.ok(pts[200].er! < 0.2);
  // changing a later bar must not change an earlier regime
  const later = bars.map((b, i) => (i === 399 ? { ...b, close: b.close + 50, high: b.high + 50 } : b));
  const again = annotate(computeNiti(later, 20, 20), later);
  assert.deepEqual(again.slice(0, 399).map((p) => p.regime), pts.slice(0, 399).map((p) => p.regime));
});

test("annotate: ER level against the past 250 days and 20-day direction", () => {
  const bars: Bar[] = Array.from({ length: 400 }, (_, i) =>
    i < 300
      ? { date: day(i), open: 100, high: 100.5 + (i % 2) * 0.5, low: 99.5, close: 100 + (i % 2 ? 0.2 : -0.2) }
      : { date: day(i), open: 100 + (i - 300) * 2, high: 102.1 + (i - 300) * 2, low: 99.9 + (i - 300) * 2, close: 102 + (i - 300) * 2 }
  );
  const pts = annotate(computeNiti(bars, 20, 20), bars);
  assert.equal(pts[100].erLevel, null); // not enough history
  assert.equal(pts[350].erLevel, "high"); // smooth climb after a choppy year
  assert.equal(pts[350].mom, 1);
  assert.equal(pts[10].mom, 0); // no 20-day history yet
  const down = bars.map((b) => ({ date: b.date, open: 1000 - b.open, high: 1000 - b.low, low: 1000 - b.high, close: 1000 - b.close }));
  const d = annotate(computeNiti(down, 20, 20), down);
  assert.equal(d[350].mom, -1);
});

test("annotate: reference lines are the thresholds the checks use", () => {
  const bars: Bar[] = Array.from({ length: 400 }, (_, i) =>
    i < 300
      ? { date: day(i), open: 100, high: 100.5 + (i % 2) * 0.5, low: 99.5, close: 100 + (i % 2 ? 0.2 : -0.2) }
      : { date: day(i), open: 100 + (i - 300) * 2, high: 102.1 + (i - 300) * 2, low: 99.9 + (i - 300) * 2, close: 102 + (i - 300) * 2 }
  );
  const pts = annotate(computeNiti(bars, 20, 20), bars);
  assert.equal(pts[100].maRef, null);
  assert.equal(pts[100].erRef, null);
  for (const p of pts) {
    if (p.maRef !== null && p.ma !== null) assert.equal(p.regime, p.ma >= p.maRef);
    if (p.erRef !== null && p.er !== null && p.erLevel !== null) assert.equal(p.erLevel === "high", p.er >= p.erRef);
  }
});
