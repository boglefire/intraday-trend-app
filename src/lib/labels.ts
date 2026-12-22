// 화면에 쓰는 이름. 분석 결과 파일을 불러오지 않아 어느 화면에서나 가볍게 씁니다.
import type { RegimeKey } from "./regime";

export const KEY_LABEL: Record<RegimeKey, string> = {
  niti: "몸통 크기", er: "효율비", volRatio: "변동성", adx: "ADX", trendFrac: "추세일 비율", chopFrac: "휩쏘 비율",
};
export const keyColor = (k: RegimeKey) => `var(--k-${k})`;
export const shortName = (label: string) => label.split(" (")[0];
// 화면 폭이 좁은 곳: "MES 마이크로 S&P500" → "S&P500"
export const tinyName = (label: string) => shortName(label).replace(/^[A-Z0-9]{2,4} /, "").replace(/^(마이크로|미니) /, "");
export const pctText = (x: number | null, d = 1) => (x === null ? "–" : `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(d)}%`);
export const toneOf = (x: number | null) => (x === null || x === 0 ? "text-ink-2" : x > 0 ? "text-up" : "text-down");
export const SECTOR_ORDER = ["주가지수", "금속", "축산", "코인", "에너지", "농산", "통화", "금리"];
