// 변동성에 맞춘 비중(분석 9단계, 설계 19장): 최근 250거래일 변동성의 가운데 값 ÷ 지금 변동성, 0.25~2배.
// 분석 코드(scripts/stage9_volsize.py)와 같은 계산이고, 매주 마지막 거래일에만 바꿉니다.
import type { Bar } from "./bars";
import { atr } from "./regime";
import { RESULTS } from "./regimeRules";

export type VolSize = { w: number; asOf: string; prev?: number | null }; // 지난주 마지막 거래일에 정한 배수, prev는 그 전주 값
const weekOf = (d: string) => Math.floor((Date.parse(`${d}T00:00:00Z`) / 86400_000 + 3) / 7); // 월요일 시작
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function sizeAt(vol: (number | null)[], i: number): number | null {
  if (i < 249) return null;
  const win = vol.slice(i - 249, i + 1);
  if (win.some((v) => v === null || !Number.isFinite(v) || v <= 0)) return null;
  return Math.min(2, Math.max(0.25, median(win as number[]) / (vol[i] as number)));
}
const volOf = (b: Bar[]) => atr(b, 20).map((a, i) => (a === null ? null : a / b[i].close));

// 다음 주의 첫 봉이 나와야 '그 주의 마지막 거래일'로 칩니다(휴장으로 짧은 주도 맞게).
export function weeklySizes(b: Bar[]): (number | null)[] {
  const vol = volOf(b);
  let cur: number | null = null;
  return b.map((x, i) => {
    if (i + 1 < b.length && weekOf(b[i + 1].date) !== weekOf(x.date)) cur = sizeAt(vol, i) ?? cur;
    return cur;
  });
}
const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
export function volSize(b: Bar[], today = kstToday()): VolSize | null {
  const vol = volOf(b);
  // 마지막 봉이 금요일(주말에도 거래하면 일요일)이면 다음 주 봉을 기다리지 않고 그 주가 끝난 것으로 봅니다.
  const day = (x: Bar) => new Date(`${x.date}T00:00:00Z`).getUTCDay();
  const end = b.slice(-10).some((x) => day(x) === 6) ? 0 : 5;
  // 금요일이 휴장인 주(성탄절 등)는 달력이 다음 주로 넘어가면 끝난 것으로 봅니다.
  const over = b.length > 0 && (day(b[b.length - 1]) === end || weekOf(today) > weekOf(b[b.length - 1].date));
  let cur: VolSize | null = null;
  for (let i = b.length - 1; i >= 249; i--) {
    if (i === b.length - 1 ? !over : weekOf(b[i + 1].date) === weekOf(b[i].date)) continue;
    const w = sizeAt(vol, i);
    if (cur) return { ...cur, prev: w };
    if (w !== null) cur = { w, asOf: b[i].date, prev: null };
  }
  return cur;
}

export type SizeRow = { kind: string; group: string; mode: string; n: number; sharpe0: number; sharpe: number; dd0: number; dd: number; worst0: number; worst: number; periods: number; symBetter: number; usable: boolean };
export const SIZE_ROWS: SizeRow[] = (RESULTS as unknown as { stage9?: SizeRow[] }).stage9 ?? [];
// 검증을 통과한 방식: 주마다 늘리고 줄이기 → 안 되면 줄이기만 → 둘 다 안 되면 없음
export function sizeMode(kind: string, group: string | null): "주마다" | "줄이기만" | null {
  const ok = (m: string) => SIZE_ROWS.some((r) => r.kind === kind && r.group === group && r.mode === m && r.usable);
  return ok("주마다") ? "주마다" : ok("줄이기만") ? "줄이기만" : null;
}
export function sizeFor(group: string | null, s: VolSize | null): VolSize | null {
  const m = sizeMode("스윙", group);
  return !m || !s ? null : m === "주마다" ? s : { ...s, w: Math.min(1, s.w), prev: s.prev ? Math.min(1, s.prev) : null };
}
