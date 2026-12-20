import { test } from "node:test";
import assert from "node:assert/strict";
import type { Bar } from "../src/lib/bars";
import { analyze, efficiencyRatio, combine, cellT } from "../src/lib/analysis";

const day = (i: number) => new Date(Date.UTC(2020, 0, 1) + i * 86400_000).toISOString().slice(0, 10);

test("efficiency ratio: a straight run is 1, a back-and-forth is near 0", () => {
  const up = Array.from({ length: 21 }, (_, i) => 100 + i);
  assert.equal(efficiencyRatio(up, 20, 20), 1);
  const zig = Array.from({ length: 21 }, (_, i) => 100 + (i % 2));
  assert.ok(efficiencyRatio(zig, 20, 20)! < 0.06);
});

test("combine and t: pooled cells add up", () => {
  const a = { n: 2, s: 2, ss: 2 }, b = { n: 2, s: 2, ss: 2 };
  assert.deepEqual(combine([a, b]), { n: 4, s: 4, ss: 4 });
  assert.ok(Number.isNaN(cellT({ n: 4, s: 4, ss: 4 }))); // no spread
  assert.ok(cellT({ n: 4, s: 2, ss: 2 }) > 0);
});

test("forward samples do not overlap within a horizon", () => {
  // steady uptrend: every bar is a clean up day, momentum is always up
  const bars: Bar[] = Array.from({ length: 400 }, (_, i) => ({ date: day(i), open: 100 + i, high: 101.1 + i, low: 99.9 + i, close: 101 + i }));
  const r = analyze(bars, 20);
  const m20 = r.cells["mom_all_h20"];
  assert.ok(m20.n > 0 && m20.n <= Math.ceil(400 / 20));
  // the symbol's own average move (its tilt) is taken out: a steady climb has no excess
  assert.ok(Math.abs(m20.s / m20.n) < 0.1, String(m20.s / m20.n)); // was about +16 ATR before the tilt is removed
  assert.ok(r.cells["td_yes_h20"].n > 0); // opens at the low, closes at the high
});

test("every basis gets its own momentum filter cells", () => {
  const bars: Bar[] = Array.from({ length: 500 }, (_, i) => {
    const o = 100 + i + (i % 7 === 0 ? 3 : 0);
    return { date: day(i), open: o, high: o + 2 + (i % 5), low: o - 1 - (i % 3), close: o + (i % 4) - 1 };
  });
  const r = analyze(bars, 20);
  for (const b of ["original", "intraday", "gap", "body", "clean", "wick", "trendday"]) {
    const hi = r.cells[`mom_${b}_hi_h20`]?.n ?? 0, lo = r.cells[`mom_${b}_lo_h20`]?.n ?? 0;
    assert.ok(hi + lo > 0, b);
  }
});

test("only the asked bases get filter cells (the rest are computed on demand)", () => {
  const bars: Bar[] = Array.from({ length: 500 }, (_, i) => {
    const o = 100 + i + (i % 7 === 0 ? 3 : 0);
    return { date: day(i), open: o, high: o + 2 + (i % 5), low: o - 1 - (i % 3), close: o + (i % 4) - 1 };
  });
  const r = analyze(bars, 20, ["original", "trendday", "gap"]);
  assert.ok(r.cells["mom_trendday_hi_h20"] || r.cells["mom_trendday_lo_h20"]);
  assert.equal(r.cells["mom_body_hi_h20"], undefined);
  assert.equal(r.cells["mom_body_lo_h20"], undefined);
});

test("thresholds use only the past 250 days", async () => {
  const { pastQuantile } = await import("../src/lib/analysis");
  const vals = Array.from({ length: 600 }, (_, i) => i % 7);
  const q = pastQuantile(vals, 400, 2 / 3);
  const changed = vals.map((v, i) => (i >= 400 ? 1000 : v)); // today and the future
  assert.equal(pastQuantile(changed, 400, 2 / 3), q);
  assert.ok(Number.isNaN(pastQuantile(vals, 100, 2 / 3))); // fewer than 120 past values
  const older = vals.map((v, i) => (i < 150 ? 1000 : v)); // beyond the 250-day window
  assert.equal(pastQuantile(older, 400, 2 / 3), q);
});
