import { test } from "node:test";
import assert from "node:assert/strict";
import { headline } from "../src/app/Today";
import type { OverviewRow } from "../src/lib/overview";

const row = (label: string, side: -1 | 0 | 1 | null, w: number | null) => ({ id: label, label, side, size: w === null ? null : { w, asOf: "2026-12-18" } }) as unknown as OverviewRow;

test("the headline leads with volatility sizing, then the equity regime", () => {
  const a = row("S&P500 지수", -1, 0.62), b = row("BTCUSDT (Binance 선물)", null, 0.45), c = row("코스피200", 1, 0.95);
  const h = headline([a, c], [a, b, c]);
  assert.equal(h.big, "평소보다 많이 흔들리는 2종은 계약 수를 줄일 때");
  assert.match(h.small, /^가장 크게 줄이는 곳은 BTCUSDT\(×0\.45\), S&P500.*주가지수 스윙은 추세가 과열인 S&P500/);
});

test("calm markets say so", () => {
  const c = row("코스피200", 0, 1.02);
  assert.deepEqual(headline([c], [c]), { big: "변동성은 평소 수준, 계약 수는 그대로", small: "비중을 바꿀 근거가 없습니다." });
  assert.equal(headline([], []).big, "판단을 받지 못했습니다");
});
