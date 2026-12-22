import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Envelope } from "../src/lib/sonbal";
import { loadKisYear } from "../src/lib/sources/kis";
import { loadDatagokrIndexYear } from "../src/lib/sources/datagokrIndex";
import { rescale } from "../src/lib/krx";
import { findSymbol } from "../src/lib/symbols";

const ok = (data: unknown): Envelope => ({ ok: true, data });

test("kis: asks 40 days per call (with 120 KIS returns only the oldest 40 of them)", async () => {
  const counts = new Set<string>();
  await loadKisYear({ product: "GXM", exchange: "EUREX", months: "Z" }, 2026, async (_n, a: any) => {
    counts.add(a.params.QRY_CNT);
    return ok({ output1: { index_key: "" }, output2: [] });
  }, new Date("2026-12-20T00:00:00Z"));
  assert.deepEqual([...counts], ["40"]);
});

test("datagokr index through Sonbal: daily OHLC of KOSPI 200, oldest first", async () => {
  const asked: any[] = [];
  const bars = await loadDatagokrIndexYear({ index: "코스피 200" }, 2026, async (n, a) => {
    asked.push([n, a]);
    return ok(JSON.parse(readFileSync("tests/fixtures/datagokr-index-ks200.json", "utf8")));
  }, { useDirect: false });
  assert.equal(asked[0][0], "datagokr_index_price");
  assert.equal(asked[0][1].index, "코스피 200");
  assert.deepEqual(bars.map((b) => [b.date, b.open, b.close]), [["2026-12-16", 744.82, 771.85], ["2026-12-17", 798.01, 790.84]]);
});

test("cache key changes with the source definition and the loader version", async () => {
  const { cacheKey } = await import("../src/lib/krx");
  const a = cacheKey({ id: "GXM", label: "x", group: "해외 선물", source: "kis", product: "GXM", exchange: "EUREX", months: "HMUZ" });
  const b = cacheKey({ id: "GXM", label: "x", group: "해외 선물", source: "kis", product: "GXM", exchange: "EUREX", months: "HM" });
  assert.notEqual(a, b);
  assert.match(a, /^GXM\|v\d+\|/);
});

test("silver from KIS comes in thousandths and is shown in dollars", () => {
  const bar = { date: "2026-12-21", open: 42700, high: 42800, low: 41900, close: 42285 };
  assert.equal(rescale(findSymbol("SIL")!, [bar])[0].close, 42.285);
  assert.equal(rescale(findSymbol("GXM")!, [bar])[0].close, 42285);
});
