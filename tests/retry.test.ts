import { test } from "node:test";
import assert from "node:assert/strict";
import { callTool, resetSonbalSession } from "../src/lib/sonbal";
import { fetchRetry } from "../src/lib/sources/common";

test("sonbal: a rate_limited answer is retried after retry_in_s", async () => {
  process.env.SONBAL_URL = "https://hub.example/mcp";
  process.env.SONBAL_TOKEN = "t";
  resetSonbalSession();
  let calls = 0;
  globalThis.fetch = (async (_u: string, init: any) => {
    const m = JSON.parse(init.body);
    const h = new Headers({ "content-type": "application/json", "mcp-session-id": "s1" });
    if (m.method === "initialize") return new Response(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: {} }), { headers: h });
    if (m.method === "notifications/initialized") return new Response("", { status: 202 });
    calls++;
    const env = calls === 1 ? { ok: false, cause: "rate_limited", retry_in_s: 0.01, error: "600 a minute" } : { ok: true, data: 5 };
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify(env) }] } }), { headers: h });
  }) as typeof fetch;
  assert.equal(await callTool("x", {}), 5);
  assert.equal(calls, 2);
});

test("fetchRetry: a 429 'too many per second' answer is retried", async () => {
  let n = 0;
  const res = await fetchRetry("https://apis.example/x", {}, {
    baseMs: 1,
    fetcher: async () => (++n === 1 ? new Response("LIMITED_NUMBER_OF_SERVICE_REQUESTS_PER_SECOND_EXCEEDS_ERROR", { status: 429 }) : new Response("{}", { status: 200 })),
  });
  assert.equal(res.status, 200);
  assert.equal(n, 2);
});
