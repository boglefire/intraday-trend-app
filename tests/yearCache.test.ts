import { test } from "node:test";
import assert from "node:assert/strict";
import { loadRange, revalidateFor } from "../src/lib/yearCache";
import type { Bar } from "../src/lib/bars";

const bar = (date: string): Bar => ({ date, open: 1, high: 2, low: 0.5, close: 1.5 });
const noCache = <T>(fn: () => Promise<T>) => fn; // 시험에서는 캐시 없이 바로 부름

test("splits the range into years and trims days outside it", async () => {
  const asked: number[] = [];
  const r = await loadRange(
    "k",
    new Date("2025-12-01T00:00:00"),
    new Date("2026-02-01T00:00:00"),
    async (y) => {
      asked.push(y);
      return [bar(`${y}-01-15`), bar(`${y}-12-15`)];
    },
    { cache: noCache }
  );
  assert.deepEqual(asked, [2025, 2026]);
  assert.deepEqual(r.bars.map((b) => b.date), ["2025-12-15", "2026-01-15"]);
  assert.deepEqual(r.failedYears, []);
});

test("a failed year does not block the others", async () => {
  const r = await loadRange(
    "k",
    new Date("2025-06-01T00:00:00"),
    new Date("2026-06-01T00:00:00"),
    async (y) => {
      if (y === 2025) throw new Error("down");
      return [bar("2026-03-02")];
    },
    { cache: noCache }
  );
  assert.deepEqual(r.failedYears, [2025]);
  assert.deepEqual(r.bars.map((b) => b.date), ["2026-03-02"]);
});

test("past years are kept for good only once the next year is 10 days old", () => {
  assert.equal(revalidateFor(2025, new Date("2026-12-20T00:00:00")), false);
  assert.equal(revalidateFor(2025, new Date("2026-01-05T00:00:00")), 3600);
  assert.equal(revalidateFor(2026, new Date("2026-12-20T00:00:00")), 3600);
});

test("bars come back in date order, one per day, whatever order the source used", async () => {
  const { loadRange } = await import("../src/lib/yearCache");
  const bar = (date: string, close = 1) => ({ date, open: 1, high: 1, low: 1, close });
  const r = await loadRange("order", new Date(2026, 0, 1), new Date(2026, 11, 31), async () => [bar("2026-03-03"), bar("2026-01-05"), bar("2026-02-02"), bar("2026-01-05", 2)], { cache: (fn) => fn });
  assert.deepEqual(r.bars.map((b) => b.date), ["2026-01-05", "2026-02-02", "2026-03-03"]);
});
