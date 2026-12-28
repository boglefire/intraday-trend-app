import { test } from "node:test";
import assert from "node:assert/strict";
import { adjustText, buildPlan, contracts, headline, isMine, whyOf } from "../src/lib/plan";
import type { OverviewRow } from "../src/lib/overview";

const row = (id: string, label: string, o: Partial<OverviewRow> = {}) =>
  ({ id, label, group: "해외 선물", sector: "주가지수", judge: null, trade: null, twin: false, side: null, rule: false, since: 3, pct: [], size: null, ...o }) as unknown as OverviewRow;
const ks = { judge: "코스피200 지수", rule: true, side: 1 as const, size: { w: 0.95, asOf: "2026-12-18", prev: 1.02 } };
const rows = [
  row("코스피200", "코스피200", { ...ks, group: "국내 선물" }), row("미니코스피200", "미니코스피200", { ...ks, group: "국내 선물" }),
  row("MES", "MES 마이크로 S&P500", { judge: "S&P500 지수", rule: true, side: -1, size: { w: 0.62, asOf: "2026-12-18", prev: 0.7 }, pct: [{ key: "adx", r: 0.874, main: true }] }),
  row("MGC", "GC 금", { sector: "금속", trade: "MGC", side: 1, size: { w: 1.3, asOf: "2026-12-18" } }),
  row("NG", "NG 천연가스", { sector: "에너지" }),
];

test("fixed contracts: one multiplier per market from volatility only", () => {
  const p = buildPlan(rows, null, "fixed");
  assert.deepEqual(p.map((x) => [x.name, x.mult, x.act]), [["코스피200", 0.95, "keep"], ["S&P500", 0.62, "cut"], ["금", 1.3, "add"]]);
  assert.deepEqual(p[0].futures.map((f) => f.name), ["코스피200 선물", "미니코스피200 선물"]);
  assert.equal(p[2].futures[0].name, "MGC");
  assert.deepEqual(p.map((x) => x.code), ["", "MES", "MGC"]); // 원래 크기 자료(GC)로 봐도 매매하는 코드로 적음
  assert.equal(whyOf(p[1]), "평소의 1.6배로 흔들립니다. 지난주: 30% 줄이기.");
});

test("ATR sizing: only the validated equity regime, never multiplied by volatility", () => {
  const p = buildPlan(rows, { w: 0.6, asOf: "2026-12-18" }, "atr");
  assert.deepEqual(p.map((x) => [x.name, x.mult]), [["코스피200", 1.5], ["S&P500", 0.5]]);
  assert.equal(whyOf(p[1]), "추세 국면이 과열입니다.");
});

test("the Nasdaq day system is its own line and never goes above 1", () => {
  const p = buildPlan([row("MNQ", "MNQ 마이크로 나스닥100", { judge: "나스닥100 지수" })], { w: 1, asOf: "2026-12-18" }, "fixed");
  assert.deepEqual(p.map((x) => [x.key, x.day, x.act]), [["NDX-DAY", true, "keep"]]);
});

test("contracts round down; coins keep decimals", () => {
  assert.deepEqual(contracts(10, 0.62, false).n, 6);
  assert.equal(contracts(1, 0.62, false).n, 0);
  assert.equal(contracts(5, 0.92, false).n, 5); // 평소대로면 줄이지 않음
  assert.equal(contracts(10, 0.7, false).n, 7); // 6.999…로 내려가지 않게
  assert.equal(contracts(0.5, 0.44, true).n, 0.22);
});

test("the headline speaks about my symbols once contracts are entered", () => {
  const p = buildPlan(rows, null, "fixed"), mine = p.filter((x) => isMine(x, { MES: 10 }));
  assert.equal(headline(p, "fixed", false).big, "이번 주는 1개의 계약 수를 줄이세요");
  assert.equal(headline(mine, "fixed", true).big, "이번 주는 내 종목 1개의 계약 수를 줄이세요");
  assert.equal(headline(p.filter((x) => x.act === "keep"), "fixed", false).big, "이번 주는 모두 평소 계약 수대로 하세요");
  assert.equal(headline([], "fixed", false).big, "판단을 받지 못했습니다");
});

test("a multiplier reads as what to do", () => {
  assert.deepEqual([0.62, 0.95, 1.5, 0.5].map(adjustText), ["38% 줄이기", "평소대로", "50% 늘리기", "50% 줄이기"]);
});
