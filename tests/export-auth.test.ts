import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { exportAllowed } from "../src/lib/backfill";

test("export: only a caller that knows the backfill key may download raw bars", () => {
  const key = randomBytes(32);
  const proof = createHash("sha256").update(key).digest("hex");
  assert.equal(exportAllowed(proof, key), true);
  assert.equal(exportAllowed("00".repeat(32), key), false);
  assert.equal(exportAllowed(null, key), false);
  assert.equal(exportAllowed("short", key), false);
});
