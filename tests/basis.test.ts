import { test } from "node:test";
import assert from "node:assert/strict";
import type { Bar } from "../src/lib/bars";
import type { Envelope } from "../src/lib/sonbal";
import { computeNiti } from "../src/lib/niti";
import { loadKisYear } from "../src/lib/sources/kis";

function bars(n: number, f: (i: number) => { o: number; c: number; h: number; l: number }): Bar[] {
  return Array.from({ length: n }, (_, i) => {
    const { o, c, h, l } = f(i);
    return { date: new Date(Date.UTC(2020, 0, 1) + i * 86400_000).toISOString().slice(0, 10), open: o, close: c, high: h, low: l };
  });
}

test("intraday basis: body over average high-low, gaps left out of both", () => {
  // every day gaps up 10 from yesterday's close, then trades 2 wide and closes 1 above the open
  const b = bars(60, (i) => {
    const o = 100 + 11 * i + 10;
    return { o, c: o + 1, h: o + 2, l: o };
  });
  const intraday = computeNiti(b, 20, 5, { basis: "intraday" });
  const original = computeNiti(b, 20, 5, { basis: "original" });
  const t = 40;
  // 1 / 2; the first average divides 19 ranges by 20 (an old quirk kept on purpose), which fades slowly
  assert.ok(Math.abs(intraday[t].value! - 0.5) < 0.02, String(intraday[t].value));
  assert.ok(original[t].value! < 0.2, String(original[t].value)); // the gap inflates ATR
  assert.equal(computeNiti(b, 20, 5, { gap: true })[t].value, computeNiti(b, 20, 5, { basis: "gap" })[t].value);
});

test("kis: a contract used by two years is fetched once per request", async () => {
  const firstPages = new Map<string, number>();
  const call = async (_n: string, a: any): Promise<Envelope> => {
    if (a.params.QRY_TP === "Q") firstPages.set(a.params.SRS_CD, (firstPages.get(a.params.SRS_CD) ?? 0) + 1);
    return { ok: true, data: { output1: { index_key: "" }, output2: [] } };
  };
  const spec = { product: "GXM", exchange: "EUREX", months: "HMUZ" };
  const now = new Date("2026-12-20T00:00:00Z");
  await Promise.all([loadKisYear(spec, 2025, call, now), loadKisYear(spec, 2026, call, now)]);
  assert.equal(firstPages.get("GXMH26"), 1); // listed in both years' contract lists
  assert.ok([...firstPages.values()].every((n) => n === 1));
});
