import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { callTool, hasSonbal, SonbalError, resetSonbalSession } from "../src/lib/sonbal";

const TOKEN = "tok-secret-123";
type Reply = { status?: number; headers?: Record<string, string>; body?: string };
let log: { method: string; session?: string; auth?: string }[] = [];

function fake(handler: (msg: any, session?: string) => any) {
  globalThis.fetch = (async (_url: string, init: any) => {
    const msg = JSON.parse(init.body);
    const session = init.headers["Mcp-Session-Id"];
    log.push({ method: msg.method, session, auth: init.headers.Authorization });
    const r: Reply = handler(msg, session);
    const headers = new Headers(r.headers ?? {});
    return new Response(r.body ?? "", { status: r.status ?? 200, headers });
  }) as typeof fetch;
}
const json = (id: unknown, result: unknown): Reply => ({
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id, result }),
});
const envelope = (env: unknown) => ({ content: [{ type: "text", text: JSON.stringify(env) }] });

beforeEach(() => {
  process.env.SONBAL_URL = "https://hub.example/mcp";
  process.env.SONBAL_TOKEN = TOKEN;
  log = [];
  resetSonbalSession();
});

test("initializes, then calls the tool with the session id and returns data", async () => {
  fake((m) => {
    if (m.method === "initialize") return { ...json(m.id, { protocolVersion: "2025-06-18" }), headers: { "content-type": "application/json", "mcp-session-id": "s1" } };
    if (m.method === "notifications/initialized") return { status: 202 };
    return json(m.id, envelope({ ok: true, data: { rows: [1, 2] } }));
  });
  const data = await callTool("yahoo_chart", { symbol: "MCL=F" });
  assert.deepEqual(data, { rows: [1, 2] });
  assert.deepEqual(log.map((l) => l.method), ["initialize", "notifications/initialized", "tools/call"]);
  assert.equal(log[2].session, "s1");
  assert.equal(log[2].auth, `Bearer ${TOKEN}`);
});

test("reads an SSE answer", async () => {
  fake((m) => {
    if (m.method === "initialize") return { ...json(m.id, {}), headers: { "content-type": "application/json", "mcp-session-id": "s1" } };
    if (m.method === "notifications/initialized") return { status: 202 };
    const payload = JSON.stringify({ jsonrpc: "2.0", id: m.id, result: envelope({ ok: true, data: 7 }) });
    return { headers: { "content-type": "text/event-stream" }, body: `event: message\ndata: ${payload}\n\n` };
  });
  assert.equal(await callTool("x", {}), 7);
});

test("an ok:false envelope becomes a SonbalError with its cause", async () => {
  fake((m) => {
    if (m.method === "initialize") return { ...json(m.id, {}), headers: { "content-type": "application/json", "mcp-session-id": "s1" } };
    if (m.method === "notifications/initialized") return { status: 202 };
    return json(m.id, envelope({ ok: false, cause: "upstream_error", error: "HTTP 500 from kis" }));
  });
  await assert.rejects(callTool("get", {}), (e: unknown) => e instanceof SonbalError && e.cause === "upstream_error");
});

test("HTTP 401 says the token is the problem and never shows the token", async () => {
  fake(() => ({ status: 401, body: `{"error":"invalid_token"} ${TOKEN}` }));
  await assert.rejects(callTool("x", {}), (e: unknown) => {
    assert.ok(e instanceof SonbalError);
    assert.equal(e.cause, "unauthorized");
    assert.ok(!e.message.includes(TOKEN));
    return true;
  });
});

test("an expired session is opened again once", async () => {
  let inits = 0;
  fake((m, session) => {
    if (m.method === "initialize") { inits++; return { ...json(m.id, {}), headers: { "content-type": "application/json", "mcp-session-id": `s${inits}` } }; }
    if (m.method === "notifications/initialized") return { status: 202 };
    if (session === "s1" && inits === 1) return { status: 404, body: "Session not found" };
    return json(m.id, envelope({ ok: true, data: "fresh" }));
  });
  await callTool("x", {}).catch(() => undefined); // first call opens s1 → 404 → reopens s2
  assert.equal(inits, 2);
});

test("hasSonbal needs both settings", () => {
  assert.equal(hasSonbal(), true);
  delete process.env.SONBAL_TOKEN;
  assert.equal(hasSonbal(), false);
});
