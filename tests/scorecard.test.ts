import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { forwardDays, frozenSide, scorecard, type FwdPoint } from "../src/lib/scorecard";
import { volSize, weeklySizes, sizeFor, sizeMode } from "../src/lib/volsize";
import { swingSide, profileFor } from "../src/lib/regimeRules";

const p = (time: string, adx: 0 | 1 | 2 | null, sd: number | null, er: 0 | 1 | 2 | null = 1): FwdPoint => ({ time, rg: { t: { adx, er }, sd } });

test("only verdicts from the freeze date count, each against the next day's result", () => {
  const d = forwardDays([p("2026-12-21", 2, 9), p("2026-12-22", 2, 9), p("2026-12-23", 0, -1), p("2026-12-24", 1, 0.5), p("2026-12-28", 2, null)]);
  assert.deepEqual(d.map((x) => [x.d, x.side, x.pnl]), [["2026-12-23", -1, -1], ["2026-12-24", 1, 0.5]]);
  assert.equal(d[0].rule, -0.5);
  assert.ok(Math.abs(d[1].rule - (0.75 - 0.03)) < 1e-12); // 0.5 → 1.5배로 바꾼 비용
});
test("the scorecard averages markets per day and is empty before the first result", () => {
  const e = scorecard([forwardDays([p("2026-12-22", 2, 1)])]);
  assert.deepEqual([e.days, e.curve, e.side.map((s) => s.avg)], [0, [], [null, null, null]]);
  const a = forwardDays([p("2026-12-22", 2, 0), p("2026-12-23", 2, -2)]), b = forwardDays([p("2026-12-22", 0, 0), p("2026-12-23", 0, 1)]);
  const s = scorecard([a, b]);
  assert.deepEqual(s.curve, [{ d: "2026-12-23", base: -0.5, rule: 0.25 }]);
  assert.deepEqual(s.side.map((x) => [x.side, x.n, x.avg]), [[-1, 1, -2], [0, 0, null], [1, 1, 1]]);
});
test("the frozen rule equals today's app rule at the freeze", () => {
  for (const adx of [0, 1, 2] as const) for (const er of [0, 1, 2] as const)
    assert.equal(frozenSide({ adx, er }) || 0, swingSide(profileFor("IDX-SPX"), { rg: { t: { niti: 1, er, volRatio: 1, adx, trendFrac: 1, chopFrac: 1 } } }) || 0, `${adx}${er}`);
  assert.equal(frozenSide({ adx: 2, er: null }), null);
});
test("weekly volatility size matches the analysis code", () => {
  const fx = JSON.parse(readFileSync(new URL("./fixtures/volsize.json", import.meta.url), "utf8"));
  const w = weeklySizes(fx.bars).slice(-120);
  fx.weekly.forEach((x: number | null, i: number) => (x === null ? assert.equal(w[i], null) : assert.ok(Math.abs(w[i]! - x) < 1e-9, `${i} ${w[i]} ${x}`)));
  const day = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay(), last = (n: number) => fx.bars.findLastIndex((b: { date: string }) => day(b.date) === n);
  const wed = fx.bars.slice(0, last(3) + 1), fri = fx.bars.slice(0, last(5) + 1);
  assert.equal(volSize(wed, wed.at(-1).date)!.w, weeklySizes(wed).at(-1)); // 주중에는 지난주 값
  assert.equal(volSize(fri, fri.at(-1).date)!.asOf, fri.at(-1).date); // 금요일이 끝나면 바로 새 값
  const monday = new Date(Date.parse(`${fri.at(-1).date}T00:00:00Z`) + 3 * 86400_000).toISOString().slice(0, 10);
  assert.equal(volSize(wed, monday)!.asOf, wed.at(-1).date); // 금요일이 휴장이어도 새 주가 되면 지난주 마지막 날 값
});
test("size is shown only where it passed, and capped where only reducing passed", () => {
  const s = { w: 1.4, asOf: "2026-12-18" };
  assert.equal(sizeMode("스윙", "에너지"), null);
  assert.equal(sizeFor("에너지", s), null);
  assert.equal(sizeFor("주가지수", s)!.w, 1.4);
  assert.equal(sizeFor("농산", s)!.w, 1);
});
