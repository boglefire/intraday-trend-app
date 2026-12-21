import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { getSeries, SeriesError } from "../src/lib/krx";
import { SYMBOLS, findSymbol } from "../src/lib/symbols";
import type { Bar } from "../src/lib/bars";

beforeEach(() => {
  delete process.env.SONBAL_URL;
  delete process.env.SONBAL_TOKEN;
  delete process.env.DATA_GO_KR_SERVICE_KEY;
});

const noCache = <T>(fn: () => Promise<T>) => fn;
function days(from: string, n: number): Bar[] {
  const out: Bar[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    const s = new Date(d.getTime() + i * 86400_000).toISOString().slice(0, 10);
    out.push({ date: s, open: 100, high: 103, low: 97, close: i % 2 ? 99 : 102 });
  }
  return out;
}

test("the list keeps the old ids and has the three groups", () => {
  for (const id of ["코스피200", "미니코스피200", "코스닥150", "미국달러", "10년국채"]) assert.ok(findSymbol(id), id);
  assert.deepEqual([...new Set(SYMBOLS.map((s) => s.group))], ["국내 선물", "해외 선물", "지수", "코인"]);
  assert.equal(findSymbol("K200옵션"), undefined);
  assert.equal(new Set(SYMBOLS.map((s) => s.id)).size, SYMBOLS.length);
});

test("an unknown id is a bad request", async () => {
  await assert.rejects(getSeries("없는종목", "2026-01-01", "2026-02-01", 20), (e: unknown) => e instanceof SeriesError && e.status === 400);
});

test("a Sonbal symbol without the token says so", async () => {
  await assert.rejects(getSeries("BTCUSDT", "2026-01-01", "2026-02-01", 20), (e: unknown) => e instanceof SeriesError && /SONBAL_TOKEN/.test(e.message));
});

test("warm-up days are fetched and cut; failed years are reported", async () => {
  process.env.SONBAL_URL = "https://hub.example/mcp";
  process.env.SONBAL_TOKEN = "t";
  const asked: number[] = [];
  const r = await getSeries("BTCUSDT", "2026-03-01", "2026-03-31", 20, {
    cache: noCache,
    loadYear: async (_s, y) => {
      asked.push(y);
      if (y === 2025) throw new Error("down");
      return days("2026-01-01", 120);
    },
  });
  // 국면 지표 준비용으로 약 520거래일(ATR 250 + 백분위 250)을 더 받으므로 2023·2024년도 청합니다.
  assert.deepEqual(asked.sort(), [2023, 2024, 2025, 2026]);
  assert.deepEqual(r.failedYears, [2025]);
  assert.equal(r.points[0].time, "2026-03-01");
  assert.ok(r.points.every((p) => p.value !== null && p.ma !== null));
  assert.equal(typeof r.nitiMean, "number");
});

test("every year failing is an error, not an empty chart", async () => {
  process.env.SONBAL_URL = "https://hub.example/mcp";
  process.env.SONBAL_TOKEN = "t";
  await assert.rejects(
    getSeries("BTCUSDT", "2026-02-01", "2026-03-31", 20, { cache: noCache, loadYear: async () => { throw new Error("down"); } }),
    (e: unknown) => e instanceof SeriesError && e.status === 502
  );
});

test("years before a symbol's first usable year are not asked for", async () => {
  process.env.SONBAL_URL = "https://hub.example/mcp";
  process.env.SONBAL_TOKEN = "t";
  const asked: number[] = [];
  // BTCUSDT since 2019: a chart from 2019-03 needs 2018 for warm-up, which must not be fetched
  await getSeries("BTCUSDT", "2019-03-01", "2019-12-31", 20, {
    cache: noCache,
    loadYear: async (_s, y) => {
      asked.push(y);
      return days(`${y}-01-01`, 200);
    },
  });
  assert.deepEqual(asked.sort(), [2019]);
});
