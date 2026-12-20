import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Envelope } from "../src/lib/sonbal";
import { SonbalError } from "../src/lib/sonbal";
import { loadYahooYear } from "../src/lib/sources/yahoo";
import { loadBinanceYear } from "../src/lib/sources/binance";
import { loadUpbitYear } from "../src/lib/sources/upbit";
import { loadDatagokrYear } from "../src/lib/sources/datagokr";

const fx = (n: string) => JSON.parse(readFileSync(`tests/fixtures/${n}`, "utf8"));
const ok = (data: unknown, page?: Envelope["page"]): Envelope => ({ ok: true, data, page });

test("yahoo: CL=F 2025 gives exchange-local dates inside the year, no empty days", async () => {
  const calls: any[] = [];
  const bars = await loadYahooYear({ ticker: "CL=F" }, 2025, async (n, a) => (calls.push([n, a]), ok(fx("yahoo-CL-2025.json"))));
  assert.equal(calls[0][0], "yahoo_chart");
  assert.ok(bars.length > 200);
  assert.ok(bars.every((b) => b.date.startsWith("2025-")));
  assert.equal(bars[0].date, "2025-01-02");
  assert.ok(bars.every((b) => Number.isFinite(b.close) && b.open > 0));
});

test("binance: UTC dates; the candle still open at 'now' is left out", async () => {
  const data = fx("binance-BTCUSDT.json");
  const lastOpen = data.at(-1)[0];
  const bars = await loadBinanceYear({ pair: "BTCUSDT" }, 2025, async () => ok(data), new Date(lastOpen + 3600_000));
  assert.equal(bars[0].date, "2025-12-29");
  assert.ok(!bars.some((b) => b.date === new Date(lastOpen).toISOString().slice(0, 10)));
  assert.equal(bars[0].open, 87920.4);
});

test("upbit: KST dates, pages back with 'to', keeps only the asked year", async () => {
  const pages = [fx("upbit-KRW-BTC.json"), []];
  const asked: any[] = [];
  const bars = await loadUpbitYear({ market: "KRW-BTC" }, 2026, async (_n, a) => (asked.push(a), ok(pages.shift() ?? [])), new Date("2026-06-01T00:00:00Z"));
  assert.deepEqual(bars.map((b) => b.date), ["2026-01-01", "2026-01-02"]);
  assert.equal(bars[1].close, 130150000);
  assert.equal(asked[0].market, "KRW-BTC");
});




test("datagokr through Sonbal: follows answer parts and picks the front month", async () => {
  const d = fx("datagokr-mini-202612.json");
  const items = d.response.body.items.item;
  const half = Math.ceil(items.length / 2);
  const part = (rows: unknown[]) => ({ response: { header: { resultCode: "00" }, body: { totalCount: items.length, items: { item: rows } } } });
  const offsets: unknown[] = [];
  const bars = await loadDatagokrYear({ like: "미니코스피 F", prefix: "미니코스피 F" }, 2026, async (_n, a) => {
    offsets.push(a.offset);
    return a.offset ? ok(part(items.slice(half))) : ok(part(items.slice(0, half)), { next_offset: half });
  }, { useDirect: false });
  assert.deepEqual(offsets, [undefined, half]);
  const dec10 = bars.find((b) => b.date === "2026-12-10")!;
  const dec11 = bars.find((b) => b.date === "2026-12-11")!;
  assert.equal(dec10.close, 827.42); // 202612 on its expiry day
  assert.equal(dec11.close, 774.8); // then 202701
});
