import { test } from "node:test";
import assert from "node:assert/strict";
import { earlierStamps, onlyFinished, sessionStamp } from "../src/lib/session";
import { loadRange } from "../src/lib/yearCache";
import { isSettled } from "../src/lib/sources/kis";
import { findSymbol } from "../src/lib/symbols";

const bars = [{ date: "2026-12-21" }, { date: "2026-12-22" }];
const last = (id: string, now: string) => onlyFinished(findSymbol(id)!, bars, new Date(now)).at(-1)?.date;

test("a day still trading is not used (12:51 KST on 2026-12-22)", () => {
  const now = "2026-12-22T03:51:00Z";
  for (const id of ["IDX-N225", "IDX-HSI", "IDX-TWII", "IDX-VN30", "GXM", "OMK", "VN", "SIL"]) assert.equal(last(id, now), "2026-12-21", id);
});

test("the day counts once that market has closed", () => {
  assert.equal(last("IDX-N225", "2026-12-22T06:49:00Z"), "2026-12-21");
  assert.equal(last("IDX-N225", "2026-12-22T06:50:00Z"), "2026-12-22");
  assert.equal(last("MES", "2026-12-22T22:19:00Z"), "2026-12-21"); // 17:19 뉴욕
  assert.equal(last("MES", "2026-12-22T22:20:00Z"), "2026-12-22");
  assert.equal(last("IDX-SPX", "2026-12-22T21:20:00Z"), "2026-12-22");
  assert.equal(last("GXM", "2026-12-22T21:20:00Z"), "2026-12-22"); // 22:20 베를린
});

test("summer time moves the UTC close by an hour", () => {
  const july = [{ date: "2026-07-01" }];
  assert.equal(onlyFinished(findSymbol("MES")!, july, new Date("2026-07-01T21:20:00Z")).length, 1);
  assert.equal(onlyFinished(findSymbol("MES")!, july, new Date("2026-07-01T21:19:00Z")).length, 0);
});

test("coins are filtered by their own loaders", () => {
  assert.equal(last("KRW-BTC", "2026-12-22T00:10:00Z"), "2026-12-22");
});

test("the stamp changes once when a new session has finished", () => {
  const mes = findSymbol("MES")!;
  assert.equal(sessionStamp(mes, new Date("2026-12-22T22:19:00Z")), "2026-12-21");
  assert.equal(sessionStamp(mes, new Date("2026-12-22T22:20:00Z")), "2026-12-22");
  assert.equal(sessionStamp(mes, new Date("2026-12-27T12:00:00Z")), "2026-12-25"); // 일요일 → 금요일
  assert.equal(earlierStamps(mes, new Date("2026-12-22T22:20:00Z"))[0], "2026-12-21");
  const k = findSymbol("코스피200")!;
  assert.notEqual(sessionStamp(k, new Date("2026-12-22T04:10:00Z")), sessionStamp(k, new Date("2026-12-22T04:20:00Z"))); // 13:10 / 13:20
});

test("a new session that cannot be loaded falls back to the last stored bars", async () => {
  const store = new Map<string, unknown>();
  const cache = <T,>(fn: () => Promise<T>, parts: string[]) => async () => {
    const k = parts.join("|");
    if (!store.has(k)) store.set(k, await fn());
    return store.get(k) as T;
  };
  const bar = (date: string) => ({ date, open: 1, high: 1, low: 1, close: 1 });
  const now = new Date("2026-12-22T23:00:00Z"), from = new Date(2026, 11, 1), to = new Date(2026, 11, 31);
  await loadRange("x", from, to, async () => [bar("2026-12-21")], { now, cache, stamp: "a" });
  const down = await loadRange("x", from, to, async () => { throw new Error("down"); }, { now, cache, stamp: "b", earlier: ["a"] });
  assert.deepEqual([down.bars.at(-1)?.date, down.failedYears], ["2026-12-21", []]);
  const slow = await loadRange("x", from, to, () => new Promise(() => {}), { now, cache, stamp: "c", earlier: ["b", "a"], freshMs: 20 });
  assert.equal(slow.bars.at(-1)?.date, "2026-12-21");
  const none = await loadRange("y", from, to, async () => { throw new Error("down"); }, { now, cache, stamp: "b", earlier: ["a"] });
  assert.deepEqual(none.failedYears, [2026]);
});

test("only contracts two months past expiry are kept for good", () => {
  const now = new Date("2026-12-22T00:00:00Z");
  assert.deepEqual(["GXMU26", "GXMV26", "GXMX26", "GXMZ26", "GXMH27"].map((c) => isSettled(c, now)), [true, true, false, false, false]);
});
