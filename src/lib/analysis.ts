import type { Bar } from "./bars";
import { computeNiti, NITI_BASES, type NitiBasis } from "./niti";
import { corr, median } from "./backtest";

// 백테스트 페이지의 '추가 분석'. 종목 하나의 일봉으로 칸(cell)마다 합계를 내고, 페이지가 종목들을 합칩니다.
// 값은 모두 "정한 방향으로 H거래일 뒤까지 종가가 움직인 거리 ÷ 그날 ATR"에서 그 종목의 평균 이동(기울기)을 뺀
// 초과 이동입니다. 기울기는 종목마다, 앞·뒤 기간(SPLIT_DATE 기준)마다 따로 구합니다. 2020~2026처럼 대부분 오른 기간에는
// '오른다'는 신호가 기울기만으로도 맞기 때문입니다. 한 칸 안에서는 H일씩 겹치지 않게 뽑습니다.
// 분위·삼분위 경계는 종목 전체 기간으로 정합니다(경계값만 미래를 봄, 방향 판단은 그날까지의 자료).
export type Cell = { n: number; s: number; ss: number };
export type Analysis = { cells: Record<string, Cell>; corr: Record<string, number | null> };

// 2020 이전 = 이번 분석(2020~2026)에 쓰지 않은 기간(표본 밖), 2020 이후 = 분석 기간.
export const SPLIT_DATE = "2020-01-01";
const LOOKBACK = 250;
const MIN_HISTORY = 120;

export function efficiencyRatio(closes: number[], i: number, len: number): number | null {
  if (i < len) return null;
  let path = 0;
  for (let j = i - len + 1; j <= i; j++) path += Math.abs(closes[j] - closes[j - 1]);
  return path > 0 ? Math.abs(closes[i] - closes[i - len]) / path : null;
}

export const combine = (cells: Cell[]): Cell =>
  cells.reduce((a, c) => ({ n: a.n + c.n, s: a.s + c.s, ss: a.ss + c.ss }), { n: 0, s: 0, ss: 0 });

export function cellT(c: Cell): number {
  if (c.n < 3) return NaN;
  const mean = c.s / c.n;
  const v = (c.ss - c.n * mean * mean) / (c.n - 1);
  return v > 1e-18 ? mean / Math.sqrt(v / c.n) : NaN;
}

// 그날의 기준값: 그 전 250거래일 값만으로 구한 분위수(미래를 보지 않음). 120개 미만이면 NaN.
export function pastQuantile(vals: (number | null)[], i: number, p: number): number {
  const s = vals.slice(Math.max(0, i - 250), i).filter((v): v is number => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
  return s.length < 120 ? NaN : s[Math.floor(p * (s.length - 1))];
}

export function analyze(bars: Bar[], maPeriod: number, bases: readonly NitiBasis[] = NITI_BASES): Analysis {
  const pts = computeNiti(bars, 20, maPeriod, { basis: "original" });
  const byDate = new Map(bars.map((b) => [b.date, b]));
  const rows = pts
    .map((p) => ({ p, b: byDate.get(p.time)! }))
    .filter((r) => r.b && r.p.atr && r.p.signed !== null)
    .map(({ p, b }) => {
      const range = b.high - b.low;
      const body = b.close - b.open;
      const o = range > 0 ? (b.open - b.low) / range : NaN;
      const c = range > 0 ? (b.close - b.low) / range : NaN;
      return {
        t: p.time, c: b.close, atr: p.atr as number, orig: p.signed as number, ma: p.ma,
        dir: Math.sign(body), br: range > 0 ? Math.abs(body) / range : NaN, range,
        td: o <= 0.2 && c >= 0.8 ? 1 : o >= 0.8 && c <= 0.2 ? -1 : 0,
      };
    });
  const closes = rows.map((r) => r.c);
  const reg: (boolean | null)[] = rows.map((r, i) => {
    if (r.ma === null) return null;
    const hist = rows.slice(Math.max(0, i - LOOKBACK), i).map((q) => q.ma).filter((v): v is number => v !== null);
    return hist.length < MIN_HISTORY ? null : r.ma >= median(hist);
  });
  const er = rows.map((_, i) => efficiencyRatio(closes, i, 20));
  // 계산 방식마다 같은 기준(그날 MA가 그 전 250일 MA 중앙값 이상)으로 높은/낮은 시기를 정합니다.
  const regimeOf = (basis: NitiBasis): (boolean | null)[] => {
    const ma = new Map(computeNiti(bars, 20, maPeriod, { basis }).map((p) => [p.time, p.ma]));
    const m = rows.map((r) => ma.get(r.t) ?? null);
    return m.map((v, i) => {
      if (v === null) return null;
      const hist = m.slice(Math.max(0, i - LOOKBACK), i).filter((x): x is number => x !== null);
      return hist.length < MIN_HISTORY ? null : v >= median(hist);
    });
  };
  const regimes = Object.fromEntries(bases.map((b) => [b, b === "original" ? reg : regimeOf(b)])) as Partial<Record<NitiBasis, (boolean | null)[]>>;
  // 효율비 상·하위 1/3과 몸통 비율 5단계 경계는 그날까지의 250거래일로 정합니다(2026-12-21 전에는 종목 전체 기간으로 정해 미래가 섞였음).
  const brs = rows.map((r) => r.br);

  // 기울기: 종목·기간(앞/뒤)·H마다 모든 날의 평균 이동(ATR 단위)
  const drift: Record<string, number> = {};
  for (const H of [1, 5, 20]) {
    for (const half of ["a", "b"]) {
      let s = 0, n = 0;
      for (let i = 0; i + H < rows.length; i++) {
        if ((rows[i].t < SPLIT_DATE ? "a" : "b") !== half) continue;
        s += (rows[i + H].c - rows[i].c) / rows[i].atr; n++;
      }
      drift[`${H}${half}`] = n ? s / n : 0;
    }
  }
  const cells: Record<string, Cell> = {};
  const last: Record<string, number> = {};
  const add = (key: string, i: number, H: number, d: number) => {
    if (!d || i + H >= rows.length || i - (last[key] ?? -1e9) < H) return;
    last[key] = i;
    const half = rows[i].t < SPLIT_DATE ? "a" : "b";
    const v = d * ((rows[i + H].c - rows[i].c) / rows[i].atr - drift[`${H}${half}`]);
    const c = (cells[key] ??= { n: 0, s: 0, ss: 0 });
    c.n++; c.s += v; c.ss += v * v;
  };
  for (let i = 20; i < rows.length; i++) {
    const r = rows[i];
    const half = r.t < SPLIT_DATE ? "a" : "b";
    const mom = Math.sign(r.c - rows[i - 20].c);
    const e = er[i];
    const erHi = pastQuantile(er, i, 2 / 3), erLo = pastQuantile(er, i, 1 / 3);
    const brQ = [0.2, 0.4, 0.6, 0.8].map((p) => pastQuantile(brs, i, p));
    if (Number.isFinite(r.br) && brQ.every(Number.isFinite)) {
      const q = brQ.filter((x) => r.br > x).length + 1; // 1..5
      add(`clean_q${q}_h5`, i, 5, r.dir);
      if (q >= 4) add(`clean_top_h5_${half}`, i, 5, r.dir);
    }
    for (const H of [1, 5, 20]) add(`td_yes_h${H}`, i, H, r.td);
    add("td_no_h20", i, 20, r.td ? 0 : r.dir);
    add(`td_yes_h20_${half}`, i, 20, r.td);
    for (const H of [5, 20]) {
      add(`mom_all_h${H}`, i, H, mom);
      if (reg[i] === true) add(`mom_reg_h${H}`, i, H, mom);
      if (reg[i] === false) add(`mom_flat_h${H}`, i, H, mom);
      if (e !== null && e >= erHi) add(`mom_erhi_h${H}`, i, H, mom);
      if (e !== null && e < erLo) add(`mom_erlo_h${H}`, i, H, mom);
    }
    add(`mom_all_h20_${half}`, i, 20, mom);
    for (const b of bases) {
      const g = regimes[b]![i];
      if (g === null) continue;
      for (const H of [5, 20]) add(`mom_${b}_${g ? "hi" : "lo"}_h${H}`, i, H, mom);
      if (g) add(`mom_${b}_hi_h20_${half}`, i, 20, mom);
      if (g && e !== null && e >= erHi) add(`mom_${b}_hi_erhi_h20`, i, 20, mom);
    }
    if (reg[i] === true) add(`mom_reg_h20_${half}`, i, 20, mom);
  }

  // 변동성 예측: 20일 평균값과 다음 5일 평균 (고가-저가)÷오늘 ATR의 상관
  const series: Record<string, (r: (typeof rows)[number]) => number> = {
    vol_niti: (r) => Math.abs(r.orig),
    vol_clean: (r) => (Number.isFinite(r.br) ? Math.abs(r.orig) * r.br : NaN),
    vol_body: (r) => r.br,
    vol_range: (r) => r.range / r.atr,
  };
  const corrOut: Record<string, number | null> = {};
  for (const [k, f] of Object.entries(series)) {
    const xs: number[] = [], ys: number[] = [];
    for (let i = 19; i + 5 < rows.length; i += 5) {
      const w = rows.slice(i - 19, i + 1).map(f).filter(Number.isFinite);
      if (w.length < 15) continue;
      xs.push(w.reduce((a, b) => a + b, 0) / w.length);
      ys.push(rows.slice(i + 1, i + 6).reduce((a, q) => a + q.range, 0) / 5 / rows[i].atr);
    }
    const c = xs.length > 30 ? corr(xs, ys) : NaN;
    corrOut[k] = Number.isFinite(c) ? c : null;
  }
  return { cells, corr: corrOut };
}
