// 한국투자증권에서 받은 국내 지수 일봉(Sonbal kis_daily, domestic_index, adjusted=false)으로 data/backfill/kr-index.enc를 만듭니다.
// 입력 JSON: { "2001": { "YYYYMMDD": [시가, 고가, 저가, 종가] }, "2203": {...} }  (2001 코스피200, 2203 코스닥150)
// 실행: npx tsx scripts/kis_index_backfill_build.ts <입력 JSON> <키 파일(base64 32바이트)>
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sealBackfill, openBackfill, BACKFILL_LAST_YEAR, type Backfill } from "../src/lib/backfill";
import { SYMBOLS, firstYear } from "../src/lib/symbols";

const [input, keyFile] = process.argv.slice(2);
const key = Buffer.from(readFileSync(keyFile, "utf8").trim(), "base64");
if (key.length !== 32) throw new Error("key must be 32 bytes");
const raw: Record<string, Record<string, [number, number, number, number]>> = JSON.parse(readFileSync(input, "utf8"));
const CODES: Record<string, string> = { "IDX-KS200": "2001", "IDX-KQ150": "2203" };
const out: Backfill = {};
for (const [id, code] of Object.entries(CODES)) {
  const spec = SYMBOLS.find((s) => s.id === id);
  if (!spec) throw new Error(`no symbol ${id}`);
  for (const d of Object.keys(raw[code]).sort()) {
    const y = Number(d.slice(0, 4));
    if (y < firstYear(spec) || y > BACKFILL_LAST_YEAR) continue; // 품질 검사로 정한 시작 해 전은 넣지 않습니다
    const [open, high, low, close] = raw[code][d];
    ((out[id] ??= {})[String(y)] ??= []).push({ date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, open, high, low, close });
  }
}
const buf = sealBackfill(out, key);
openBackfill(buf, key); // 다시 열리는지 확인
writeFileSync(path.join("data", "backfill", "kr-index.enc"), buf);
for (const [id, ys] of Object.entries(out)) console.log(id, Object.entries(ys).map(([y, b]) => `${y}:${b.length}`).join(" "));
