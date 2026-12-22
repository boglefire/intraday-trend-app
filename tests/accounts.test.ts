import { test } from "node:test";
import assert from "node:assert/strict";
import { readAccount } from "../src/lib/accounts";

const bal = (score: number, usable = true) => ({ score, usable, lines: [{ label: "x", ter: 2 as const, dir: score }] });
const items = [
  { id: "A", group: "해외 선물", bal: bal(2) },
  { id: "B", group: "해외 선물", bal: bal(-1) },
  { id: "C", group: "해외 선물", bal: bal(1, false) },
  { id: "D", group: "코인", bal: bal(1) },
];
test("weights average the per-symbol verdicts; symbols without a usable rule only lower the cover", () => {
  const r = readAccount("해외 선물", items, { A: 3, B: 1, C: 4, D: 9 });
  assert.equal(r.weight, 8);
  assert.equal(r.cover, 0.5);
  assert.equal(r.score, 0.5);
  assert.equal(r.verdict, "good");
});
test("no weights, or only symbols without rules", () => {
  assert.equal(readAccount("해외 선물", items, {}).verdict, "none");
  assert.equal(readAccount("해외 선물", items, { C: 1 }).verdict, "norule");
  assert.equal(readAccount("해외 선물", items, { A: 1, B: 1 }).verdict, "mixed");
});
