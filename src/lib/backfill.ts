import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Bar } from "./bars";

// 국내 선물·지수의 2010~2019 일봉. KRX OPEN API(2027-01-29 종료)에서 2026-12에 한 번 받아 둔 자료입니다.
// 저장소가 공개라 KRX 자료를 그대로 올리지 않고 AES-256-GCM으로 암호화해 둡니다. 키는 Vercel 환경 변수 BACKFILL_KEY(32바이트, base64).
// 파일 구성: iv(12) + tag(16) + 암호문(gzip JSON: { [종목 id]: { [해]: Bar[] } }).
export type Backfill = Record<string, Record<string, Bar[]>>;
export const BACKFILL_LAST_YEAR = 2019;
const FILE = path.join(process.cwd(), "data", "backfill", "krx.enc");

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
  if (!raw) throw new Error("BACKFILL_KEY가 없어 2010~2019 국내 자료를 열 수 없습니다.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("BACKFILL_KEY는 32바이트(base64)여야 합니다.");
  return key;
}

let cached: Backfill | undefined;
// 파일이 아직 없으면(받는 중) 그 해는 자료 없음으로 둡니다. 파일이 있는데 키가 없거나 틀리면 실패로 알립니다.
export function loadBackfillYear(id: string, year: number, read?: () => Buffer): Bar[] {
  if (!read && !existsSync(FILE)) return [];
  cached ??= openBackfill((read ?? (() => readFileSync(FILE)))(), backfillKey());
  return cached[id]?.[String(year)] ?? [];
}
export function resetBackfill(): void {
  cached = undefined;
}
