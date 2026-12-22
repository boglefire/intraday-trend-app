import { test } from "node:test";
import assert from "node:assert/strict";
import { placeLanes } from "../src/app/components/RegimeMap";

test("labels stay in their own third and never overlap", () => {
  const items = [0.15, 0.15, 0.16, 0.32, 0.45, 0.45, 0.65, 0.68, 0.99].map((x) => ({ x, w: 90 }));
  const W = 600, s = placeLanes(items, W);
  s.forEach((p, i) => {
    const z = Math.floor(items[i].x * 3);
    assert.ok(p.left >= (z * W) / 3 && p.left + 90 <= ((z + 1) * W) / 3, `${items[i].x} → ${p.left}`);
    s.forEach((q, j) => { if (i < j && p.lane === q.lane) assert.ok(p.left + 90 <= q.left || q.left + 90 <= p.left); });
  });
});
test("a verdict given for the zone wins over the ADX position", () => {
  const [p] = placeLanes([{ x: 0.5, w: 90, zone: 2 }], 600);
  assert.ok(p.left >= 400);
});
test("a label wider than its third still stays on the screen", () => {
  const [p] = placeLanes([{ x: 0.99, w: 150 }], 330);
  assert.ok(p.left >= 0 && p.left + 150 <= 330);
});
