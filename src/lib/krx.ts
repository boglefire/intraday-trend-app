// 파일: src/lib/krx.ts — 종목 하나의 몸통 시계열을 만듭니다 (이름은 예전 API 경로 /api/krx 때문에 그대로).
import { add, parse } from "date-fns";
import type { Bar } from "./bars";
import { computeNiti, windowFrom, MAIN_BASES, NITI_BASES, type NitiBasis, type NitiPoint } from "./niti";
import { analyze, type Analysis } from "./analysis";
import { computeRegime, rollAdjust, channelS1Forward, channelParts, tercile, REGIME_KEYS, REGIME_WARMUP_DAYS, type RegimeKey } from "./regime";
import { profileFor, type Terciles } from "./regimeRules";
import { runBacktest, type BacktestResult } from "./backtest";
import { loadRange } from "./yearCache";
import { volSize, weeklySizes, type VolSize } from "./volsize";
import { hasSonbal } from "./sonbal";
import { earlierStamps, onlyFinished, sessionStamp } from "./session";
import { findSymbol, firstYear, sourceLabel, JUDGE_INDEX, type SymbolSpec } from "./symbols";
import { FROM_FUTURE } from "./labels";
import { backfillLastYear, loadBackfillYear, currentBackfillVersion } from "./backfill";
import { loadDatagokrYear } from "./sources/datagokr";
import { loadYahooYear, loadYahooMonths } from "./sources/yahoo";
import { loadKisYear } from "./sources/kis";
import { loadVndirectYear } from "./sources/vndirect";
import { loadDatagokrIndexYear } from "./sources/datagokrIndex";
import { loadBinanceYear } from "./sources/binance";
import { loadUpbitYear } from "./sources/upbit";

export class SeriesError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "SeriesError";
  }
}

// 시장 국면(분석과 같은 지표): 값, 최근 250거래일 안 백분위, 3분위, 추세일 방향. 자료가 모자라거나 주말 봉이면 null.
// s1: 그날부터 다음 20일 5일 채널 돌파 손익 합(ATR) — 그날 뒤 자료로 만든 값이라 지난 기간 확인용으로만 씁니다.
// w: 그날 장이 끝났을 때의 변동성 비중(매주 마지막 거래일에 바뀜).
// sd: 그날 5일 채널 돌파 손익(ATR) — 그날까지의 자료로 만든 값이라 계좌 손익 곡선 흉내(전체 현황의 잔고 반영 참고)에 씁니다.
export type RegimeView = { v: Record<RegimeKey, number | null>; r: Record<RegimeKey, number | null>; t: Terciles; td: number; s1: number | null; sd: number | null; sl: number | null; ss: number | null; w: number | null };
export type SeriesPoint = NitiPoint & { rg: RegimeView | null };
export interface Series {
  points: SeriesPoint[];
  nitiMean: number | null;
  failedYears: number[];
  source: string;
  size?: VolSize | null; // 변동성에 맞춘 비중(지난주 마지막 거래일 기준)
}

const ATR_PERIOD = 20;

// 저장된 해를 고르는 열쇠. 출처 정의나 받는 방식을 바꾸면 LOADER_VERSION을 올려 옛 저장분을 쓰지 않게 합니다.
// v2: KIS를 40일씩 받도록 고침(v1은 최근 자료가 빠진 해가 저장됨).
// v3: 아직 끝나지 않은 하루의 봉을 빼고 저장(session.ts).
const LOADER_VERSION = "v3";
export function cacheKey(s: SymbolSpec): string {
  const { id, label: _label, group: _group, ...source } = s;
  // 저장된 시세 파일(bars.enc)이 바뀌면 캐시 이름도 바뀌어 끝난 해도 새로 읽습니다.
  return `${id}|${LOADER_VERSION}|${JSON.stringify(source)}|bf:${currentBackfillVersion()}`;
}

// 받는 순간의 시각으로 거릅니다. 저장된 뒤에 거르면 장중에 받아 둔 봉이 마감 뒤에 '끝난 봉'으로 통과합니다.
export async function loadYearFor(s: SymbolSpec, year: number, now: Date = new Date()): Promise<Bar[]> {
  return onlyFinished(s, await loadRawYear(s, year, now), now);
}

async function loadRawYear(s: SymbolSpec, year: number, now: Date): Promise<Bar[]> {
  // 파일에 저장된 마지막 해까지는 파일(bars.enc)에서, 그 뒤(올해)만 출처에서 받습니다.
  const last = backfillLastYear(s.id);
  if (last !== null && year <= last) {
    // 파일이 해 중간까지만 담긴 종목(금·구리·은)은 그 뒤 날짜만 출처에서 받아 잇습니다.
    const kept = loadBackfillYear(s.id, year), end = kept.at(-1)?.date ?? "";
    if (year < now.getFullYear() - 1 || end >= `${year}-12-29` || !hasSonbal()) return kept;
    return joinAfter(kept, await fetchYear(s, year, now, end));
  }
  return fetchYear(s, year, now);
}

// 파일에 일부라도 담긴 해의 봉(없으면 빈 배열). 최근 시세를 못 받을 때 씁니다.
function storedYear(s: SymbolSpec, year: number): Bar[] {
  try {
    const last = backfillLastYear(s.id);
    return last !== null && year <= last ? loadBackfillYear(s.id, year) : [];
  } catch {
    return []; // 파일을 열 수 없으면(키 없음 등) 저장분 없이 원래 실패를 그대로 알립니다
  }
}

export function joinAfter(kept: Bar[], live: Bar[]): Bar[] {
  const end = kept.at(-1)?.date ?? "";
  return [...kept, ...live.filter((b) => b.date > end)];
}

function fetchYear(s: SymbolSpec, year: number, now: Date, after = ""): Promise<Bar[]> {
  switch (s.source) {
    case "datagokr": return loadDatagokrYear(s, year);
    case "yahoo": return loadYahooYear(s, year);
    case "yahoo_months": return loadYahooMonths(s, year, now, after);
    case "kis": return loadKisYear(s, year);
    case "vndirect": return loadVndirectYear(s, year);
    case "datagokr_index": return loadDatagokrIndexYear(s, year);
    case "binance": return loadBinanceYear(s, year);
    case "upbit": return loadUpbitYear(s, year);
  }
}

type SeriesOpts = { cache?: (fn: () => Promise<Bar[]>) => () => Promise<Bar[]>; loadYear?: (s: SymbolSpec, y: number) => Promise<Bar[]>; gap?: boolean; basis?: NitiBasis };

export async function getSeries(id: string, startDateStr: string, endDateStr: string, maPeriod: number, opts: SeriesOpts = {}): Promise<Series> {
  const via = JUDGE_INDEX[id];
  if (!via) return ownSeries(id, startDateStr, endDateStr, maPeriod, opts);
  // 국내 데이 판단은 하루 안의 움직임(시가→종가)으로 하고 선물에서 검증했으므로 그 지표만 선물에서 가져옵니다.
  const [ix, fut] = await Promise.all([
    ownSeries(via, startDateStr, endDateStr, maPeriod, opts),
    profileFor(id).day ? ownSeries(id, startDateStr, endDateStr, maPeriod, opts) : null,
  ]);
  if (!fut) return ix;
  return {
    points: withIntraday(ix.points, fut.points), nitiMean: fut.nitiMean, size: ix.size,
    failedYears: Array.from(new Set([...ix.failedYears, ...fut.failedYears])).sort((a, b) => a - b),
    source: `${ix.source}, 데이 지표는 ${fut.source}`,
  };
}

// 여러 날에 걸친 지표(ADX·효율비·변동성)와 손익·종가는 지수, 하루 안의 지표와 몸통은 선물. 선물 봉이 없는 날의 하루 안 지표는 비웁니다.
export function withIntraday(ix: SeriesPoint[], fut: SeriesPoint[]): SeriesPoint[] {
  const by = new Map(fut.map((p) => [p.time, p]));
  return ix.map((p) => {
    const f = by.get(p.time);
    if (!p.rg) return { ...(f ?? p), close: p.close, rg: null };
    const mix = <T,>(a: Record<RegimeKey, T | null>, b?: Record<RegimeKey, T | null>) => ({ ...a, ...Object.fromEntries(FROM_FUTURE.map((k) => [k, b?.[k] ?? null])) }) as Record<RegimeKey, T | null>;
    const g = f?.rg;
    return { ...(f ?? p), close: p.close, rg: { ...p.rg, v: mix(p.rg.v, g?.v), r: mix(p.rg.r, g?.r), t: mix(p.rg.t, g?.t) as Terciles, td: g?.td ?? 0 } };
  });
}

async function ownSeries(id: string, startDateStr: string, endDateStr: string, maPeriod: number, opts: SeriesOpts): Promise<Series> {
  // 국면 지표는 ATR(250)과 250거래일 백분위가 필요해 약 2년을 더 받습니다.
  const { spec, bars, failedYears } = await getBars(id, startDateStr, endDateStr, maPeriod, { ...opts, extraTradingDays: REGIME_WARMUP_DAYS });
  const base = computeNiti(bars, ATR_PERIOD, maPeriod, { gap: opts.gap, basis: opts.basis });
  const prof = profileFor(id);
  const rb = prof.roll ? rollAdjust(bars).bars : bars;
  const reg = computeRegime(rb, { weekends: prof.weekends });
  const s1 = new Map<string, number | null>();
  const sdaily = new Map<string, (number | null)[]>();
  const wk = new Map<string, number | null>();
  let size: VolSize | null = null;
  {
    const kept = new Set(reg.map((r) => r.date));
    const seq = rb.filter((b) => kept.has(b.date));
    size = volSize(seq);
    weeklySizes(seq).forEach((v, i) => wk.set(seq[i].date, v));
    if (size && size.asOf === seq.at(-1)?.date) wk.set(size.asOf, size.w);
    channelS1Forward(seq).forEach((v, i) => s1.set(seq[i].date, v));
    const cp = channelParts(seq);
    seq.forEach((x, i) => sdaily.set(x.date, [cp.both[i], cp.long[i], cp.short[i]]));
  }
  const byDate = new Map(reg.map((r) => [r.date, r]));
  const all: SeriesPoint[] = base.map((p) => {
    const r = byDate.get(p.time);
    if (!r) return { ...p, rg: null };
    const v = Object.fromEntries(REGIME_KEYS.map((k) => [k, r[k]])) as Record<RegimeKey, number | null>;
    const t = Object.fromEntries(REGIME_KEYS.map((k) => [k, tercile(r.rank[k])])) as Terciles;
    return { ...p, rg: { v, r: r.rank, t, td: r.td, s1: s1.get(p.time) ?? null, sd: sdaily.get(p.time)?.[0] ?? null, sl: sdaily.get(p.time)?.[1] ?? null, ss: sdaily.get(p.time)?.[2] ?? null, w: wk.get(p.time) ?? null } };
  });
  const { points, nitiMean } = windowFrom(all, startDateStr);
  return { points, nitiMean, failedYears, source: sourceLabel(spec), size };
}

// 백테스트: 종목마다 쓸 수 있는 가장 이른 해(since)부터 오늘까지 한 종목, 계산 방식 세 가지를 한 번 받은 자료로. 날짜 목록은 뺍니다.
type Summary = Omit<BacktestResult, "days">;
// 백테스트·검증은 2001년부터의 자료만 씁니다(차트는 그 전 자료도 보여 줌).
// 2000년 전후 국내 선물·지수는 시장 구조(거래 시간, 호가 단위, 참여자)가 지금과 많이 달라서 뺍니다.
export const BACKTEST_FIRST_YEAR = 2001;
export const backtestStartYear = (s: SymbolSpec): number => Math.max(firstYear(s), BACKTEST_FIRST_YEAR);

export async function getBacktest(
  id: string,
  maPeriod: number,
  today: string,
  opts: { extra?: boolean } = {}
): Promise<Partial<Record<NitiBasis, Summary>> & { analysis: Analysis; bases: NitiBasis[]; source: string; failedYears: number[]; maPeriod: number }> {
  const s0 = findSymbol(id);
  // floorYear: 지표 준비 기간(ATR·MA)도 2001년 전 자료로 채우지 않습니다.
  const startYear = s0 ? backtestStartYear(s0) : 2020;
  const { spec, bars, failedYears } = await getBars(id, `${startYear}-01-01`, today, maPeriod, { floorYear: startYear });
  const one = (basis: NitiBasis): Summary => {
    const { days: _days, ...r } = runBacktest(computeNiti(bars, ATR_PERIOD, maPeriod, { basis }), bars, { gap: basis === "gap" });
    return r;
  };
  // 기본은 의미 있던 3가지만, extra면 7가지 모두 계산합니다.
  const bases = opts.extra ? [...NITI_BASES] : MAIN_BASES;
  const all = Object.fromEntries(bases.map((b) => [b, one(b)])) as Partial<Record<NitiBasis, Summary>>;
  return { ...all, analysis: analyze(bars, maPeriod, bases), bases, source: sourceLabel(spec), failedYears, maPeriod };
}

async function getBars(
  id: string,
  startDateStr: string,
  endDateStr: string,
  maPeriod: number,
  opts: { cache?: (fn: () => Promise<Bar[]>) => () => Promise<Bar[]>; loadYear?: (s: SymbolSpec, y: number) => Promise<Bar[]>; extraTradingDays?: number; floorYear?: number }
): Promise<{ spec: SymbolSpec; bars: Bar[]; failedYears: number[] }> {
  const spec = findSymbol(id);
  if (!spec) throw new SeriesError(400, `모르는 종목입니다: ${id}`);
  // 토큰이 없어도 저장된 해는 보여 줍니다. 모든 해를 못 받았을 때만 오류입니다.
  const direct =
    spec.source === "vndirect" ||
    ((spec.source === "datagokr" || spec.source === "datagokr_index") && Boolean(process.env.DATA_GO_KR_SERVICE_KEY?.trim()));

  const start = parse(startDateStr, "yyyy-MM-dd", new Date());
  const end = parse(endDateStr, "yyyy-MM-dd", new Date());
  // ATR(20일)과 몸통 크기가 시작일부터 채워지도록 그만큼의 영업일을 앞에서 더 받습니다(달력일 1.5배 + 15일).
  const warmupDays = Math.ceil((ATR_PERIOD + maPeriod + (opts.extraTradingDays ?? 0)) * 1.5) + 15;
  const fetchStart = add(start, { days: -warmupDays });

  const load = opts.loadYear ?? loadYearFor;
  // 쓸 수 있는 자료가 시작하는 해(symbols.ts의 since) 전은 받지 않습니다.
  const floor = Math.max(firstYear(spec), opts.floorYear ?? 0);
  const from = fetchStart.getFullYear() < floor ? new Date(floor, 0, 1) : fetchStart;
  const { bars, failedYears } = await loadRange(cacheKey(spec), from, end, (y) => load(spec, y), { cache: opts.cache, stamp: sessionStamp(spec), earlier: earlierStamps(spec), stored: (y) => storedYear(spec, y) });
  const yearsAsked = end.getFullYear() - from.getFullYear() + 1;
  if (failedYears.length === yearsAsked) {
    if (!direct && !hasSonbal()) {
      throw new SeriesError(503, "SONBAL_TOKEN(또는 SONBAL_URL)이 없어 이 종목의 시세를 받을 수 없습니다.");
    }
    throw new SeriesError(502, `시세를 받지 못했습니다 (${sourceLabel(spec)}).`);
  }
  return { spec, bars, failedYears };
}
