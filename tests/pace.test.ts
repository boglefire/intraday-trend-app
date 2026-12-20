import { test } from "node:test";
import assert from "node:assert/strict";
import { pacer } from "../src/lib/sources/common";

test("pacer: calls start at least the given gap apart, even when made together", async () => {
  const go = pacer(30);
  const starts: number[] = [];
  await Promise.all(Array.from({ length: 5 }, () => go(async () => void starts.push(Date.now()))));
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 25, `${starts[i] - starts[i - 1]} ms`);
});
