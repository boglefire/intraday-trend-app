import { test } from "node:test";
import assert from "node:assert/strict";
import type { Bar } from "../src/lib/bars";
import { computeNiti, NITI_BASES } from "../src/lib/niti";

// 30 calm days (range 2, ATR ~2), then one test day.
function series(last: { o: number; h: number; l: number; c: number }): Bar[] {
  const bars: Bar[] = Array.from({ length: 30 }, (_, i) => ({
    date: new Date(Date.UTC(2020, 0, 1) + i * 86400_000).toISOString().slice(0, 10),
    open: 100, high: 101, low: 99, close: 100,
  }));
  bars.push({ date: "2020-02-15", open: last.o, high: last.h, low: last.l, close: last.c });
  return bars;
}
const lastOf = (b: Bar[], basis: any) => computeNiti(b, 20, 5, { basis }).at(-1)!;
const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test("all seven bases are listed", () => {
  assert.deepEqual([...NITI_BASES], ["original", "intraday", "gap", "body", "clean", "wick", "trendday"]);
});

test("clean trend day vs whipsaw day with the same body", () => {
  const clean = series({ o: 100, h: 102.1, l: 99.9, c: 102 }); // body 2, range 2.2
  const whip = series({ o: 100, h: 106, l: 96, c: 102 }); // body 2, range 10, long wicks
  const atrC = lastOf(clean, "original").atr!;
  const atrW = lastOf(whip, "original").atr!;
  // original cannot tell them apart beyond the ATR bump
  near(lastOf(clean, "body").signed, 2 / 2.2);
  near(lastOf(whip, "body").signed, 2 / 10);
  near(lastOf(clean, "clean").signed, (2 / atrC) * (2 / 2.2));
  near(lastOf(whip, "clean").signed, (2 / atrW) * (2 / 10));
  // wick: body minus both wicks, floored at 0
  near(lastOf(clean, "wick").signed, (2 - 0.1 - 0.1) / atrC);
  near(lastOf(whip, "wick").value, 0);
  // trend day: open near the low, close near the high
  near(lastOf(clean, "trendday").signed, 2 / atrC);
  near(lastOf(whip, "trendday").value, 0);
});

test("down days are negative, value is the size", () => {
  const down = series({ o: 102, h: 102.1, l: 99.9, c: 100 });
  for (const b of ["body", "clean", "wick", "trendday"] as const) {
    const p = lastOf(down, b);
    assert.ok(p.signed! < 0, b);
    near(p.value, Math.abs(p.signed!));
  }
});

test("a flat day (high = low) gives 0, not NaN", () => {
  const flat = series({ o: 100, h: 100, l: 100, c: 100 });
  for (const b of ["body", "clean", "wick", "trendday"] as const) near(lastOf(flat, b).value, 0);
});
