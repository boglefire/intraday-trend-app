import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { getSeries } from "../src/lib/krx";
import { JUDGE_INDEX, SYMBOLS, findSymbol, hasFuture, type SymbolSpec } from "../src/lib/symbols";
import type { Bar } from "../src/lib/bars";

beforeEach(() => { process.env.SONBAL_URL = "https://hub.example/mcp"; process.env.SONBAL_TOKEN = "t"; });

// 선물은 지수와 같은 움직임에 분기마다 만기 교체 차이(1.5%)가 쌓이고, 하루 안의 몸통은 절반입니다.
function year(s: SymbolSpec, y: number): Bar[] {
  const idx = s.group === "지수", out: Bar[] = [];
  for (let d = new Date(Date.UTC(y, 0, 1)); d.getUTCFullYear() === y; d = new Date(d.getTime() + 86400_000)) {
    if ([0, 6].includes(d.getUTCDay())) continue;
    const i = d.getTime() / 86400_000, k = idx ? 1 : 1.015 ** ((y - 2020) * 4 + Math.floor(d.getUTCMonth() / 3));
    const c = (100 + 8 * Math.sin(i / 23) + 2 * Math.sin(i / 5)) * k, o = c - Math.sin(i * 1.7) * (idx ? 1 : 0.5) * k;
    out.push({ date: d.toISOString().slice(0, 10), open: o, high: Math.max(o, c) + k, low: Math.min(o, c) - k, close: c });
  }
  return out;
}
const asked: string[] = [];
const opts = { cache: <T>(fn: () => Promise<T>) => fn, loadYear: async (s: SymbolSpec, y: number) => { asked.push(s.id); return year(s, y); } };
const get = (id: string) => getSeries(id, "2024-01-01", "2026-06-30", 20, opts);

test("an overseas index future is read entirely from its index", async () => {
  asked.length = 0;
  const f = await get("MES");
  assert.deepEqual(Array.from(new Set(asked)), ["IDX-SPX"]); // 연결선물은 받지도 않음
  assert.deepEqual(f.points, (await get("IDX-SPX")).points);
  assert.match(f.source, /S&P500 지수로 판단/);
});

test("a domestic future takes multi-day measures from the index and only intraday ones from the future", async () => {
  const [k, ix, fut] = [await get("코스피200"), await get("IDX-KS200"), await getSeries("미국달러", "2024-01-01", "2026-06-30", 20, opts)];
  const a = k.points.at(-1)!, b = ix.points.at(-1)!, c = fut.points.at(-1)!; // 미국달러는 같은 선물 모양의 봉
  assert.equal(a.close, b.close);
  for (const x of ["adx", "er", "volRatio"] as const) assert.equal(a.rg!.v[x], b.rg!.v[x], x);
  for (const x of ["niti", "trendFrac", "chopFrac"] as const) assert.equal(a.rg!.v[x], c.rg!.v[x], x);
  assert.notEqual(a.rg!.v.niti, b.rg!.v.niti);
  assert.equal(a.rg!.sd, b.rg!.sd);
});

test("every equity-index future has an index, and commodities keep their own prices", () => {
  for (const [f, i] of Object.entries(JUDGE_INDEX)) { assert.ok(findSymbol(f) && findSymbol(i), f); assert.ok(hasFuture(i)); }
  assert.deepEqual(SYMBOLS.filter((s) => s.group === "지수" && !hasFuture(s.id)).map((s) => s.id), ["IDX-HSI", "IDX-TWII"]);
  assert.equal(JUDGE_INDEX.MGC, undefined);
});
