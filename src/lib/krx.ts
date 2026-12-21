// 파일: src/lib/krx.ts — 종목 하나의 NITI 시계열을 만듭니다 (이름은 예전 API 경로 /api/krx 때문에 그대로).
import { add, parse } from "date-fns";
import type { Bar } from "./bars";
import { computeNiti, windowFrom, MAIN_BASES, NITI_BASES, type NitiBasis, type NitiPoint } from "./niti";
import { analyze, type Analysis } from "./analysis";
import { annotate, REGIME_LOOKBACK, type Annotated } from "./annotate";
import { runBacktest, type BacktestResult } from "./backtest";
import { loadRange } from "./yearCache";
import { hasSonbal } from "./sonbal";
import { findSymbol, firstYear, sourceLabel, type SymbolSpec } from "./symbols";
import { BACKFILL_LAST_YEAR, loadBackfillYear, currentBackfillVersion } from "./backfill";
import { loadDatagokrYear } from "./sources/datagokr";
import { loadYahooYear } from "./sources/yahoo";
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

export interface Series {
  points: Annotated[];
  nitiMean: number | null;
  failedYears: number[];
  source: string;
}

const ATR_PERIOD = 20;

// 저장된 해를 고르는 열쇠. 출처 정의나 받는 방식을 바꾸면 LOADER_VERSION을 올려 옛 저장분을 쓰지 않게 합니다.
// v2: KIS를 40일씩 받도록 고침(v1은 최근 자료가 빠진 해가 저장됨).
const LOADER_VERSION = "v2";
export function cacheKey(s: SymbolSpec): string {
  const { id, label: _label, group: _group, ...source } = s;
  // 국내 선물·지수는 2020년 전 자료 파일(kr.enc)이 바뀌면 캐시 이름도 바뀝니다.
  const bf = s.source === "datagokr" || s.source === "datagokr_index" ? `|bf:${currentBackfillVersion()}` : "";
  return `${id}|${LOADER_VERSION}|${JSON.stringify(source)}${bf}`;
}

export function loadYearFor(s: SymbolSpec, year: number): Promise<Bar[]> {
  // 국내 선물·지수의 2020년 전은 받아 둔 자료(data.go.kr는 2020년부터만 있음).
  if ((s.source === "datagokr" || s.source === "datagokr_index") && year <= BACKFILL_LAST_YEAR) {
    return Promise.resolve(loadBackfillYear(s.id, year));
  }
  switch (s.source) {
    case "datagokr": return loadDatagokrYear(s, year);
    case "yahoo": return loadYahooYear(s, year);
    case "kis": return loadKisYear(s, year);
    case "vndirect": return loadVndirectYear(s, year);
    case "datagokr_index": return loadDatagokrIndexYear(s, year);
    case "binance": return loadBinanceYear(s, year);
    case "upbit": return loadUpbitYear(s, year);
  }
}

export async function getSeries(
  id: string,
  startDateStr: string,
  endDateStr: string,
  maPeriod: number,
  opts: { cache?: (fn: () => Promise<Bar[]>) => () => Promise<Bar[]>; loadYear?: (s: SymbolSpec, y: number) => Promise<Bar[]>; gap?: boolean; basis?: NitiBasis } = {}
): Promise<Series> {
  // 추세 시기(그 전 250거래일 MA와 비교)가 시작일부터 나오도록 그만큼 더 앞에서 받습니다.
  const { spec, bars, failedYears } = await getBars(id, startDateStr, endDateStr, maPeriod, { ...opts, extraTradingDays: REGIME_LOOKBACK });
  const all = annotate(computeNiti(bars, ATR_PERIOD, maPeriod, { gap: opts.gap, basis: opts.basis }), bars);
  const { points, nitiMean } = windowFrom(all, startDateStr);
  return { points, nitiMean, failedYears, source: sourceLabel(spec) };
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
  // ATR(20일)과 NITI MA가 시작일부터 채워지도록 그만큼의 영업일을 앞에서 더 받습니다(달력일 1.5배 + 15일).
  const warmupDays = Math.ceil((ATR_PERIOD + maPeriod + (opts.extraTradingDays ?? 0)) * 1.5) + 15;
  const fetchStart = add(start, { days: -warmupDays });

  const load = opts.loadYear ?? loadYearFor;
  // 쓸 수 있는 자료가 시작하는 해(symbols.ts의 since) 전은 받지 않습니다.
  const floor = Math.max(firstYear(spec), opts.floorYear ?? 0);
  const from = fetchStart.getFullYear() < floor ? new Date(floor, 0, 1) : fetchStart;
  const { bars, failedYears } = await loadRange(cacheKey(spec), from, end, (y) => load(spec, y), { cache: opts.cache });
  const yearsAsked = end.getFullYear() - from.getFullYear() + 1;
  if (failedYears.length === yearsAsked) {
    if (!direct && !hasSonbal()) {
      throw new SeriesError(503, "SONBAL_TOKEN(또는 SONBAL_URL)이 없어 이 종목의 시세를 받을 수 없습니다.");
    }
    throw new SeriesError(502, `시세를 받지 못했습니다 (${sourceLabel(spec)}).`);
  }
  return { spec, bars, failedYears };
}

// 화면이 쓰는 한 점: 시계열 점에 평균선 값을 붙인 것.
export type NitiData = Annotated & { nitiMean: number | null };
