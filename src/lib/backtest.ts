import type { Bar } from "./bars";
import type { NitiPoint } from "./niti";

// NITI 백테스트. 미래 정보를 쓰지 않습니다:
// t일의 '추세 시기' 여부는 t일 NITI MA가 그 전 250거래일 NITI MA의 중앙값 이상인지로 정합니다.
// 측정(모두 t일 ATR 단위):
//   nextNiti: 다음 날 일일 NITI           → 추세 시기의 강한 날이 이어지는가
//   follow:   부호(t일 방향) × 다음 날 움직임 → +면 같은 방향으로 이어짐, -면 되돌림
//   move5:    |5일 뒤 종가 - t일 종가|       → 추세 시기에 더 멀리 가는가
// 다음 날 움직임: 갭 없음 = 다음 날 종가 - 시가, 갭 포함 = 다음 날 종가 - t일 종가.

export interface RegimeStats {
  n: number;
  nextNiti: number;
  follow: number;
  followT: number;
  followHit: number; // 같은 방향으로 이어진 날의 비율
  move5: number;
}
export interface BacktestResult {
  from: string | null;
  to: string | null;
  n: number;
  all: RegimeStats;
  high: RegimeStats; // 추세 시기
  low: RegimeStats; // 횡보 시기
  nextNitiDiffT: number; // 추세 - 횡보, 웰치 t
  followDiffT: number;
  move5DiffT: number;
  persistence: number; // 오늘 NITI와 내일 NITI의 상관
  days: { date: string; high: boolean }[];
}

const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
function sd(a: number[]): number {
  if (a.length < 2) return NaN;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
}
const tStat = (a: number[]) => mean(a) / (sd(a) / Math.sqrt(a.length));
function welch(a: number[], b: number[]): number {
  const se = Math.sqrt(sd(a) ** 2 / a.length + sd(b) ** 2 / b.length);
  return (mean(a) - mean(b)) / se;
}
export function median(a: number[]): number {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function corr(x: number[], y: number[]): number {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
}

type Row = { nextNiti: number; follow: number | null; move5: number };
function stats(rows: Row[]): RegimeStats {
  const f = rows.map((r) => r.follow).filter((v): v is number => v !== null);
  return {
    n: rows.length,
    nextNiti: mean(rows.map((r) => r.nextNiti)),
    follow: mean(f),
    followT: tStat(f),
    followHit: f.length ? f.filter((v) => v > 0).length / f.length : NaN,
    move5: mean(rows.map((r) => r.move5)),
  };
}

export function runBacktest(
  points: NitiPoint[],
  bars: Bar[],
  opts: { gap: boolean; lookback?: number; minHistory?: number }
): BacktestResult {
  const lookback = opts.lookback ?? 250;
  const minHistory = opts.minHistory ?? 120;
  const open = new Map(bars.map((b) => [b.date, b.open]));
  const high: Row[] = [], low: Row[] = [], xs: number[] = [], ys: number[] = [];
  const days: { date: string; high: boolean }[] = [];

  for (let i = 0; i + 5 < points.length; i++) {
    const p = points[i], next = points[i + 1];
    if (p.value !== null && next.value !== null) {
      xs.push(p.value);
      ys.push(next.value);
    }
    if (p.ma === null || !p.atr || p.signed === null || next.value === null) continue;
    const hist = points.slice(Math.max(0, i - lookback), i).map((q) => q.ma).filter((v): v is number => v !== null);
    if (hist.length < minHistory) continue;
    const isHigh = p.ma >= median(hist);
    const o = open.get(next.time);
    const nextMove = opts.gap ? next.close - p.close : o === undefined ? null : next.close - o;
    const row: Row = {
      nextNiti: next.value,
      follow: nextMove === null || p.signed === 0 ? null : (Math.sign(p.signed) * nextMove) / p.atr,
      move5: Math.abs(points[i + 5].close - p.close) / p.atr,
    };
    (isHigh ? high : low).push(row);
    days.push({ date: p.time, high: isHigh });
  }
  const fol = (rows: Row[]) => rows.map((r) => r.follow).filter((v): v is number => v !== null);
  return {
    from: days[0]?.date ?? null,
    to: days.at(-1)?.date ?? null,
    n: days.length,
    all: stats([...high, ...low]),
    high: stats(high),
    low: stats(low),
    nextNitiDiffT: welch(high.map((r) => r.nextNiti), low.map((r) => r.nextNiti)),
    followDiffT: welch(fol(high), fol(low)),
    move5DiffT: welch(high.map((r) => r.move5), low.map((r) => r.move5)),
    persistence: corr(xs, ys),
    days,
  };
}
