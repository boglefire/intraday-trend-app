import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadVndirectYear } from "../src/lib/sources/vndirect";

test("vndirect: VN30 index bars for the year, asked by date range", async () => {
  const urls: string[] = [];
  const body = readFileSync("tests/fixtures/vndirect-VN30.json", "utf8");
  const bars = await loadVndirectYear({ code: "VN30" }, 2026, async (u) => {
    urls.push(u);
    return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
  });
  assert.deepEqual(bars.map((b) => b.date), ["2026-12-17", "2026-12-18"]);
  assert.equal(bars[1].close, 1735.84);
  assert.match(decodeURIComponent(urls[0]), /code:VN30~date:gte:2026-01-01~date:lte:2026-12-31/);
});

test("vndirect: an HTTP error fails the year", async () => {
  await assert.rejects(loadVndirectYear({ code: "VN30" }, 2026, async () => new Response("no", { status: 503 })));
});
