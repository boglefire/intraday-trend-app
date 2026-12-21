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
