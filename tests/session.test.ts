import { test } from "node:test";
import assert from "node:assert/strict";
import { onlyFinished } from "../src/lib/session";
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
