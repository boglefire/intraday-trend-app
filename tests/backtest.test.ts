import { test } from "node:test";
import assert from "node:assert/strict";
import type { Bar } from "../src/lib/bars";
import { computeNiti } from "../src/lib/niti";
import { runBacktest } from "../src/lib/backtest";

function bars(n: number, f: (i: number) => { o: number; c: number; r?: number }): Bar[] {
  const out: Bar[] = [];
  for (let i = 0; i < n; i++) {
    const { o, c, r = 2 } = f(i);
    out.push({ date: new Date(Date.UTC(2020, 0, 1) + i * 86400_000).toISOString().slice(0, 10), open: o, close: c, high: Math.max(o, c) + r, low: Math.min(o, c) - r });
  }
  return out;
}

test("gap option: the day's move is close minus yesterday's close", () => {
  // every day opens 3 above yesterday's close and closes 1 above its open
  const b = bars(40, (i) => ({ o: 100 + 4 * i + 3, c: 100 + 4 * i + 4 }));
  const plain = computeNiti(b, 20, 5);
  const gap = computeNiti(b, 20, 5, { gap: true });
  const t = 30;
  assert.ok(gap[t].value! > plain[t].value! * 3.5, `${gap[t].value} vs ${plain[t].value}`);
  assert.ok(Math.abs(gap[t].value! / plain[t].value! - 4) < 1e-9);
  assert.equal(gap[t].signed! > 0, true);
});

test("backtest: no look-ahead — the regime on day t ignores days after t", () => {
  const b = bars(600, (i) => ({ o: 100, c: 100 + (i % 7 === 0 ? 3 : 0.2) }));
  const full = runBacktest(computeNiti(b, 20, 20), b, { gap: false });
  const cut = runBacktest(computeNiti(b.slice(0, 400), 20, 20), b.slice(0, 400), { gap: false });
  const day = full.days.find((d) => d.date === cut.days.at(-1)!.date)!;
  assert.equal(day.high, cut.days.at(-1)!.high);
});

test("backtest: a market that alternates trend and calm phases shows persistence", () => {
  // 40-day trend phases (big one-way bodies) alternate with 40-day calm phases (tiny bodies)
  const b = bars(1200, (i) => {
    const trend = Math.floor(i / 40) % 2 === 0;
    return trend ? { o: 100, c: 104, r: 0.5 } : { o: 100, c: 100.1, r: 2 };
  });
  const r = runBacktest(computeNiti(b, 20, 10), b, { gap: false });
  assert.ok(r.high.n > 100 && r.low.n > 100);
  assert.ok(r.high.nextNiti > r.low.nextNiti, `${r.high.nextNiti} vs ${r.low.nextNiti}`);
  assert.ok(r.nextNitiDiffT > 3);
  assert.ok(r.persistence > 0.5);
  assert.ok(r.high.follow > 0); // up days follow up days in trend phases
});
