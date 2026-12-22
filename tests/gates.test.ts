import { test } from "node:test";
import assert from "node:assert/strict";
import { gates } from "../src/lib/gates";

test("only swing equity futures clear all three gates", () => {
  const g = gates();
  assert.deepEqual(g.filter((x) => x.pass.every(Boolean)).map((x) => `${x.kind} ${x.scope}`), ["스윙 주가지수"]);
  for (const x of g) assert.equal(x.pass.every(Boolean), !!x.rc?.helps, x.scope);
  for (const s of ["에너지", "농산", "통화", "금리"]) assert.deepEqual(g.find((x) => x.scope === s)!.pass, [false, null, null], s);
});
