// 화면에 쓰는 이름. 분석 결과 파일을 불러오지 않아 어느 화면에서나 가볍게 씁니다.
import type { RegimeKey } from "./regime";

export const KEY_LABEL: Record<RegimeKey, string> = {
  niti: "몸통 크기", er: "효율비", volRatio: "변동성 수준", adx: "ADX", trendFrac: "추세일 비율", chopFrac: "휩쏘 날 비율",
};
export const keyColor = (k: RegimeKey) => `var(--k-${k})`;
// 업비트 코인은 Binance의 같은 코인과 구별되게 거래소를 남깁니다.
export const shortName = (label: string) => label.split(" (")[0] + (label.includes("(업비트") ? " (업비트)" : "");
// 화면 폭이 좁은 곳: "MES 마이크로 S&P500" → "S&P500"
export const tinyName = (label: string) => shortName(label).replace(/^[A-Z0-9]{2,4} /, "").replace(/^(마이크로|미니) /, "").replace(/(?<=항셍|가권) 지수$/, "");
// 매매하는 선물의 짧은 이름: "MNQ 마이크로 나스닥100" → "MNQ", "미니코스피200" → "미니코스피200 선물"
export const futureName = (label: string) => /^([A-Z0-9]{2,4}) /.exec(label)?.[1] ?? `${shortName(label)} 선물`;
// 매매할 때 보는 종목 코드(MNQ, MGC)와 한글 이름. 코드가 없는 국내 선물·지수·코인은 code가 빈 글자입니다.
export function market(r: { id: string; label: string }): { code: string; name: string } {
  return { code: /^[A-Z0-9]{2,4} /.test(r.label) ? r.id : "", name: tinyName(r.label) };
}
export const codeOf = (r: { id: string; label: string }) => market(r).code || market(r).name;
// 주가지수 선물에서도 하루 안의 움직임으로 만드는 지표는 선물 값입니다(krx.ts의 withIntraday).
export const FROM_FUTURE: RegimeKey[] = ["niti", "trendFrac", "chopFrac"];
// 같은 지수로 판단하는 선물을 한 줄로 묶습니다. 지수가 없는 종목은 그대로 한 줄입니다.
export function byMarket<T extends { judge: string | null }>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (const r of rows) {
    const g = r.judge ? out.find((x) => x[0].judge === r.judge) : undefined;
    if (g) g.push(r); else out.push([r]);
  }
  return out;
}
// 숫자 부호는 모두 여기서: 빼기는 "−", 반올림해 0이면 부호 없이.
export function signed(x: number | null | undefined, d: number, plus = true): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "–";
  const s = Math.abs(x).toFixed(d);
  return Number(s) === 0 ? s : `${x < 0 ? "−" : plus ? "+" : ""}${s}`;
}
export const pctText = (x: number | null, d = 1) => (x === null ? "–" : `${signed(x, d)}%`);
export const toneOf = (x: number | null) => (x === null || x === 0 ? "text-ink-2" : x > 0 ? "text-up" : "text-down");
export const SECTOR_ORDER = ["주가지수", "금속", "축산", "코인", "에너지", "농산", "통화", "금리"];
