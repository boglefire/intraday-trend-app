// Final review fixes: each test reproduces one finding.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Envelope } from "../src/lib/sonbal";
import { SonbalError, callTool, resetSonbalSession } from "../src/lib/sonbal";
import { loadYahooYear } from "../src/lib/sources/yahoo";
import { loadKisYear } from "../src/lib/sources/kis";
import { loadRange } from "../src/lib/yearCache";
import { getSeries, SeriesError } from "../src/lib/krx";
import type { Bar } from "../src/lib/bars";

const ok = (data: unknown): Envelope => ({ ok: true, data });
const fx = (n: string) => JSON.parse(readFileSync(`tests/fixtures/${n}`, "utf8"));

beforeEach(() => {
  delete process.env.SONBAL_URL;
  delete process.env.SONBAL_TOKEN;
  delete process.env.DATA_GO_KR_SERVICE_KEY;
  resetSonbalSession();
});

test("yahoo: summer bars keep their New York date (no Sundays, 2025-07-01 present)", async () => {
  const bars = await loadYahooYear({ ticker: "CL=F" }, 2025, async () => ok(fx("yahoo-CL-2025.json")));
  const sundays = bars.filter((b) => new Date(`${b.date}T12:00:00Z`).getUTCDay() === 0);
  assert.deepEqual(sundays.map((b) => b.date), []);
  assert.ok(bars.some((b) => b.date === "2025-07-01"));
  assert.ok(bars.some((b) => b.date === "2025-03-31"));
});

test("kis: an error on a contract that has already expired fails the year", async () => {
  await assert.rejects(
    loadKisYear({ product: "GXM", exchange: "EUREX", months: "HMUZ" }, 2025, async () => {
      throw new SonbalError("upstream_error", "HTTP 500 from kis: EGW00123");
    }, new Date("2026-12-20T00:00:00Z"))
  );
});

test("kis: a padded data_date does not stop paging early", async () => {
  const page = (dates: string[], key: string) => ({
    output1: { index_key: key },
    output2: dates.map((d) => ({ data_date: ` ${d}`, open_price: "1", high_price: "2", low_price: "1", last_price: "2" })),
  });
  const seen: string[] = [];
  await loadKisYear({ product: "VN", exchange: "HNX", months: "F" }, 2026, async (_n, a: any) => {
    seen.push(`${a.params.SRS_CD}:${a.params.QRY_TP}`);
    if (a.params.SRS_CD !== "VNF26") return ok(page([], ""));
    return ok(a.params.QRY_TP === "Q" ? page(["20260120", "20260115"], "20260115") : page(["20260105"], ""));
  }, new Date("2026-01-25T00:00:00Z"));
  assert.ok(seen.includes("VNF26:P"), seen.join(","));
});

test("getSeries: no token but one year still loads -> 200 with the failed year", async () => {
  const bars: Bar[] = [];
  for (let i = 0; i < 120; i++) {
    const d = new Date(Date.UTC(2026, 0, 1) + i * 86400_000).toISOString().slice(0, 10);
    bars.push({ date: d, open: 100, high: 103, low: 97, close: i % 2 ? 99 : 102 });
  }
  const r = await getSeries("BTCUSDT", "2026-03-01", "2026-03-31", 20, {
    cache: (fn) => fn,
    loadYear: async (_s, y) => {
      if (y === 2025) throw new SonbalError("not_configured", "SONBAL_URL or SONBAL_TOKEN is not set");
      return bars; // stands for a year already in the cache
    },
  });
  assert.deepEqual(r.failedYears, [2025]);
  assert.ok(r.points.length > 0);
});

test("getSeries: every year failing without a token still names the token", async () => {
  await assert.rejects(
    getSeries("BTCUSDT", "2026-03-01", "2026-03-31", 20, {
      cache: (fn) => fn,
      loadYear: async () => { throw new SonbalError("not_configured", "SONBAL_URL or SONBAL_TOKEN is not set"); },
    }),
    (e: unknown) => e instanceof SeriesError && e.status === 503 && /SONBAL_TOKEN/.test(e.message)
  );
});

test("loadRange: a year still loading at the deadline is reported, not waited for", async () => {
  const t0 = Date.now();
  const r = await loadRange("x", new Date(2025, 0, 1), new Date(2026, 5, 1), (y) =>
    y === 2025 ? new Promise<Bar[]>(() => {}) : Promise.resolve([{ date: "2026-02-02", open: 1, high: 2, low: 1, close: 2 }]),
    { cache: (fn) => fn, deadlineMs: 50 }
  );
  assert.ok(Date.now() - t0 < 1000);
  assert.deepEqual(r.failedYears, [2025]);
  assert.equal(r.bars.length, 1);
});

test("sonbal: calls made at the same time share one session", async () => {
  process.env.SONBAL_URL = "https://hub.example/mcp";
  process.env.SONBAL_TOKEN = "t";
  let inits = 0;
  globalThis.fetch = (async (_u: string, init: any) => {
    const m = JSON.parse(init.body);
    const h = (o: Record<string, string>) => new Headers({ "content-type": "application/json", ...o });
    if (m.method === "initialize") {
      inits++;
      await new Promise((r) => setTimeout(r, 20));
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: {} }), { headers: h({ "mcp-session-id": `s${inits}` }) });
    }
    if (m.method === "notifications/initialized") return new Response("", { status: 202 });
    const text = JSON.stringify({ ok: true, data: 1 });
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text }] } }), { headers: h({}) });
  }) as typeof fetch;
  await Promise.all([callTool("a", {}), callTool("b", {}), callTool("c", {})]);
  assert.equal(inits, 1);
});

test("sonbal: a hub that never answers times out as a SonbalError", async () => {
  process.env.SONBAL_URL = "https://hub.example/mcp";
  process.env.SONBAL_TOKEN = "t";
  process.env.SONBAL_TIMEOUT_MS = "50";
  globalThis.fetch = ((_u: string, init: any) =>
    new Promise((_res, rej) => init.signal?.addEventListener("abort", () => rej(init.signal.reason)))) as typeof fetch;
  try {
    await assert.rejects(callTool("a", {}), (e: unknown) => e instanceof SonbalError && e.cause === "timeout");
  } finally {
    delete process.env.SONBAL_TIMEOUT_MS;
  }
});
