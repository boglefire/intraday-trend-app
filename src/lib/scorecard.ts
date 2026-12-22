// 새 자료 성적표(분석 11단계, 설계 21장): 규칙을 정한 뒤에 생긴 날만 셉니다.
// 규칙은 여기에 얼려 두었습니다. 분석을 다시 해서 앱의 판단 규칙이 바뀌어도 이 파일의 규칙은 바꾸지 않습니다.
import type { Side } from "./overview";

export const FROZEN_FROM = "2026-12-22"; // 이날 종가의 판단부터, 결과는 그 다음 거래일부터
type T3 = 0 | 1 | 2 | null;
export type FwdPoint = { time: string; rg: { t: { adx: T3; er: T3 }; sd?: number | null } | null };
export type FwdDay = { d: string; side: Side; pnl: number; base: number; rule: number };
export type Scorecard = {
  from: string; days: number; markets: number;
  side: { side: Side; n: number; avg: number | null }[];
  curve: { d: string; base: number; rule: number }[]; // 시장 평균 손익의 누적(ATR)
};
const v = (t: T3) => (t === 2 ? -1 : t === 0 ? 1 : 0);
export function frozenSide(t: { adx: T3; er: T3 }): Side | null {
  if (t.adx === null || t.er === null) return null;
  return Math.sign(2 * v(t.adx) + v(t.er)) as Side;
}
const weight = (s: Side) => (s < 0 ? 0.5 : s > 0 ? 1.5 : 1);
const COST = 0.03; // 비중 1을 바꿀 때 드는 비용(ATR), 검증과 같음

export function forwardDays(points: FwdPoint[], from = FROZEN_FROM): FwdDay[] {
  const out: FwdDay[] = [];
  let held: number | null = null;
  for (let i = 0; i + 1 < points.length; i++) {
    if (points[i].time < from) continue;
    const s = points[i].rg ? frozenSide(points[i].rg!.t) : null, p = points[i + 1].rg?.sd;
    if (s === null || p === null || p === undefined || !Number.isFinite(p)) continue;
    const w = weight(s);
    out.push({ d: points[i + 1].time, side: s || 0, pnl: p, base: p, rule: w * p - (held === null ? 0 : COST * Math.abs(w - held)) });
    held = w;
  }
  return out;
}
export function scorecard(markets: FwdDay[][]): Scorecard {
  const all = markets.flat();
  const by = new Map<string, FwdDay[]>();
  for (const x of all) by.set(x.d, [...(by.get(x.d) ?? []), x]);
  let b = 0, r = 0;
  const mean = (xs: number[]) => xs.reduce((a, c) => a + c, 0) / xs.length;
  const curve = Array.from(by.keys()).sort().map((d) => {
    const xs = by.get(d)!;
    b += mean(xs.map((x) => x.base)); r += mean(xs.map((x) => x.rule));
    return { d, base: Number(b.toFixed(3)), rule: Number(r.toFixed(3)) };
  });
  return {
    from: FROZEN_FROM, days: curve.length, markets: markets.filter((m) => m.length).length,
    side: ([-1, 0, 1] as Side[]).map((side) => { const xs = all.filter((x) => x.side === side); return { side, n: xs.length, avg: xs.length ? mean(xs.map((x) => x.pnl)) : null }; }),
    curve,
  };
}
