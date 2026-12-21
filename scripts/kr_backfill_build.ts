// 국내 선물·지수의 2020년 전 일봉으로 data/backfill/kr.enc를 만듭니다.
// - 지수: 한국투자증권 일봉(Sonbal kis_daily, domestic_index, adjusted=false)을 모은 JSON
//   { "2001": { "YYYYMMDD": [시가, 고가, 저가, 종가] }, "2203": {...} }  (2001 코스피200, 2203 코스닥150)
// - 선물: 예스트레이더 연결선물 일봉 .scd를 YesWorkbench로 바꾼 CSV 폴더
//   (yesworkbench-cli export-chart <.scd> <이름.csv> --invalid-rows separate; 이름은 아래 FUT의 값)
// - KRX 채움: 예스트레이더 파일이 빈 구간을 KRX fut_bydd_trd 근월물(만기가 가장 가까운, 거래 있는 주간 월물)로 채운 JSON
//   {종목 id: {YYYY-MM-DD: [시, 고, 저, 종]}}. 예스 파일에 이미 있는 날은 덮어쓰지 않습니다.
// 실행: npx tsx scripts/kr_backfill_build.ts <지수 JSON> <선물 CSV 폴더> <키 파일(base64 32바이트)> [KRX 채움 JSON]
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sealBackfill, openBackfill, BACKFILL_LAST_YEAR, type Backfill } from "../src/lib/backfill";
import { SYMBOLS, firstYear } from "../src/lib/symbols";
import type { Bar } from "../src/lib/bars";

const [indexJson, futDir, keyFile, krxFillJson] = process.argv.slice(2);
const key = Buffer.from(readFileSync(keyFile, "utf8").trim(), "base64");
if (key.length !== 32) throw new Error("key must be 32 bytes");
const out: Backfill = {};
const put = (id: string, bars: Bar[]) => {
  const spec = SYMBOLS.find((s) => s.id === id);
  if (!spec) throw new Error(`no symbol ${id}`);
  for (const b of bars.sort((a, c) => a.date.localeCompare(c.date))) {
    const y = Number(b.date.slice(0, 4));
    if (y < firstYear(spec) || y > BACKFILL_LAST_YEAR) continue; // 품질 검사로 정한 시작 해 전은 넣지 않습니다
    ((out[id] ??= {})[String(y)] ??= []).push(b);
  }
};

const raw: Record<string, Record<string, [number, number, number, number]>> = JSON.parse(readFileSync(indexJson, "utf8"));
for (const [id, code] of Object.entries({ "IDX-KS200": "2001", "IDX-KQ150": "2203" })) {
  put(id, Object.entries(raw[code]).map(([d, [open, high, low, close]]) => ({ date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, open, high, low, close })));
}

// 예스트레이더 CSV 이름 → 종목 id, 가격 단위(저장 소수 오차를 이 단위로 맞춤; 없으면 그대로)
const FUT: Record<string, { file: string; step?: number }> = {
  "코스피200": { file: "KP200" }, "미니코스피200": { file: "미니KP200" }, "코스닥150": { file: "KQ150" },
  "미국달러": { file: "원달러", step: 0.1 }, "10년국채": { file: "10년국채" },
};
const parseCsv = (line: string): string[] => {
  const cells: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { cells.push(cur); cur = ""; } else cur += ch;
  }
  cells.push(cur);
  return cells;
};
// 예스트레이더 원본이 깨져 YesWorkbench가 거부한 날(.rejected.csv)을 KRX 일별 시세 원본으로 채움.
// 10년국채 2012-06-22: 원본 종가가 전날 값(111.25)이라 저가 111.37보다 낮아 거부됨.
//   KRX fut_bydd_trd(basDd=20120622) 201209월물: 시 111.41 고 111.54 저 111.37 종 111.41, 거래량 74,105(예스와 같음).
const PATCH: { id: string; bar: Bar }[] = [
  { id: "10년국채", bar: { date: "2012-06-22", open: 111.41, high: 111.54, low: 111.37, close: 111.41 } },
];
for (const [id, { file, step }] of Object.entries(FUT)) {
  const lines = readFileSync(path.join(futDir, `${file}.csv`), "utf8").split(/\r?\n/).filter(Boolean);
  const head = parseCsv(lines[0]);
  const col = (n: string) => { const i = head.indexOf(n); if (i < 0) throw new Error(`${file}: no ${n}`); return i; };
  const [t, o, h, l, c] = ["Time", "Open", "High", "Low", "Close"].map(col);
  const fix = (v: string) => (step ? Math.round(Number(v) / step) * step : Number(v));
  const bars = lines.slice(1).map(parseCsv).map((r) => ({ date: r[t].slice(0, 10), open: fix(r[o]), high: fix(r[h]), low: fix(r[l]), close: fix(r[c]) }));
  // 미국달러: 예스 파일이 2011-07-15~2013-10-24에 비어 있어 KRX 근월물로 채움(앞뒤 겹치는 59일 4가지 가격 모두 같음).
  const fill: Record<string, [number, number, number, number]> = krxFillJson ? (JSON.parse(readFileSync(krxFillJson, "utf8"))[id] ?? {}) : {};
  const have = new Set(bars.map((x) => x.date));
  for (const [date, [fo, fh, fl, fc]] of Object.entries(fill)) {
    if (!have.has(date)) bars.push({ date, open: fo, high: fh, low: fl, close: fc });
  }
  for (const p of PATCH.filter((x) => x.id === id)) {
    if (bars.some((x) => x.date === p.bar.date)) throw new Error(`${id} ${p.bar.date}: 보정할 날이 이미 있음`);
    bars.push(p.bar);
  }
  put(id, bars);
}

const buf = sealBackfill(out, key);
openBackfill(buf, key); // 다시 열리는지 확인
writeFileSync(path.join("data", "backfill", "kr.enc"), buf);
for (const [id, ys] of Object.entries(out)) console.log(id, Object.entries(ys).map(([y, b]) => `${y}:${b.length}`).join(" "));
