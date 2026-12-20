import type { Bar } from "./bars";
import type { NitiPoint } from "./niti";
import { median } from "./backtest";
import { efficiencyRatio } from "./analysis";

// 차트에 덧붙이는 표시. 지표 검증 페이지와 같은 기준입니다.
//   regime: 그날 NITI MA가 그 전 250거래일 MA의 중앙값 이상이면 true(추세 시기). 앞의 MA가 120개 미만이면 null.
//   er:     20일 효율비 = |20일 종가 변화| ÷ 20일 일간 종가 변화 절댓값 합 (0~1, 높을수록 매끈한 추세)
//   td:     추세일 — 시가가 하루 범위 하위 20%·종가가 상위 20%면 1, 반대면 -1, 아니면 0
//   erLevel: 그날 효율비가 그 전 250거래일 효율비의 상위 1/3이면 "high", 하위 1/3이면 "low", 그 사이 "mid" (120개 미만이면 null).
//            검증은 종목 전체 기간의 3등분을 썼고, 차트는 미래를 보지 않도록 그날까지의 250거래일로 나눕니다.
//   mom:    20일 방향 — 종가가 20거래일 전보다 높으면 1, 낮으면 -1, 같거나 자료가 모자라면 0
export type ErLevel = "high" | "mid" | "low";
export type Annotated = NitiPoint & { regime: boolean | null; er: number | null; td: number; erLevel: ErLevel | null; mom: number; maRef: number | null; erRef: number | null };
//   maRef: 추세 시기 기준선(그 전 250거래일 NITI MA의 중앙값), erRef: 효율비 '높음' 기준선(그 전 250거래일 효율비의 상위 1/3 경계)

export const REGIME_LOOKBACK = 250;
const MIN_HISTORY = 120;

export function annotate(points: NitiPoint[], bars: Bar[]): Annotated[] {
  const byDate = new Map(bars.map((b) => [b.date, b]));
  const closes = points.map((p) => p.close);
  const ers = points.map((_, i) => efficiencyRatio(closes, i, 20));
  return points.map((p, i) => {
    const hist: number[] = [];
    for (let j = Math.max(0, i - REGIME_LOOKBACK); j < i; j++) {
      const m = points[j].ma;
      if (m !== null) hist.push(m);
    }
    const maRef = hist.length < MIN_HISTORY ? null : median(hist);
    const regime = p.ma === null || maRef === null ? null : p.ma >= maRef;
    const b = byDate.get(p.time);
    let td = 0;
    if (b && b.high > b.low) {
      const o = (b.open - b.low) / (b.high - b.low);
      const c = (b.close - b.low) / (b.high - b.low);
      td = o <= 0.2 && c >= 0.8 ? 1 : o >= 0.8 && c <= 0.2 ? -1 : 0;
    }
    const er = ers[i];
    const past: number[] = [];
    for (let j = Math.max(0, i - REGIME_LOOKBACK); j < i; j++) {
      const e = ers[j];
      if (e !== null) past.push(e);
    }
    let erLevel: ErLevel | null = null;
    let erRef: number | null = null;
    if (past.length >= MIN_HISTORY) {
      past.sort((a, b) => a - b);
      const lo = past[Math.floor(past.length / 3)];
      erRef = past[Math.floor((2 * past.length) / 3)];
      if (er !== null) erLevel = er >= erRef ? "high" : er < lo ? "low" : "mid";
    }
    const mom = i >= 20 ? Math.sign(p.close - points[i - 20].close) : 0;
    return { ...p, regime, er, td, erLevel, mom, maRef, erRef };
  });
}
