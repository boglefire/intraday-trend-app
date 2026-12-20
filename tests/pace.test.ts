import { test } from "node:test";
import assert from "node:assert/strict";
import { pacer } from "../src/lib/sources/common";

test("pacer: calls start at least the given gap apart, even when made together", async () => {
  const go = pacer(30);
  const starts: number[] = [];
  await Promise.all(Array.from({ length: 5 }, () => go(async () => void starts.push(Date.now()))));
  // 호출 k는 첫 호출 뒤 k×30ms에 시작하도록 예약됩니다. Windows 타이머 오차(약 16ms)만큼 여유를 둡니다.
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[0] >= i * 30 - 16, `call ${i}: ${starts[i] - starts[0]} ms`);
});
