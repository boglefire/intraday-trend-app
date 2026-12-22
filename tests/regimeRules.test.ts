import { test } from "node:test";
import assert from "node:assert/strict";
import { profileFor, readToday, swingScore, daySignals } from "../src/lib/regimeRules";

test("profile: sector and day market per app symbol", () => {
  assert.deepEqual([profileFor("미니코스피200").sector, profileFor("미니코스피200").day], ["주가지수", "국내"]);
  assert.equal(profileFor("IDX-NDX").day, "미국");
  assert.equal(profileFor("MNQ").day, null);
  assert.equal(profileFor("MNQ").dayHint, true);
  assert.equal(profileFor("MCL").sector, "에너지");
  assert.equal(profileFor("KRW-BTC").sector, "코인");
  assert.equal(profileFor("KRW-BTC").weekends, true);
  assert.equal(profileFor("MES").roll, true);
  assert.equal(profileFor("코스피200").roll, false);
});

test("rules: only verdicts that passed are used, by sector", () => {
  const eq = profileFor("MES");
  assert.ok(eq.swing.length > 0 && eq.swing.every((v) => v.useful && v.kind === "스윙" && v.scope === "주가지수"));
  assert.ok(eq.swing.some((v) => v.ind === "adx" && v.out === "S1" && v.diff < 0));
  assert.equal(profileFor("MCL").swing.length, 0); // 에너지는 통과한 지표 없음
  assert.ok(profileFor("코스닥150").dayRules.some((v) => v.ind === "er" && v.out === "D3"));
});

test("swing score: high ADX on equities reads as overheated (negative)", () => {
  const p = profileFor("MES");
  const t = { niti: 1, er: 1, volRatio: 1, adx: 2, trendFrac: 1, chopFrac: 1 } as const;
  assert.ok(swingScore(p, t) < 0);
  assert.ok(swingScore(p, { ...t, adx: 0 }) > 0);
  assert.equal(swingScore(p, { ...t, adx: 1 }), 0);
  assert.equal(swingScore(profileFor("MCL"), t), 0);
  const lines = readToday(p, t);
  assert.ok(lines.swing.some((l) => l.text.includes("ADX")));
});

test("day signals: high efficiency ratio on domestic futures means more trend days", () => {
  const p = profileFor("코스피200");
  const t = { niti: 1, er: 2, volRatio: 1, adx: 1, trendFrac: 1, chopFrac: 1 } as const;
  assert.ok(daySignals(p, t) > 0);
  assert.equal(daySignals(profileFor("MCL"), t), 0);
});

test("sentences use the right Korean particle after each outcome name", async () => {
  const { iGa, OUT_LABEL } = await import("../src/lib/regimeRules");
  assert.equal(iGa("5일 채널 돌파 손익"), "5일 채널 돌파 손익이");
  assert.equal(iGa("추세 지속도"), "추세 지속도가");
  assert.equal(iGa("추세일 비율"), "추세일 비율이");
  const lines = readToday(profileFor("MES"), { niti: 1, er: 1, volRatio: 1, adx: 0, trendFrac: 1, chopFrac: 1 });
  assert.ok(lines.swing.some((l) => l.text.includes("5일 채널 돌파 손익이 높았던")), JSON.stringify(lines.swing));
  assert.ok(!lines.swing.some((l) => /손익가|비율가|지속도이 /.test(l.text)));
  assert.ok(Object.values(OUT_LABEL).length === 5);
});

test("rule vs reference: equities and livestock swing are rules, metals/coins/day are reference", async () => {
  const { swingIsRule, ruleKeys } = await import("../src/lib/regimeRules");
  assert.equal(swingIsRule(profileFor("MES")), true);
  // 주가지수는 지수 일봉으로 검증했으므로 지수 차트도 규칙입니다
  assert.equal(swingIsRule(profileFor("IDX-NDX")), true);
  assert.equal(profileFor("MES").judge, "S&P500 지수");
  assert.equal(profileFor("MGC").judge, null);
  assert.equal(profileFor("IDX-TWII").sector, "주가지수");
  assert.deepEqual(["SIL", "GF", "HE", "HO", "RB", "ZS", "ZC"].map((id) => profileFor(id).sector), ["금속", "축산", "축산", "에너지", "에너지", "농산", "농산"]);
  // 축산은 4단계에서 좋아졌지만 처음 보는 시기에서 나아지지 않아 참고로 내렸습니다(5단계)
  assert.equal(swingIsRule(profileFor("LE")), false);
  assert.equal(swingIsRule(profileFor("MGC")), false);
  assert.equal(swingIsRule(profileFor("KRW-BTC")), false);
  assert.equal(swingIsRule(profileFor("MCL")), false);
  assert.deepEqual(ruleKeys(profileFor("MES")).sort(), ["adx", "er"]);
  assert.deepEqual(ruleKeys(profileFor("KRW-BTC")), []);
});
