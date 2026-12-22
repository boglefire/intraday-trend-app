import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scaleStates, scaleScore, scaleVerdicts, SCALE_STATES } from "../src/lib/scaleup";

// 기준값은 분석 코드(stage6_scaleup.unit_frame)로 같은 합성 자료에서 계산했습니다.
const fx = JSON.parse(readFileSync(new URL("./fixtures/scaleup.json", import.meta.url), "utf8"));

test("account states match the analysis code on the same data", () => {
  const t = scaleStates(fx.pnl, fx.m);
  for (const k of SCALE_STATES) {
    const tail = t[k].slice(-60);
    assert.deepEqual(tail, fx.tail_t[k], k);
  }
});

test("coin account rules come from the exported verdicts and read in the right direction", () => {
  const vs = scaleVerdicts("코인 계좌");
  assert.ok(vs.length >= 5);
  assert.ok(vs.every((v) => v.diff < 0)); // 모두 '높으면 그 뒤가 덜 좋았다'
  const hot = Object.fromEntries(SCALE_STATES.map((k) => [k, 2])) as never;
  const cold = Object.fromEntries(SCALE_STATES.map((k) => [k, 0])) as never;
  assert.ok(scaleScore("코인 계좌", hot).score < 0);
  assert.ok(scaleScore("코인 계좌", cold).score > 0);
  assert.equal(scaleVerdicts("해외 계좌").length, 0);
});

import { symbolBalance, analysisTarget, isUsable } from "../src/lib/scaleup";
test("per-symbol balance uses the group's direction rules and gives an index the same answer as its future", () => {
  assert.equal(analysisTarget("KRW-BTC"), "BTC");
  assert.equal(analysisTarget("BNBUSDT"), "BNB");
  assert.equal(analysisTarget("MES"), "IDX-SPX");
  assert.equal(analysisTarget("MGC"), "GC");
  assert.ok(isUsable("주가지수", "양방향"));
  assert.ok(!isUsable("코인", "양방향"));
  assert.ok(!isUsable("에너지", "매수")); // 만기 교체 보정을 엄격하게 하면 버티지 못함
  assert.ok(isUsable("축산", "매수") && isUsable("농산", "매수"));
  const pts = fx.pnl.map((p: number, i: number) => ({ time: `d${i}`, rg: { sd: p, sl: p > 0 ? p : 0, ss: p < 0 ? p : 0,
    r: { volRatio: fx.m.m_vol[i], adx: fx.m.m_adx[i], er: fx.m.m_er[i] } } }));
  assert.deepEqual(symbolBalance("IDX-SPX", "주가지수", "양방향", pts), symbolBalance("MES", "주가지수", "양방향", pts));
  const b = symbolBalance("MES", "주가지수", "양방향", pts)!;
  assert.ok(b.usable && b.lines.length > 0);
  // 같은 자료면 상태는 분석 코드와 같음 → 마지막 날 3분위로 점수를 다시 계산
  const want = b.lines.reduce((a, l) => { const t = fx.tail_t[l.v.state].at(-1); return a + (t === 2 ? Math.sign(l.v.diff) : t === 0 ? -Math.sign(l.v.diff) : 0); }, 0);
  assert.equal(b.score, want);
});
