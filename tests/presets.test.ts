import { test } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, DEFAULT_PRESET } from "../src/lib/presets";
import { findSymbol } from "../src/lib/symbols";

test("every preset names real symbols, names are unique, the default exists", () => {
  assert.ok(PRESETS.length >= 6);
  assert.equal(new Set(PRESETS.map((p) => p.name)).size, PRESETS.length);
  for (const p of PRESETS) {
    assert.ok(p.charts.length > 0, p.name);
    for (const c of p.charts) assert.ok(findSymbol(c.asset), `${p.name}: ${c.asset}`);
  }
  assert.ok(PRESETS.some((p) => p.name === DEFAULT_PRESET));
});

test("presets match the regime analysis: day sets have a day verdict, swing sets have swing verdicts", async () => {
  const { profileFor } = await import("../src/lib/regimeRules");
  for (const p of PRESETS.filter((x) => x.group === "데이 트레이딩"))
    for (const c of p.charts) { const f = profileFor(c.asset); assert.ok(f.day || f.dayHint, `${p.name}: ${c.asset}`); }
  for (const p of PRESETS.filter((x) => x.group === "스윙 트레이딩"))
    for (const c of p.charts) assert.ok(profileFor(c.asset).swing.length > 0, `${p.name}: ${c.asset}`);
  const none = PRESETS.find((x) => x.name === "판정 없는 섹터")!;
  for (const c of none.charts) assert.equal(profileFor(c.asset).swing.length, 0, c.asset);
});
