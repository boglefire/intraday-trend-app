import type { Bar } from "./bars";
import type { NitiPoint } from "./niti";
import { median } from "./backtest";
import { efficiencyRatio } from "./analysis";

// 차트에 덧붙이는 표시. 지표 검증 페이지와 같은 기준입니다.
//   regime: 그날 NITI MA가 그 전 250거래일 MA의 중앙값 이상이면 true(추세 시기). 앞의 MA가 120개 미만이면 null.
//   er:     20일 효율비 = |20일 종가 변화| ÷ 20일 일간 종가 변화 절댓값 합 (0~1, 높을수록 매끈한 추세)
//   td:     추세일 — 시가가 하루 범위 하위 20%·종가가 상위 20%면 1, 반대면 -1, 아니면 0
export type Annotated = NitiPoint & { regime: boolean | null; er: number | null; td: number };

export const REGIME_LOOKBACK = 250;
const MIN_HISTORY = 120;

export function annotate(points: NitiPoint[], bars: Bar[]): Annotated[] {
  const byDate = new Map(bars.map((b) => [b.date, b]));
  const closes = points.map((p) => p.close);
  return points.map((p, i) => {
    const hist: number[] = [];
    for (let j = Math.max(0, i - REGIME_LOOKBACK); j < i; j++) {
      const m = points[j].ma;
      if (m !== null) hist.push(m);
    }
    const regime = p.ma === null || hist.length < MIN_HISTORY ? null : p.ma >= median(hist);
    const b = byDate.get(p.time);
    let td = 0;
    if (b && b.high > b.low) {
      const o = (b.open - b.low) / (b.high - b.low);
      const c = (b.close - b.low) / (b.high - b.low);
      td = o <= 0.2 && c >= 0.8 ? 1 : o >= 0.8 && c <= 0.2 ? -1 : 0;
    }
    return { ...p, regime, er: efficiencyRatio(closes, i, 20), td };
  });
}
