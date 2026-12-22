import { test } from "node:test";
import assert from "node:assert/strict";
import { SonbalError } from "../src/lib/sonbal";
import { activeMonth, loadYahooMonths } from "../src/lib/sources/yahoo";
import { loadRange } from "../src/lib/yearCache";
import { joinAfter } from "../src/lib/krx";
import { findSymbol, sourceLabel } from "../src/lib/symbols";

const at = (d: string) => Date.parse(`${d}T05:00:00Z`) / 1000; // 뉴욕 0시
const reply = (days: [string, number][]) => ({
  ok: true as const,
  data: { chart: { result: [{ timestamp: days.map(([d]) => at(d)), meta: { exchangeTimezoneName: "America/New_York" },
    indicators: { quote: [{ open: days.map((x) => x[1]), high: days.map((x) => x[1] + 1), low: days.map((x) => x[1] - 1), close: days.map((x) => x[1]) }] } }] } },
});

test("the active month moves on about a week before the delivery month starts", () => {
  const si = (d: string, k = 0) => activeMonth("SI", "HKNUZ", d, k);
  assert.equal(si("2026-11-24"), "SIZ26");
  assert.equal(si("2026-11-25"), "SIH27");
  assert.equal(si("2026-12-22", 1), "SIK27");
  assert.equal(si("2027-02-22"), "SIH27");
  assert.equal(si("2027-02-23"), "SIK27");
});

test("each day comes from that day's active month; an expired month is skipped", async () => {
  const bars = await loadYahooMonths({ root: "SI", suffix: "CMX", months: "HKNUZ" }, 2026, new Date("2026-12-22T20:00:00Z"), "", (async (_n: string, a: any) => {
    if (a.symbol === "SIZ26.CMX") return reply([["2026-11-24", 40], ["2026-12-21", 10]]);
    if (a.symbol === "SIH27.CMX") return reply([["2026-11-24", 41], ["2026-12-21", 42]]);
    if (a.symbol === "SIK27.CMX") return reply([["2026-12-21", 43]]);
    throw new SonbalError("upstream_error", "HTTP 404 from yahoo: Yahoo Not Found");
  }) as any);
  assert.deepEqual(bars.map((b) => [b.date, b.close]), [["2026-11-24", 40], ["2026-12-21", 42]]);
});

test("an error on a month that trades now is a failure, not missing data", async () => {
  const run = (msg: string) => loadYahooMonths({ root: "SI", suffix: "CMX", months: "HKNUZ" }, 2026, new Date("2026-12-22T20:00:00Z"), "", (async (_n: string, a: any) => {
    if (a.symbol === "SIH27.CMX" || msg.includes("500")) throw new SonbalError("upstream_error", msg);
    return reply([["2026-12-21", 43]]);
  }) as any);
  await assert.rejects(run("HTTP 404 from yahoo"));
  await assert.rejects(run("HTTP 500 from yahoo"));
});

test("with stored days only the months since then are asked for", async () => {
  const asked: string[] = [];
  await loadYahooMonths({ root: "SI", suffix: "CMX", months: "HKNUZ" }, 2026, new Date("2026-12-22T20:00:00Z"), "2026-12-18", (async (_n: string, a: any) => { asked.push(a.symbol); return reply([["2026-12-21", 1]]); }) as any);
  assert.deepEqual(asked, ["SIH27.CMX", "SIK27.CMX"]);
});

test("when the live source is down, stored days are still used; a long gap is reported", async () => {
  const b = (date: string) => ({ date, open: 1, high: 1, low: 1, close: 1 });
  const run = (now: string) => loadRange("k", new Date(2026, 0, 1), new Date(2026, 11, 31), async () => { throw new Error("down"); },
    { now: new Date(now), cache: (fn) => fn, stored: () => [b("2026-12-17"), b("2026-12-18")] });
  const soon = await run("2026-12-22T14:00:00Z"), later = await run("2027-01-05T14:00:00Z");
  assert.deepEqual([soon.bars.length, soon.failedYears], [2, []]);
  assert.deepEqual([later.bars.length, later.failedYears], [2, [2026]]);
});

test("stored bars win; only later days come from the live source", () => {
  const b = (date: string, close: number) => ({ date, open: close, high: close, low: close, close });
  assert.deepEqual(joinAfter([b("2026-12-17", 1), b("2026-12-18", 2)], [b("2026-12-18", 9), b("2026-12-21", 3)]).map((x) => x.close), [1, 2, 3]);
});

test("micros we trade are priced and named as the full-size future", () => {
  for (const [id, code] of [["MCL", "CL"], ["MGC", "GC"], ["MHG", "HG"], ["SIL", "SI"]]) {
    const s = findSymbol(id)!;
    assert.ok(s.label.startsWith(`${code} `), id);
    assert.equal(s.trade, id);
    assert.ok(!s.label.includes("마이크로"));
  }
  assert.match(sourceLabel(findSymbol("SIL")!), /^예스트레이더 연결선물, 최근은 Yahoo/);
  assert.equal(findSymbol("NG")!.trade, undefined);
});
