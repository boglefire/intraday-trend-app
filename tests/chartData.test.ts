import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { buildChart } from "../src/lib/chartData";
import type { Bar } from "../src/lib/bars";

beforeEach(() => { process.env.SONBAL_URL = "https://hub.example/mcp"; process.env.SONBAL_TOKEN = "t"; });

function year(y: number): Bar[] {
  const out: Bar[] = [];
  for (let d = new Date(Date.UTC(y, 0, 1)); d.getUTCFullYear() === y; d = new Date(d.getTime() + 86400_000)) {
    const w = d.getUTCDay();
    if (w === 0 || w === 6) continue;
    const i = d.getTime() / 86400_000, c = 100 + 10 * Math.sin(i / 25), o = c - Math.sin(i);
    out.push({ date: d.toISOString().slice(0, 10), open: o, high: Math.max(o, c) + 1, low: Math.min(o, c) - 1, close: c });
  }
  return out;
}
const opts = { cache: <T>(fn: () => Promise<T>) => fn, loadYear: async (_s: unknown, y: number) => year(y) };
const now = new Date("2026-06-30T12:00:00Z");

test("every column lines up with the dates and the last day matches the status", async () => {
  const d = await buildChart("MES", "3y", "original", now, opts);
  const n = d.t.length;
  assert.ok(n > 700);
  assert.equal(d.t[0] >= "2023-06-30", true);
  for (const col of [d.c, d.side, d.day, d.td, d.s1, d.body, ...Object.values(d.r), ...Object.values(d.v)]) assert.equal(col!.length, n);
  assert.deepEqual(d.keys.map((k) => k.key).sort(), ["adx", "er"]);
  assert.equal(d.judge, "S&P500 지수");
  assert.equal(d.rule, true);
  assert.equal(d.now!.side, d.side.at(-1));
  assert.equal(d.now!.date, d.t.at(-1));
  assert.equal(d.w.length, n);
  assert.equal(d.w.at(-1), Number(d.size!.w.toFixed(3))); // 차트 끝값 = 상태 줄의 비중
  assert.equal(d.s1.at(-1), null); // 뒤 20일이 아직 없음
});

test("ADX thirds decide the side; the efficiency ratio only breaks the middle", async () => {
  const d = await buildChart("MES", "3y", "original", now, opts);
  d.r.adx!.forEach((r, i) => {
    if (r === null || Math.abs(r - 1 / 3) < 0.001 || Math.abs(r - 2 / 3) < 0.001) return;
    const e = d.r.er![i];
    if (r < 2 / 3 && r >= 1 / 3 && (e === null || Math.abs(e - 1 / 3) < 0.001 || Math.abs(e - 2 / 3) < 0.001)) return;
    const third = (x: number) => (x >= 2 / 3 ? -1 : x < 1 / 3 ? 1 : 0);
    assert.equal(d.side[i] || 0, third(r) || third(e ?? 0.5), d.t[i]);
  });
});

test("the whole-history span starts at the symbol's first year", async () => {
  const d = await buildChart("BTCUSDT", "all", "original", now, opts);
  assert.equal(d.t[0].slice(0, 4), "2019");
});

test("the volatility size is empty for sectors where it failed and never above 1 where only reducing passed", async () => {
  const cl = await buildChart("MCL", "3y", "original", now, opts);
  assert.deepEqual([cl.size, cl.sizeMode, cl.w], [null, null, []]);
  const corn = await buildChart("ZC", "3y", "original", now, opts);
  assert.equal(corn.sizeMode, "줄이기만");
  assert.ok(corn.w.some((x) => x !== null) && corn.w.every((x) => x === null || x <= 1));
});
