import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Envelope } from "../src/lib/sonbal";
import { SonbalError } from "../src/lib/sonbal";
import { loadYahooYear } from "../src/lib/sources/yahoo";
import { loadBinanceYear } from "../src/lib/sources/binance";
import { loadUpbitYear } from "../src/lib/sources/upbit";
import { loadKisYear, contractsFor } from "../src/lib/sources/kis";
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

test("kis: contract codes cover the year and the first months of the next", () => {
  assert.deepEqual(contractsFor("GXM", "HMUZ", 2026), ["GXMH26", "GXMM26", "GXMU26", "GXMZ26", "GXMH27"]);
  assert.equal(contractsFor("VN", "FGHJKMNQUVXZ", 2026).length, 15);
});

test("kis: trims padded prices, picks the nearest contract each day, follows index_key", async () => {
  const h = fx("kis-GXMH26.json"); // 2026-03-16..20
  const m = {
    output1: { index_key: "" },
    output2: ["20260316", "20260320", "20260323"].map((d) => ({ data_date: d, open_price: " 100", high_price: " 110", low_price: " 90", last_price: " 105" })),
  };
  const seen: string[] = [];
  const bars = await loadKisYear({ product: "GXM", exchange: "EUREX", months: "HMUZ" }, 2026, async (_n, a: any) => {
    const code = a.params.SRS_CD;
    seen.push(`${code}:${a.params.QRY_TP}`);
    if (code === "GXMH26") return ok(a.params.QRY_TP === "Q" ? h : { output1: { index_key: "" }, output2: [] });
    if (code === "GXMM26") return ok(m);
    throw new SonbalError("upstream_error", "HTTP 500 from kis: 종목 없음");
  }, new Date("2026-03-25T00:00:00Z")); // U26 이후는 아직 상장 전
  const byDate = Object.fromEntries(bars.map((b) => [b.date, b]));
  assert.equal(byDate["2026-03-16"].close, 23617); // H26 is nearer
  assert.equal(byDate["2026-03-23"].close, 105); // after H26 expiry, M26
  assert.ok(seen.includes("GXMH26:P")); // followed index_key 20260316
});

test("kis: a hub failure is not mistaken for 'no contract'", async () => {
  await assert.rejects(
    loadKisYear({ product: "GXM", exchange: "EUREX", months: "HMUZ" }, 2026, async () => {
      throw new SonbalError("hub_error", "down");
    })
  );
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
