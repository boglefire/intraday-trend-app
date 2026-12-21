import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize, type OverviewPoint } from "../src/lib/overview";

const T = (adx: number | null) => ({ niti: 1, er: 1, volRatio: 1, adx, ac60: 1, trendFrac: 1, chopFrac: 1 }) as never;
const R = (adx: number) => ({ niti: 0.5, er: 0.5, volRatio: 0.5, adx, ac60: 0.5, trendFrac: 0.5, chopFrac: 0.5 }) as never;
const pt = (i: number, adx: number | null, close = 100 + i): OverviewPoint => ({
  time: `2026-01-${String(i + 1).padStart(2, "0")}`, close, rg: adx === null ? null : { t: T(adx), r: R(adx === 2 ? 0.9 : adx === 0 ? 0.1 : 0.5) },
});

test("equity future: ADX top third is rule-grade overheat, counted since it started", () => {
  const pts = [pt(0, 0), pt(1, 1), pt(2, 2), pt(3, 2), pt(4, 2)];
  const r = summarize("MES", pts)!;
  assert.equal(r.side, -1);
  assert.equal(r.rule, true);
  assert.equal(r.since, 3);
  assert.equal(r.sinceFrom, "2026-01-03");
  assert.equal(r.day, null); // MES는 데이 판단을 나스닥100 지수로
  assert.deepEqual(r.pct.find((p) => p.key === "adx"), { key: "adx", r: 0.9, main: true });
});

test("20-day change uses the close 20 trading days back; missing regime days are skipped", () => {
  const pts = Array.from({ length: 25 }, (_, i) => pt(i, i < 3 ? null : 1, 100 + i));
  const r = summarize("코스피200", pts)!;
  assert.equal(r.chg20, ((124 / 104) - 1) * 100);
  assert.equal(r.side, 0);
  assert.notEqual(r.day, null); // 국내 선물은 데이 판단이 있음
});

test("no regime data → null; no-verdict sector → side null", () => {
  assert.equal(summarize("MES", [pt(0, null)]), null);
  const r = summarize("MCL", [pt(0, 2)])!;
  assert.equal(r.side, null);
  assert.equal(r.rule, false);
  assert.deepEqual(r.pct, []);
});
