import { test } from "node:test";
import assert from "node:assert/strict";
import { computeNiti, windowFrom } from "../src/lib/niti";
import type { Bar } from "../src/lib/bars";

// 30 days; day i: open 100, close 100 ± i%3 pattern, high/low ±2
function bars(n: number, f: (i: number) => Partial<Bar> = () => ({})): Bar[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const close = i % 2 === 0 ? 101 : 99;
    return { date: d, open: 100, high: 102, low: 98, close, ...f(i) };
  });
}

test("first atrPeriod-1 days have no value; later days have value and signed", () => {
  const out = computeNiti(bars(30), 20, 5);
  assert.equal(out.length, 30);
  assert.equal(out[18].value, null);
  assert.notEqual(out[19].value, null);
  assert.ok(out[25].value! > 0);
});

test("down day: signed negative, value positive and equal size", () => {
  const out = computeNiti(bars(30), 20, 5);
  const down = out[21]; // i odd → close 99 < open 100
  assert.ok(down.signed! < 0);
  assert.ok(down.value! > 0);
  assert.equal(Math.abs(down.signed!), down.value);
  assert.ok(out[22].signed! > 0);
});

test("close equals open gives zero", () => {
  const out = computeNiti(bars(30, (i) => (i === 25 ? { close: 100 } : {})), 20, 5);
  assert.equal(out[25].value, 0);
  assert.equal(out[25].signed, 0);
});

test("ma appears once maPeriod values exist", () => {
  const out = computeNiti(bars(30), 20, 5);
  assert.equal(out[22].ma, null);
  assert.notEqual(out[23].ma, null);
});

test("unsorted and duplicate dates are sorted and de-duplicated", () => {
  const b = bars(25);
  const out = computeNiti([...b].reverse().concat([b[3]]), 20, 5);
  assert.equal(out.length, 25);
  assert.equal(out[0].time, "2026-01-01");
});

test("windowFrom cuts days before start and averages the shown values", () => {
  const out = computeNiti(bars(30), 20, 5);
  const w = windowFrom(out, "2026-01-26");
  assert.equal(w.points[0].time, "2026-01-26");
  const vals = w.points.map((p) => p.value!).filter((v) => v !== null);
  assert.equal(w.nitiMean, vals.reduce((s, v) => s + v, 0) / vals.length);
});
