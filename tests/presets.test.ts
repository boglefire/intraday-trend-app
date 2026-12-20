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
