// 시장 국면 지표. 로컬 분석 저장소의 regime/indicators.py와 같은 계산입니다.
// 모두 그날 종가까지의 자료만 씁니다. 3분위는 그날을 포함한 최근 250거래일 안의 백분위로 나눕니다
// (유효한 값 200개 이상, 같은 값끼리는 가운데 순위).
import type { Bar } from "./bars";

export type RegimeKey = "niti" | "er" | "volRatio" | "adx" | "trendFrac" | "chopFrac";
export const REGIME_KEYS: RegimeKey[] = ["niti", "er", "volRatio", "adx", "trendFrac", "chopFrac"];
// 분석 코드의 지표 이름
export const PY_NAME: Record<RegimeKey, string> = {
  niti: "niti_ma", er: "er", volRatio: "vol_ratio", adx: "adx", trendFrac: "trend_frac", chopFrac: "chop_frac",
};
export type RegimePoint = { date: string } & Record<RegimeKey, number | null> & {
  rank: Record<RegimeKey, number | null>;
  td: number; // 추세일(분석 정의): 몸통 ≥ 범위의 60%이고 범위 ≥ 전날 ATR(20)의 0.8배면 몸통 방향(1/−1), 아니면 0
};

export const N = 20;
export const RANK_WINDOW = 250;
const MIN_VALID = 200;
// 지표 준비에 필요한 거래일: ATR(250) 250일 + 백분위 창 250일 + 여유
export const REGIME_WARMUP_DAYS = 520;

type Num = number | null;
const ok = (v: Num): v is number => v !== null && Number.isFinite(v);

// 지수 평활(Wilder). polars ewm_mean(alpha=1/n, adjust=False, min_samples=n)과 같게, 빈 값은 건너뛰고 그 자리는 비웁니다.
function rma(xs: Num[], n: number): Num[] {
  const a = 1 / n;
  const out: Num[] = new Array(xs.length).fill(null);
  let y: number | null = null;
  let seen = 0;
  let gap = 0;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    if (!ok(x)) { if (y !== null) gap++; continue; }
    if (y === null) y = x;
    else { const w = Math.pow(1 - a, gap + 1); y = (w * y + a * x) / (w + a); }
    gap = 0;
    seen++;
    if (seen >= n) out[i] = y;
  }
  return out;
}
function rolling(xs: Num[], n: number, how: "mean" | "sum"): Num[] {
  return xs.map((_, i) => {
    if (i < n - 1) return null;
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) { const v = xs[j]; if (!ok(v)) return null; s += v; }
    return how === "mean" ? s / n : s;
  });
}
function trueRange(b: Bar[]): Num[] {
  return b.map((x, i) => {
    const r = x.high - x.low;
    if (i === 0) return r;
    const pc = b[i - 1].close;
    return Math.max(r, Math.abs(x.high - pc), Math.abs(x.low - pc));
  });
}
export const atr = (b: Bar[], n: number) => rma(trueRange(b), n);

function adx(b: Bar[], n = 14): Num[] {
  const pdm: Num[] = b.map((x, i) => {
    if (i === 0) return 0;
    const up = x.high - b[i - 1].high, dn = b[i - 1].low - x.low;
    return up > dn && up > 0 ? up : 0;
  });
  const mdm: Num[] = b.map((x, i) => {
    if (i === 0) return 0;
    const up = x.high - b[i - 1].high, dn = b[i - 1].low - x.low;
    return dn > up && dn > 0 ? dn : 0;
  });
  const a = rma(trueRange(b), n), p = rma(pdm, n), m = rma(mdm, n);
  const dx: Num[] = a.map((ai, i) => {
    if (!ok(ai) || !ok(p[i]) || !ok(m[i]) || ai === 0) return null;
    const pdi = (100 * p[i]!) / ai, mdi = (100 * m[i]!) / ai;
    return pdi + mdi === 0 ? null : (100 * Math.abs(pdi - mdi)) / (pdi + mdi);
  });
  return rma(dx, n);
}

export function pctRank(xs: Num[], window = RANK_WINDOW, minValid = MIN_VALID): Num[] {
  return xs.map((cur, i) => {
    if (i < window - 1 || !ok(cur)) return null;
    let cnt = 0, lt = 0, eq = 0;
    for (let j = i - window + 1; j <= i; j++) {
      const v = xs[j];
      if (!ok(v)) continue;
      cnt++;
      if (v < cur) lt++;
      else if (v === cur) eq++;
    }
    return cnt >= minValid ? (lt + 0.5 * eq) / cnt : null;
  });
}
// 0 = 하위 1/3, 1 = 가운데, 2 = 상위 1/3
export const tercile = (rank: Num): 0 | 1 | 2 | null => (rank === null ? null : rank < 1 / 3 ? 0 : rank < 2 / 3 ? 1 : 2);

const isWeekend = (date: string) => { const d = new Date(date + "T00:00:00Z").getUTCDay(); return d === 0 || d === 6; };

export function computeRegime(bars: Bar[], opts: { weekends?: boolean } = {}): RegimePoint[] {
  const b = opts.weekends ? bars : bars.filter((x) => !isWeekend(x.date));
  const a20 = atr(b, 20), a250 = atr(b, 250);
  const niti = rolling(b.map((x, i) => (ok(a20[i]) && a20[i] ? Math.abs(x.close - x.open) / a20[i]! : null)), N, "mean");
  const path = rolling(b.map((x, i) => (i === 0 ? null : Math.abs(x.close - b[i - 1].close))), N, "sum");
  const er = b.map((x, i) => {
    if (i < N || !ok(path[i])) return null;
    const mv = Math.abs(x.close - b[i - N].close);
    return path[i] === 0 ? null : mv / path[i]!;
  });
  const vol = a20.map((v, i) => (ok(v) && ok(a250[i]) && a250[i] ? v / a250[i]! : null));
  const prev = (i: number): Num => (i === 0 ? null : a20[i - 1]);
  const isTd = b.map((x, i) => {
    const p = prev(i);
    if (!ok(p)) return null;
    const rng = x.high - x.low;
    return Math.abs(x.close - x.open) >= 0.6 * rng && rng >= 0.8 * p ? 1 : 0;
  });
  const trend = rolling(isTd, N, "mean");
  const chop = rolling(b.map((x, i) => {
    const p = prev(i);
    if (!ok(p)) return null;
    return x.high - x.open >= 0.5 * p && x.open - x.low >= 0.5 * p ? 1 : 0;
  }), N, "mean");
  const vals: Record<RegimeKey, Num[]> = { niti, er, volRatio: vol, adx: adx(b), trendFrac: trend, chopFrac: chop };
  const ranks = Object.fromEntries(REGIME_KEYS.map((k) => [k, pctRank(vals[k])])) as Record<RegimeKey, Num[]>;
  return b.map((x, i) => ({
    date: x.date,
    ...(Object.fromEntries(REGIME_KEYS.map((k) => [k, vals[k][i]])) as Record<RegimeKey, Num>),
    rank: Object.fromEntries(REGIME_KEYS.map((k) => [k, ranks[k][i]])) as Record<RegimeKey, Num>,
    td: isTd[i] ? Math.sign(x.close - x.open) : 0,
  }));
}

// 연속 선물의 만기 교체 갭 보정(regime/roll.py와 같음): 시가가 전날 종가에서 전날 ATR(20)의 k배 넘게 떨어져 있으면
// 만기 교체로 보고, 그 앞의 가격 전부에 (오늘 시가 ÷ 전날 종가)를 곱합니다.
export function rollAdjust(bars: Bar[], k = 2): { bars: Bar[]; hits: number } {
  const a = atr(bars, 20);
  const f: number[] = new Array(bars.length).fill(1);
  let cur = 1, hits = 0;
  for (let i = bars.length - 1; i > 0; i--) {
    f[i] = cur;
    const p = a[i - 1];
    if (ok(p) && Math.abs(bars[i].open - bars[i - 1].close) > k * p) { cur *= bars[i].open / bars[i - 1].close; hits++; }
  }
  if (bars.length) f[0] = cur;
  return { bars: bars.map((x, i) => ({ date: x.date, open: x.open * f[i], high: x.high * f[i], low: x.low * f[i], close: x.close * f[i] })), hits };
}

// 스윙 결과 S1(regime/outcomes.py channel_sar_pnl과 같음): 직전 5일 고가 돌파 매수·저가 돌파 매도로 뒤집는 매매의
// 날마다 손익(전날 ATR(20) 단위, 뒤집을 때 0.03 ATR 비용, ATR의 4배 넘는 갭은 0으로)을 다음 20일 동안 더한 값.
// 그날 뒤의 자료로 만든 값이라 '지난 기간에 맞았는지' 확인하는 데만 씁니다.
// 5일 채널 돌파(늘 들고 있는 반대 매매)의 날마다 손익(ATR 단위). 분석의 s1_daily와 같습니다.
export function channelDaily(bars: Bar[], n = 5, rollAtr = 4, cost = 0.03): (number | null)[] {
  return channelParts(bars, n, rollAtr, cost).both;
}
// 양방향 손익과, 그날 시가에 들고 있던 쪽으로 나눈 매수·매도 손익(분석의 s1_long_d·s1_short_d와 같음).
export function channelParts(bars: Bar[], n = 5, rollAtr = 4, cost = 0.03): { both: (number | null)[]; long: (number | null)[]; short: (number | null)[] } {
  const a = atr(bars, 20);
  const m = bars.length;
  const pnl: Num[] = new Array(m).fill(null);
  const lng: Num[] = new Array(m).fill(null);
  const sht: Num[] = new Array(m).fill(null);
  let pos = 0;
  for (let i = 1; i < m; i++) {
    const x = bars[i], pc = bars[i - 1].close;
    const op = Number.isFinite(x.open) ? x.open : pc;
    let gap = op - pc;
    const ai = a[i - 1];
    if (ok(ai) && ai && Math.abs(gap) > rollAtr * ai) gap = 0;
    let next = pos;
    let px: number | null = null;
    if (i >= n) {
      let hh = -Infinity, ll = Infinity;
      for (let j = i - n; j < i; j++) { hh = Math.max(hh, bars[j].high); ll = Math.min(ll, bars[j].low); }
      const bu = x.high > hh && pos <= 0, bd = x.low < ll && pos >= 0;
      if (bu && !bd) { next = 1; px = Math.max(op, hh); }
      else if (bd && !bu) { next = -1; px = Math.min(op, ll); }
    }
    const raw = px === null ? pos * (gap + x.close - op) : pos * (gap + px - op) + next * (x.close - px);
    if (ok(ai) && ai) {
      pnl[i] = raw / ai - (next !== pos ? cost : 0);
      lng[i] = pos === 1 ? pnl[i] : 0;
      sht[i] = pos === -1 ? pnl[i] : 0;
    }
    pos = next;
  }
  return { both: pnl, long: lng, short: sht };
}
// 그날부터 다음 h일의 5일 채널 돌파 손익 합(ATR). 그날 뒤 자료로 만든 값이라 지난 기간 확인용입니다.
export function channelS1Forward(bars: Bar[], h = 20, n = 5, rollAtr = 4, cost = 0.03): (number | null)[] {
  const m = bars.length;
  const sums = rolling(channelDaily(bars, n, rollAtr, cost), h, "sum");
  return bars.map((_, i) => (i + h < m ? sums[i + h] : null));
}
