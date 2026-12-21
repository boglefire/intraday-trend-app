import { test } from "node:test";
import assert from "node:assert/strict";
import { backtestStartYear, BACKTEST_FIRST_YEAR } from "../src/lib/krx";
import { findSymbol } from "../src/lib/symbols";

test("backtest: data before 2001 is left out", () => {
  assert.equal(BACKTEST_FIRST_YEAR, 2001);
  assert.equal(backtestStartYear(findSymbol("코스피200")!), 2001); // 자료는 1998년부터
  assert.equal(backtestStartYear(findSymbol("IDX-KS200")!), 2001); // 자료는 1997년부터
  assert.equal(backtestStartYear(findSymbol("미국달러")!), 2001); // 자료는 1999년부터
  assert.equal(backtestStartYear(findSymbol("미니코스피200")!), 2015); // 늦게 시작하는 종목은 그대로
});
