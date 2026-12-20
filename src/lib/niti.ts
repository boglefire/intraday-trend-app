import type { Bar } from "./bars";

// value: |종가-시가| ÷ ATR (방향 없는 강도), signed: (종가-시가) ÷ ATR (상승 +, 하락 -)
// 계산 방식(basis):
//   original: (종가-시가) ÷ ATR            분자는 갭 빠짐, 분모(ATR)는 갭 포함 — 원래 NITI
//   intraday: (종가-시가) ÷ 평균(고가-저가)  분자·분모 모두 갭 빠짐 — 장중만
//   gap:      (종가-전날 종가) ÷ ATR        분자·분모 모두 갭 포함
// 분모는 모두 같은 Wilder 평활(20일)입니다.
export type NitiBasis = "original" | "intraday" | "gap";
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
    const from = basis === "gap" && i > 0 ? sorted[i - 1].close : cur.open;
    const body = cur.close - from;
    return {
      time: cur.date,
      close: cur.close,
      atr,
      value: atr ? Math.abs(body) / atr : null,
      signed: atr ? body / atr : null,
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
export function windowFrom(
  points: NitiPoint[],
  start: string
): { points: NitiPoint[]; nitiMean: number | null } {
  const shown = points.filter((p) => p.time >= start);
  const vals = shown.map((p) => p.value).filter((v): v is number => v !== null);
  return {
    points: shown,
    nitiMean: vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null,
  };
}
