// 잔고 반영 참고(분석 6단계, 설계 15장): 계좌 손익 곡선 흉내의 상태가 '그 뒤가 좋았던 쪽'인지.
// 분석 코드(scripts/stage6_scaleup.py의 unit_frame)와 같은 계산입니다. 계좌 손익 곡선 = 종목 평균 5일 채널 돌파 손익(ATR)의 누적.
import { pctRank, tercile } from "./regime";
import { RESULTS } from "./regimeRules";

type Num = number | null;
export const SCALE_STATES = ["ret20", "ret60", "dd", "ma_gap", "m_vol", "m_adx", "m_er"] as const;
export type ScaleState = (typeof SCALE_STATES)[number];
export const SCALE_STATE_LABEL: Record<ScaleState, string> = {
  ret20: "최근 20일 손익", ret60: "최근 60일 손익", dd: "고점 대비 위치", ma_gap: "손익 곡선 − 100일 평균",
  m_vol: "시장 변동성 수준", m_adx: "시장 ADX", m_er: "시장 효율비",
};

const ok = (v: Num): v is number => v !== null && Number.isFinite(v);
// polars rolling_*(n, min_samples=m): 창이 덜 찼어도 m개 이상이면 계산
function rollingBy(xs: number[], n: number, m: number, f: (w: number[]) => number): Num[] {
  return xs.map((_, i) => (i + 1 < m ? null : f(xs.slice(Math.max(0, i - n + 1), i + 1))));
}

// 날짜마다 상태 3분위(0·1·2). pnl은 그 계좌의 날마다 손익, market은 시장 지표 백분위의 종목 평균.
export function scaleStates(pnl: Num[], market: Record<"m_vol" | "m_adx" | "m_er", Num[]>): Record<ScaleState, (0 | 1 | 2 | null)[]> {
  const eq: number[] = [];
  let s = 0;
  for (const p of pnl) { s += ok(p) ? p : 0; eq.push(s); }
  const lag = (k: number): Num[] => eq.map((v, i) => (i >= k ? v - eq[i - k] : null));
  const rmax = rollingBy(eq, 250, 60, (w) => Math.max(...w));
  const rmean = rollingBy(eq, 100, 60, (w) => w.reduce((a, b) => a + b, 0) / w.length);
  const raw: Record<ScaleState, Num[]> = {
    ret20: lag(20), ret60: lag(60),
    dd: eq.map((v, i) => (ok(rmax[i]) ? v - rmax[i]! : null)),
    ma_gap: eq.map((v, i) => (ok(rmean[i]) ? v - rmean[i]! : null)),
    m_vol: market.m_vol, m_adx: market.m_adx, m_er: market.m_er,
  };
  return Object.fromEntries(SCALE_STATES.map((k) => [k, pctRank(raw[k]).map(tercile)])) as Record<ScaleState, (0 | 1 | 2 | null)[]>;
}

export type ScaleVerdict = { unit: string; state: ScaleState; out: "F20" | "F60" | "DD60"; diff: number; same: number; useful: boolean; low: number | null; mid: number | null; high: number | null };
export const scaleVerdicts = (unit: string): ScaleVerdict[] =>
  ((RESULTS as unknown as { stage6?: { verdicts?: ScaleVerdict[] } }).stage6?.verdicts ?? []).filter((v) => v.unit === unit && v.useful);

// 판정마다: 상위 1/3이면 차이 부호, 하위 1/3이면 반대(결과는 모두 클수록 좋음). 합이 +면 그 뒤가 좋았던 쪽.
export function scaleScore(unit: string, t: Record<ScaleState, 0 | 1 | 2 | null>): { score: number; lines: { v: ScaleVerdict; ter: 0 | 1 | 2 | null; dir: number }[] } {
  const lines = scaleVerdicts(unit).map((v) => {
    const ter = t[v.state];
    const dir = ter === 2 ? Math.sign(v.diff) : ter === 0 ? -Math.sign(v.diff) : 0;
    return { v, ter, dir };
  });
  return { score: lines.reduce((a, l) => a + l.dir, 0), lines };
}
