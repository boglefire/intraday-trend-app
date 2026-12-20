import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Bar } from "./bars";

// 국내 지수의 2020년 전 일봉(data.go.kr는 2020년부터만 있음). 한국투자증권 업종 기간별 시세(FHKUP03500100)에서
// 2026-12-21에 한 번 받아 둔 자료입니다: 코스피200 1997~2019(1996은 시가가 전날 종가와 같은 날이 88%라 뺌),
// 코스닥150 2016~2019(2010~2015는 종가만 거꾸로 계산된 값이라 뺌). 2010-01~03의 45일은 KRX 값과 모두 일치했습니다.
// 국내 선물은 증권사 API에서 만기 지난 월물을 주지 않아 2020년부터만 씁니다.
// 저장소가 공개라 시세를 그대로 올리지 않고 AES-256-GCM으로 암호화해 둡니다. 키는 Vercel 환경 변수 BACKFILL_KEY(32바이트, base64).
// 파일 구성: iv(12) + tag(16) + 암호문(gzip JSON: { [종목 id]: { [해]: Bar[] } }).
export type Backfill = Record<string, Record<string, Bar[]>>;
export const BACKFILL_LAST_YEAR = 2019;
const FILE = path.join(process.cwd(), "data", "backfill", "kr-index.enc");

export function sealBackfill(data: Backfill, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(gzipSync(JSON.stringify(data))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]);
}

export function openBackfill(buf: Buffer, key: Buffer): Backfill {
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(gunzipSync(Buffer.concat([d.update(buf.subarray(28)), d.final()])).toString("utf8"));
}

export function backfillKey(): Buffer {
  const raw = process.env.BACKFILL_KEY?.trim();
  if (!raw) throw new Error("BACKFILL_KEY가 없어 2020년 전 국내 지수 자료를 열 수 없습니다.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("BACKFILL_KEY는 32바이트(base64)여야 합니다.");
  return key;
}

let cached: Backfill | undefined;
// 파일이 아직 없으면(받는 중) 그 해는 자료 없음으로 둡니다. 파일이 있는데 키가 없거나 틀리면 실패로 알립니다.
export function loadBackfillYear(id: string, year: number, read?: () => Buffer, file = FILE): Bar[] {
  if (!read && !existsSync(file)) return [];
  cached ??= openBackfill((read ?? (() => readFileSync(file)))(), backfillKey());
  return cached[id]?.[String(year)] ?? [];
}
export function resetBackfill(): void {
  cached = undefined;
}
