import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOverview, sparkOf, summarize as sum, type OverviewPoint } from "../src/lib/overview";
import { byMarket, futureName, pctText, shortName, signed } from "../src/lib/labels";
import { findSymbol } from "../src/lib/symbols";

const summarize = (id: string, pts: OverviewPoint[]) => sum(findSymbol(id)!, pts);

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
  assert.equal(r.prev, 0); // 보통에서 과열로 바뀜
  assert.deepEqual(r.ribbon, [1, 0, -1, -1, -1]);
  assert.equal(r.day, null); // MES는 데이 판단을 나스닥100 지수로
  assert.deepEqual(r.pct.find((p) => p.key === "adx"), { key: "adx", r: 0.9, main: true });
});

test("futures judged by one index share a row; others keep their own", () => {
  const rows = [{ id: "a", judge: "코스피200 지수" }, { id: "b", judge: "코스피200 지수" }, { id: "c", judge: null }, { id: "d", judge: null }];
  assert.deepEqual(byMarket(rows).map((g) => g.map((x) => x.id)), [["a", "b"], ["c"], ["d"]]);
  assert.equal(futureName("MNQ 마이크로 나스닥100"), "MNQ");
  assert.equal(futureName("미니코스피200"), "미니코스피200 선물");
});

test("signs use one minus and drop it when the number rounds to zero", () => {
  assert.equal(signed(-0.5, 2), "−0.50");
  assert.equal(signed(-0.0004, 3), "0.000");
  assert.equal(signed(0.034, 2), "+0.03");
  assert.equal(signed(0.034, 2, false), "0.03");
  assert.equal(signed(null, 2), "–");
  assert.equal(pctText(0.007), "0.0%");
  assert.equal(shortName("btc (업비트 원화)"), "btc (업비트)");
  assert.equal(shortName("BTCUSDT (Binance 선물)"), "BTCUSDT");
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

test("spark is scaled to 0..100; a flat series sits in the middle", () => {
  assert.deepEqual(sparkOf([10, 15, 20]), [0, 50, 100]);
  assert.deepEqual(sparkOf([5, 5]), [50, 50]);
});

test("one bad or slow symbol does not take the others down", async () => {
  const symbols = ["MES", "MNQ", "MYM", "MCL"].map((x) => findSymbol(x)!);
  const o = await buildOverview(async (id) => {
    if (id === "MNQ") throw new Error("down");
    if (id === "MYM") return new Promise(() => {}); // 끝나지 않음
    return { points: [pt(0, 0), pt(1, 2)], failedYears: id === "MCL" ? [2026] : [] };
  }, { symbols, deadlineMs: 50, now: new Date("2026-12-22T00:00:00Z") });
  assert.deepEqual(o.rows.map((r) => r.id), ["MES"]);
  assert.deepEqual(o.errors.map((e) => [e.id, e.error]), [
    ["MNQ", "down"], ["MYM", "시간 안에 받지 못했습니다"], ["MCL", "올해 시세를 받지 못했습니다"],
  ]);
});
