import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { getSeries } from "../src/lib/krx";
import type { Bar } from "../src/lib/bars";

beforeEach(() => { process.env.SONBAL_URL = "https://hub.example/mcp"; process.env.SONBAL_TOKEN = "t"; });
function year(y: number): Bar[] {
  const out: Bar[] = [];
  let c = 100;
  for (let d = new Date(Date.UTC(y, 0, 1)), i = 0; d.getUTCFullYear() === y; d = new Date(d.getTime() + 86400_000), i++) {
    if ([0, 6].includes(d.getUTCDay())) continue;
    const o = c; c = o + 2 * Math.sin(i / 9) + Math.cos(i * 7.3);
    out.push({ date: d.toISOString().slice(0, 10), open: o, high: Math.max(o, c) + 1 + Math.abs(Math.sin(i)), low: Math.min(o, c) - 1, close: c });
  }
  return out;
}
// 국내 선물(data.go.kr)과 KIS는 최근 날짜부터, 또는 월물별로 섞여서 옵니다.
test("the regime does not depend on the order the source returned the bars", async () => {
  const run = (f: (b: Bar[]) => Bar[]) => getSeries("BTCUSDT", "2026-01-01", "2026-06-30", 20, { cache: (fn) => fn, loadYear: async (_s, y) => f(year(y)) });
  const a = await run((b) => b), b = await run((x) => [...x].reverse()), c = await run((x) => [...x.filter((_, i) => i % 2), ...x.filter((_, i) => !(i % 2))]);
  assert.deepEqual(b.points, a.points);
  assert.deepEqual(c.points, a.points);
});
