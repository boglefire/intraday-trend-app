import type { Bar } from "./bars";

// value: |종가-시가| ÷ ATR (방향 없는 강도), signed: (종가-시가) ÷ ATR (상승 +, 하락 -)
// 계산 방식(basis):
//   original: (종가-시가) ÷ ATR            분자는 갭 빠짐, 분모(ATR)는 갭 포함 — 원래 NITI
//   intraday: (종가-시가) ÷ 평균(고가-저가)  분자·분모 모두 갭 빠짐 — 장중만
//   gap:      (종가-전날 종가) ÷ ATR        분자·분모 모두 갭 포함
// 분모는 모두 같은 Wilder 평활(20일)입니다.
// 꼬리(휩쏘)를 반영하는 대안 — 모두 일봉만으로, ATR은 original과 같은 것:
//   body:     (종가-시가) ÷ (고가-저가)              몸통 비율, 하루 변동폭 중 한 방향으로 간 몫(0~1)
//   clean:    (종가-시가) ÷ ATR × |종가-시가| ÷ (고가-저가)   강도 × 깔끔함
//   wick:     부호 × max(0, 몸통 - 윗꼬리 - 아랫꼬리) ÷ ATR  꼬리가 몸통보다 길면 0
//   trendday: 시가가 범위 하위 20%·종가가 상위 20%(하락은 반대)인 추세일만 (종가-시가) ÷ ATR, 나머지 0
export const NITI_BASES = ["original", "intraday", "gap", "body", "clean", "wick", "trendday"] as const;
export type NitiBasis = (typeof NITI_BASES)[number];
// 검증(2026-12-21)에서 의미가 있던 방식은 늘 계산하고, 나머지는 화면에서 '더 보기'를 열 때만 계산합니다.
export const MAIN_BASES: NitiBasis[] = ["original", "trendday", "gap"];
export const MORE_BASES: NitiBasis[] = ["intraday", "clean", "body", "wick"];
export const isNitiBasis = (v: unknown): v is NitiBasis => NITI_BASES.includes(v as NitiBasis);

function signedFor(basis: NitiBasis, cur: Bar, prevClose: number | null, atr: number): number {
  const range = cur.high - cur.low;
  const body = cur.close - cur.open;
  switch (basis) {
    case "gap":
      return (cur.close - (prevClose ?? cur.open)) / atr;
    case "body":
      return range > 0 ? body / range : 0;
    case "clean":
      return range > 0 ? (body / atr) * (Math.abs(body) / range) : 0;
    case "wick": {
      const upper = cur.high - Math.max(cur.open, cur.close);
      const lower = Math.min(cur.open, cur.close) - cur.low;
      return (Math.sign(body) * Math.max(0, Math.abs(body) - upper - lower)) / atr;
    }
    case "trendday": {
      if (range <= 0) return 0;
      const o = (cur.open - cur.low) / range;
      const c = (cur.close - cur.low) / range;
      const trend = (o <= 0.2 && c >= 0.8) || (o >= 0.8 && c <= 0.2);
      return trend ? body / atr : 0;
    }
    default: // original, intraday (intraday differs in the ATR)
      return body / atr;
  }
}
export interface NitiPoint {
  time: string;
  close: number;
  atr?: number | null;
  value: number | null;
  signed: number | null;
  ma: number | null;
}

export function computeNiti(
  bars: Bar[],
  atrPeriod: number,
  maPeriod: number,
  opts: { gap?: boolean; basis?: NitiBasis } = {}
): NitiPoint[] {
  const basis: NitiBasis = opts.basis ?? (opts.gap ? "gap" : "original");
  const byDate = new Map<string, Bar>();
  for (const b of bars) byDate.set(b.date, b);
  const sorted = Array.from(byDate.values()).sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0
  );

  const trHistory: number[] = [];
  let prevAtr: number | null = null;
  const points: NitiPoint[] = sorted.map((cur, i) => {
    let atr: number | null = null;
    if (i > 0) {
      const prevClose = sorted[i - 1].close;
      const tr =
        basis === "intraday"
          ? cur.high - cur.low
          : Math.max(cur.high - cur.low, Math.abs(cur.high - prevClose), Math.abs(cur.low - prevClose));
      trHistory.push(tr);
      if (i === atrPeriod - 1) {
        atr = trHistory.reduce((s, v) => s + v, 0) / atrPeriod;
      } else if (i > atrPeriod - 1 && prevAtr) {
        // Wilder 평활: 전날 ATR을 이어 받습니다.
        atr = (prevAtr * (atrPeriod - 1) + tr) / atrPeriod;
      }
    }
    prevAtr = atr;
    const signed = atr ? signedFor(basis, cur, i > 0 ? sorted[i - 1].close : null, atr) : null;
    return {
      time: cur.date,
      close: cur.close,
      atr,
      value: signed === null ? null : Math.abs(signed),
      signed,
      ma: null,
    };
  });

  // 최근 maPeriod일의 값이 모두 있을 때만 이동평균을 냅니다.
  for (let i = maPeriod - 1; i < points.length; i++) {
    const win = points.slice(i - maPeriod + 1, i + 1).map((p) => p.value);
    if (win.every((v) => v !== null)) {
      points[i].ma = (win as number[]).reduce((s, v) => s + v, 0) / maPeriod;
    }
  }
  return points;
}

// 화면에 보일 기간만 남기고, 평균선은 그 기간의 일일 NITI로 구합니다.
export function windowFrom<T extends NitiPoint>(
  points: T[],
  start: string
): { points: T[]; nitiMean: number | null } {
  const shown = points.filter((p) => p.time >= start);
  const vals = shown.map((p) => p.value).filter((v): v is number => v !== null);
  return {
    points: shown,
    nitiMean: vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null,
  };
}
