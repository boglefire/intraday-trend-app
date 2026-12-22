import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Bar } from "./bars";

// 모든 종목의 끝난 해 일봉(시·고·저·종)을 한 파일(data/backfill/bars.enc)에 저장해 두고, 올해만 출처에서 받습니다.
// 원본은 이 PC의 D:\ChatGPT\intraday_data_261221\bars.parquet이고, build_enc.py로 이 파일을 만듭니다(해마다 1월 10일 뒤에 한 해씩 추가).
// 출처: 국내 선물·지수 2020년 전은 아래 자료, 그 뒤는 data.go.kr / 해외 Yahoo(비공식) / 코인 Binance·업비트 / VN30 VNDIRECT.
// - 지수(2020년 전): 한국투자증권 업종 기간별 시세(FHKUP03500100). 코스피200 1997~(1996은 시가가 전날 종가와 같은 날이 88%라 뺌),
//   코스닥150 2016~(2010~2015는 종가만 거꾸로 계산된 값이라 뺌). 2010-01~03의 45일은 KRX 값과 모두 일치했습니다.
// - 선물(2020년 전): 예스트레이더 연결선물 일봉(.scd, YesWorkbench로 CSV 변환). 2020~2026의 1,709일 종가가 data.go.kr 근월물과
//   코스피200·미니·코스닥150은 100% 같고, 미국달러·10년국채는 저장 소수 오차(0.01) 외에 같았습니다. 미국달러는 0.1 단위로 맞춥니다.
//   예스트레이더 미국달러 파일이 빈 2011-07-15~2013-10-24는 KRX 일별 시세 근월물로 채웠습니다. 10년국채 2012-06-22는 원본 종가가 깨져 KRX 일별 시세로 보정했습니다.
// 저장소가 공개라 시세를 그대로 올리지 않고 AES-256-GCM으로 암호화해 둡니다. 키는 Vercel 환경 변수 BACKFILL_KEY(32바이트, base64).
// 파일 구성: iv(12) + tag(16) + 암호문(gzip JSON: { [종목 id]: { [해]: Bar[] } }).
export type Backfill = Record<string, Record<string, Bar[]>>;
// BACKFILL_FILE: 이 PC에서 화면을 시험할 때 다른 파일을 쓰려는 용도(운영에는 없음).
const FILE = process.env.BACKFILL_FILE || path.join(process.cwd(), "data", "backfill", "bars.enc");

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
  if (!raw) throw new Error("BACKFILL_KEY가 없어 저장된 시세 파일을 열 수 없습니다.");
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
// 이 종목이 파일에 저장된 마지막 해. 그 해까지는 파일을, 그 뒤(올해)는 출처에서 받습니다. 파일에 없는 종목은 null.
export function backfillLastYear(id: string, read?: () => Buffer, file = FILE): number | null {
  if (!read && !existsSync(file)) return null;
  cached ??= openBackfill((read ?? (() => readFileSync(file)))(), backfillKey());
  const ys = Object.keys(cached[id] ?? {}).map(Number);
  return ys.length ? Math.max(...ys) : null;
}
export function resetBackfill(): void {
  cached = undefined;
}

// 파일 내용의 짧은 해시. 시세 캐시 이름에 넣어, 이 파일을 바꿔 배포하면 끝난 해의 캐시도 새로 읽게 합니다.
let version: string | undefined;
export function backfillVersion(read: () => Buffer = () => readFileSync(FILE)): string {
  try {
    return createHash("sha256").update(read()).digest("hex").slice(0, 12);
  } catch {
    return "none";
  }
}
export function currentBackfillVersion(): string {
  return (version ??= backfillVersion());
}

// 원시 시세 내보내기(/api/bars)는 BACKFILL_KEY를 아는 쪽만 씁니다. 키 자체 대신 키의 SHA-256(hex)을 보냅니다.
export function exportAllowed(proof: string | null, key: Buffer): boolean {
  if (!proof || !/^[0-9a-f]{64}$/.test(proof)) return false;
  const want = createHash("sha256").update(key).digest();
  return timingSafeEqual(Buffer.from(proof, "hex"), want);
}
