import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { sealBackfill, openBackfill, loadBackfillYear, resetBackfill, backfillVersion } from "../src/lib/backfill";

test("backfill: sealed data opens only with the same key", () => {
  const key = randomBytes(32);
  const data = { 코스피200: { "2012": [{ date: "2012-01-02", open: 1, high: 2, low: 0.5, close: 1.5 }] } };
  const buf = sealBackfill(data, key);
  assert.ok(!buf.toString("utf8").includes("2012-01-02")); // not readable as is
  assert.deepEqual(openBackfill(buf, key), data);
  assert.throws(() => openBackfill(buf, randomBytes(32)));
});

test("backfill: loadBackfillYear reads the key from BACKFILL_KEY", () => {
  const key = randomBytes(32);
  const buf = sealBackfill({ "IDX-KS200": { "2015": [{ date: "2015-03-02", open: 1, high: 2, low: 1, close: 2 }] } }, key);
  process.env.BACKFILL_KEY = key.toString("base64");
  resetBackfill();
  assert.equal(loadBackfillYear("IDX-KS200", 2015, () => buf).length, 1);
  assert.deepEqual(loadBackfillYear("IDX-KS200", 2011, () => buf), []);
  resetBackfill();
  delete process.env.BACKFILL_KEY;
  assert.throws(() => loadBackfillYear("IDX-KS200", 2015, () => buf), /BACKFILL_KEY/);
  resetBackfill();
});

test("backfill: no file yet means no data, not a failure", () => {
  resetBackfill();
  delete process.env.BACKFILL_KEY;
  assert.deepEqual(loadBackfillYear("IDX-KS200", 2012, undefined, "no/such/kr-index.enc"), []);
});

test("backfill: a symbol or year the file does not hold gives no data", () => {
  resetBackfill();
  const key = randomBytes(32);
  process.env.BACKFILL_KEY = key.toString("base64");
  const buf = sealBackfill({ "IDX-KS200": { "1997": [{ date: "1997-01-03", open: 1, high: 2, low: 0.5, close: 1.5 }] } }, key);
  assert.equal(loadBackfillYear("IDX-KS200", 1997, () => buf).length, 1);
  assert.deepEqual(loadBackfillYear("IDX-KS200", 1996, () => buf), []);
  assert.deepEqual(loadBackfillYear("코스피200", 2012, () => buf), []);
  delete process.env.BACKFILL_KEY;
  resetBackfill();
});

test("backfill: cache key changes when the encrypted file changes", () => {
  const a = backfillVersion(() => Buffer.from("one"));
  const b = backfillVersion(() => Buffer.from("two"));
  assert.equal(a.length, 12);
  assert.notEqual(a, b);
  assert.equal(backfillVersion(() => { throw new Error("no file"); }), "none");
});
