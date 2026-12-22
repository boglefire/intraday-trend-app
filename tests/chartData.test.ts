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
  assert.deepEqual(d.keys.map((k) => k.key), ["adx"]);
  assert.equal(d.rule, true);
  assert.equal(d.now!.side, d.side.at(-1));
  assert.equal(d.now!.date, d.t.at(-1));
  assert.equal(d.s1.at(-1), null); // 뒤 20일이 아직 없음
});

test("percentile thirds and the swing side agree on every day", async () => {
  const d = await buildChart("MES", "3y", "original", now, opts);
  d.r.adx!.forEach((r, i) => {
    if (r === null || Math.abs(r - 1 / 3) < 0.001 || Math.abs(r - 2 / 3) < 0.001) return;
    assert.equal(d.side[i] || 0, r >= 2 / 3 ? -1 : r < 1 / 3 ? 1 : 0, d.t[i]);
  });
});

test("the whole-history span starts at the symbol's first year", async () => {
  const d = await buildChart("BTCUSDT", "all", "original", now, opts);
  assert.equal(d.t[0].slice(0, 4), "2019");
});
