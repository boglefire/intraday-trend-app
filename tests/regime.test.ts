import { test } from "node:test";
import assert from "node:assert/strict";
import type { Bar } from "../src/lib/bars";
import { computeRegime, rollAdjust, channelS1Forward } from "../src/lib/regime";

const day = (i: number) => new Date(Date.UTC(2020, 0, 1) + i * 86400_000).toISOString().slice(0, 10);
// 분석 코드(regime/indicators.py)와 같은 합성 시세. 기대값은 파이썬으로 계산한 값입니다.
function synth(n = 700): Bar[] {
  const c = Array.from({ length: n }, (_, i) => 100 + 10 * Math.sin(i / 15) + 0.05 * i);
  const o = c.map((_, i) => (i === 0 ? c[0] : c[i - 1] + 0.3 * Math.sin(i / 3)));
  return c.map((cl, i) => ({
    date: day(i),
    open: o[i],
    high: Math.max(o[i], cl) + 1 + 0.5 * Math.abs(Math.sin(i / 7)),
    low: Math.min(o[i], cl) - 1 - 0.5 * Math.abs(Math.cos(i / 5)),
    close: cl,
  }));
}
const near = (a: number | null, b: number | null, tol: number, label: string) => {
  if (b === null) return assert.equal(a, null, label);
  assert.ok(a !== null && Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`);
};

test("regime: indicator values match the Python analysis", () => {
  const r = computeRegime(synth(), { weekends: true });
  const want: Record<number, Record<string, number | null>> = {
    299: { niti: 0.19823543960785503, er: 1.0, volRatio: 1.1137772737730394, adx: 82.30225996948991, trendFrac: 0, chopFrac: 0 },
    499: { niti: 0.13307437563356533, er: 0.9317822925902095, volRatio: 1.0198253778403232, adx: 86.71991205733228, trendFrac: 0, chopFrac: 0 },
    680: { niti: 0.16381192608595133, er: 1.0, volRatio: 1.0445972371564207, adx: 85.24380574176861, trendFrac: 0, chopFrac: 0 },
  };
  for (const [i, w] of Object.entries(want)) for (const [k, v] of Object.entries(w)) near((r[+i] as any)[k], v, 1e-6, `${k}@${i}`);
  const ranks: Record<number, Record<string, number | null>> = {
    299: { niti: 0.862, er: 0.69, adx: 0.826, volRatio: null, trendFrac: 0.5, chopFrac: 0.446 },
    499: { niti: 0.406, er: 0.278, adx: 0.934, volRatio: 0.202, trendFrac: 0.5, chopFrac: 0.414 },
    680: { niti: 0.586, er: 0.69, adx: 0.926, volRatio: 0.758, trendFrac: 0.5, chopFrac: 0.412 },
  };
  for (const [i, w] of Object.entries(ranks)) for (const [k, v] of Object.entries(w)) near(r[+i].rank[k as keyof typeof r[0]["rank"]], v, 1e-9, `rank ${k}@${i}`);
});

test("regime: a later bar never changes an earlier value", () => {
  const a = synth();
  const b = a.map((x, i) => (i === 699 ? { ...x, close: x.close + 30, high: x.high + 30 } : x));
  const ra = computeRegime(a, { weekends: true }), rb = computeRegime(b, { weekends: true });
  assert.deepEqual(rb.slice(0, 699), ra.slice(0, 699));
});

test("regime: weekends are dropped unless asked (coins keep them)", () => {
  const bars = synth(30);
  const weekdays = bars.filter((b) => { const d = new Date(b.date + "T00:00:00Z").getUTCDay(); return d !== 0 && d !== 6; });
  assert.equal(computeRegime(bars).length, weekdays.length);
  assert.equal(computeRegime(bars, { weekends: true }).length, 30);
});

test("rollAdjust: a jump at the open larger than 2 ATR is removed from earlier prices", () => {
  const bars: Bar[] = Array.from({ length: 60 }, (_, i) => {
    const base = i < 40 ? 100 : 110; // 40일째 시가에서 +10 (ATR 약 2의 5배)
    return { date: day(i), open: base, high: base + 1, low: base - 1, close: base };
  });
  const { bars: adj, hits } = rollAdjust(bars);
  assert.equal(hits, 1);
  assert.ok(Math.abs(adj[39].close - 110) < 1e-9);
  assert.equal(adj[40].close, 110);
});

test("channelS1: forward 20-day 5-day channel P&L matches the Python analysis", () => {
  const s1 = channelS1Forward(synth());
  const want: Record<number, number | null> = { 25: 1.6402122316629955, 299: 0.5121551054975243, 499: 3.0062248057237246, 679: 0.7169378863365886, 680: null };
  for (const [i, v] of Object.entries(want)) near(s1[+i], v, 1e-9, `S1@${i}`);
});
