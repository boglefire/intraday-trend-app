// 파일: src/app/page.tsx (최종 수정본)

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import RangeBar from "@/app/components/RangeBar";
import { format, sub, startOfDay } from "date-fns";
import type { NitiData, Series } from "@/lib/krx";
import { SYMBOLS, findSymbol, firstYear, EARLIEST_YEAR, type Group } from "@/lib/symbols";
import { PRESETS, DEFAULT_PRESET, type NitiMode, type Preset } from "@/lib/presets";
import type { NitiBasis } from "@/lib/niti";

const BASIS_LABEL: Record<NitiBasis, string> = {
  original: "NITI",
  intraday: "장중 NITI",
  gap: "갭 포함 NITI",
  body: "몸통비 NITI",
  clean: "깔끔 NITI",
  wick: "꼬리 차감 NITI",
  trendday: "추세일 NITI",
};
// 장중 NITI·갭 포함 NITI는 추가 옵션입니다. 2020-01~2026-12 36종목 백테스트(/backtest)에서 장중 NITI는 NITI와 거의 같고
// 갭 포함 NITI는 추세 지속 신호가 더 약해, 기본 화면은 NITI만 보여 줍니다. 켜 두면 차트마다 계산 방식을 고를 수 있습니다.
const SHOW_BASIS_KEY = "intraday.showBasis.v1";
const SHOW_BARS_KEY = "intraday.showBars.v1";
// 검증(2026-12-21, 36종목)에서 의미가 있던 방식: NITI(추세 추종 필터로 가장 잘 가름), 추세일 NITI(그날 신호로 가장 안정),
// 갭 포함 NITI(효율비와 겹칠 때 가장 좋음, 다만 뒤 기간에 약해짐). 나머지는 '더 보기'로 둡니다:
// 장중 NITI(NITI와 거의 같음), 깔끔 NITI(NITI와 시기 판단 91% 같음), 몸통비 NITI(지속성·예측력 없음), 꼬리 차감 NITI(필터 차이 작음).
const MAIN_BASES: NitiBasis[] = ["original", "trendday", "gap"];
const MORE_BASES: NitiBasis[] = ["intraday", "clean", "body", "wick"];
import dynamic from "next/dynamic";

// --- 아이콘 컴포넌트 ---
const PlusIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="12" x2="12" y1="5" y2="19" />
    <line x1="5" x2="19" y1="12" y2="12" />
  </svg>
);
const TrashIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" x2="10" y1="11" y2="17" />
    <line x1="14" x2="14" y1="11" y2="17" />
  </svg>
);
const InfoIcon = ({ className }: { className?: string }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" x2="12" y1="16" y2="12" />
    <line x1="12" x2="12.01" y1="8" y2="8" />
  </svg>
);

// --- 차트 컴포넌트 동적 로딩 ---
const NitiChart = dynamic(() => import("@/app/components/NitiChart"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-[460px] text-muted-foreground">
      차트 불러오는 중…
    </div>
  ),
});

// --- 타입 및 상수 정의 ---
type ChartConfig = {
  id: number;
  asset: string;
  maPeriod: number;
  nitiMode: NitiMode;
  basis: NitiBasis;
  data: NitiData[];
  loading: boolean;
  error: string | null;
  source?: string;
  failedYears?: number[];
};
const GROUPS: Group[] = ["국내 선물", "해외 선물", "지수", "코인"];
// 고른 차트 목록을 이 브라우저에 기억해 다음에 열 때 그대로 보여 줍니다.
const SAVED_KEY = "intraday.charts.v1";
type SavedChart = { asset: string; maPeriod: number; nitiMode: NitiMode; basis?: NitiBasis; gap?: boolean };

let nextChartId = 1;
function toCharts(list: { asset: string; maPeriod?: number; nitiMode?: NitiMode; basis?: NitiBasis; gap?: boolean }[]): ChartConfig[] {
  return list
    .filter((c) => findSymbol(c.asset))
    .map((c) => ({
      id: nextChartId++,
      asset: c.asset,
      maPeriod: c.maPeriod ?? 20,
      nitiMode: c.nitiMode ?? "signed",
      basis: c.basis ?? (c.gap ? "gap" : "original"), // gap: 예전에 저장된 목록
      data: [],
      loading: true,
      error: null,
    }));
}
function loadSaved(): ChartConfig[] | null {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    const list = raw ? (JSON.parse(raw) as SavedChart[]) : null;
    const charts = Array.isArray(list) ? toCharts(list) : [];
    return charts.length ? charts : null;
  } catch {
    return null;
  }
}
const QUICK_DATES = ["3M", "6M", "1Y", "2Y", "5Y", "MAX"] as const;

// ======================== 메인 페이지 컴포넌트 ========================
// 차트 아래 한 줄: 보이는 기간에서 '따라가기 좋았던 조합'(초록) 날과 나머지 날 각각,
// 그날 20일 방향대로 따라갔을 때 20일 뒤 결과(그 기간 평균 이동을 뺀 값, ATR 단위)의 평균.
// 날짜가 겹치게 세므로 t값은 내지 않고 날 수만 보여 줍니다.
function EdgeLine({ data }: { data: NitiData[] }) {
  const H = 20;
  const moves: number[] = [];
  for (let i = 0; i + H < data.length; i++) if (data[i].atr) moves.push((data[i + H].close - data[i].close) / data[i].atr!);
  if (moves.length < 10) return null;
  const drift = moves.reduce((a, b) => a + b, 0) / moves.length;
  const g: Record<"hi" | "rest", number[]> = { hi: [], rest: [] };
  let greenDays = 0;
  for (let i = 0; i < data.length; i++) {
    const d = data[i];
    const lvl = d.regime === null || d.erLevel == null ? null : d.regime && d.erLevel === "high" ? 2 : 1;
    if (lvl === 2) greenDays++;
    if (i + H >= data.length || !d.atr || (d.mom !== 1 && d.mom !== -1) || lvl === null) continue;
    g[lvl === 2 ? "hi" : "rest"].push(d.mom * ((data[i + H].close - d.close) / d.atr - drift));
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const f = (v: number | null) => (v === null ? "–" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}`);
  const hi = avg(g.hi), rest = avg(g.rest);
  return (
    <p className="text-[11px] text-muted-foreground px-2 mt-2">
      이 기간 이 종목: 초록 {greenDays}일 · 20일 방향대로 따라갔을 때 20일 뒤 평균(기울기 {f(drift)} ATR 뺀 값){" "}
      초록 <b className={hi !== null && hi > 0 ? "text-emerald-700" : ""}>{f(hi)}</b> ({g.hi.length}일) vs 나머지 <b>{f(rest)}</b> ({g.rest.length}일) ATR
      {g.hi.length < 40 && <span> · 표본이 적어 우연일 수 있음</span>}
    </p>
  );
}

const SERIES_VERSION = "4";

// 차트 위 범례 견본
function Swatch({ kind, color, children }: { kind: "box" | "line" | "dash"; color: string; children: React.ReactNode }) {
  const mark =
    kind === "box" ? <span className="inline-block w-3 h-3 rounded-sm" style={{ background: color }} />
    : <span className="inline-block w-4" style={{ borderTop: `2px ${kind === "dash" ? "dashed" : "solid"} ${color}` }} />;
  return <span className="inline-flex items-center gap-1.5">{mark}{children}</span>;
}

// 차트 위 '지금 상태' 줄: 마지막 날 기준 국면, 효율비 수준, 20일 방향, 최근 추세일, 그리고 검증 결과에 따른 한 줄 판단.
// 판단 기준(지표 검증, 기울기 뺀 값): 추세 시기 + 효율비 상위 1/3일 때 20일 모멘텀이 가장 잘 맞았고(+0.44 ATR),
// 횡보 시기에는 모멘텀 효과가 거의 없었습니다. 추세일은 그 뒤 5~20일 같은 방향으로 이어지는 경향이 있었습니다.
function StatusBar({ data }: { data: NitiData[] }) {
  const last = data[data.length - 1];
  let streak = 0;
  for (let i = data.length - 1; i >= 0 && data[i].regime === last.regime && last.regime !== null; i--) streak++;
  const tdIdx = (() => { for (let i = data.length - 1; i >= 0; i--) if (data[i].td) return i; return -1; })();
  const td = tdIdx >= 0 ? data[tdIdx] : null;
  const erLevel = last.erLevel ?? null;
  const tdRecent = td !== null && data.length - 1 - tdIdx < 20;
  const dir = last.mom === 1 || last.mom === -1 ? last.mom : 0;
  const checks = [
    { ok: last.regime === true, label: "추세 시기" },
    { ok: erLevel === "high", label: "효율비 높음" },
    { ok: dir !== 0, label: "20일 방향 있음" },
    { ok: tdRecent && dir !== 0 && td!.td === dir, label: "최근 20일 안 추세일이 같은 방향" },
  ];
  const n = checks.filter((c) => c.ok).length;
  const arrow = dir > 0 ? <span className="text-red-500">▲상승</span> : dir < 0 ? <span className="text-blue-500">▼하락</span> : <span>–</span>;
  let verdict: { text: string; cls: string };
  if (last.regime === null || erLevel === null) verdict = { text: "판단할 자료가 아직 모자랍니다", cls: "bg-muted text-muted-foreground" };
  else if (last.regime && erLevel === "high" && dir !== 0) verdict = { text: "20일 흐름을 따라가기 좋았던 조합", cls: "border-emerald-300 bg-emerald-50 text-emerald-800" };
  else if (last.regime || erLevel === "high") verdict = { text: "추세 근거 일부만 있음", cls: "border-amber-300 bg-amber-50 text-amber-800" };
  else if (erLevel === "low") verdict = { text: "횡보·출렁임 — 방향 판단을 쉬는 구간", cls: "bg-muted text-muted-foreground" };
  else verdict = { text: "뚜렷한 추세 근거 없음", cls: "bg-muted text-muted-foreground" };
  const chip = "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5";
  const lv = erLevel === "high" ? "높음" : erLevel === "mid" ? "보통" : erLevel === "low" ? "낮음" : "–";
  return (
    <div className="mb-2 space-y-1.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${chip} font-semibold ${verdict.cls}`} title={checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.label}`).join("\n")}>
          {verdict.text} · 점검 {n}/4
        </span>
        <span className="text-muted-foreground">{last.time} 기준 · 과거 통계일 뿐 매매 권유가 아닙니다</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {last.regime === null ? (
          <span className={`${chip} text-muted-foreground`}>국면 판단 전</span>
        ) : last.regime ? (
          <span className={`${chip} border-amber-300 bg-amber-50 text-amber-800`}>✓ 추세 시기 · {streak}일째</span>
        ) : (
          <span className={`${chip} text-muted-foreground`}>✗ 횡보 시기 · {streak}일째</span>
        )}
        {last.er !== null && (
          <span className={`${chip} ${erLevel === "high" ? "border-teal-300 bg-teal-50 text-teal-800" : ""}`} title="그날 효율비가 그 전 250거래일 중 상위 1/3이면 높음, 하위 1/3이면 낮음">
            {erLevel === "high" ? "✓" : "✗"} 효율비 <b className="tabular-nums">{last.er.toFixed(2)}</b> {lv}
            <span className="inline-block w-10 h-1.5 rounded bg-muted overflow-hidden"><span className="block h-full bg-teal-600" style={{ width: `${Math.round(last.er * 100)}%` }} /></span>
          </span>
        )}
        <span className={chip}>{dir !== 0 ? "✓" : "✗"} 20일 방향 <b>{arrow}</b></span>
        {td ? (
          <span className={chip} title="최근 20거래일 안에 있고 20일 방향과 같으면 ✓">
            {checks[3].ok ? "✓" : "✗"} 최근 추세일 <b>{td.time.slice(5)}</b> {td.td > 0 ? <span className="text-red-500">▲</span> : <span className="text-blue-500">▼</span>}
            {!tdRecent && <span className="text-muted-foreground">(20일 넘음)</span>}
          </span>
        ) : (
          <span className={`${chip} text-muted-foreground`}>✗ 추세일 없음</span>
        )}
        {last.ma !== null && <span className={`${chip} text-muted-foreground`}>NITI MA <b className="tabular-nums">{last.ma.toFixed(2)}</b></span>}
      </div>
    </div>
  );
}

export default function Home() {
  const [startDate, setStartDate] = useState(
    format(sub(new Date(), { years: 1 }), "yyyy-MM-dd")
  );
  const [endDate, setEndDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [charts, setCharts] = useState<ChartConfig[]>([]);
  const [showBasis, setShowBasis] = useState(false);
  useEffect(() => {
    try { setShowBasis(localStorage.getItem(SHOW_BASIS_KEY) === "1"); } catch {}
  }, []);
  const toggleShowBasis = (on: boolean) => {
    setShowBasis(on);
    try { localStorage.setItem(SHOW_BASIS_KEY, on ? "1" : "0"); } catch {}
  };
  // 일일 NITI 막대: 다음 날 방향을 맞히지 못해(검증 48~50%) 기본으로 숨깁니다. 켜면 차트 아래 패널에 그립니다.
  const [showBars, setShowBars] = useState(false);
  useEffect(() => {
    try { setShowBars(localStorage.getItem(SHOW_BARS_KEY) === "1"); } catch {}
  }, []);
  const toggleShowBars = (on: boolean) => {
    setShowBars(on);
    try { localStorage.setItem(SHOW_BARS_KEY, on ? "1" : "0"); } catch {}
  };
  const initialLoadDone = useRef(false);
  // 차트마다 진행 중인 요청: 새 요청이 오면 이전 것을 취소해 늦게 온 옛 결과가 덮어쓰지 않게 합니다.
  const inFlight = useRef(new Map<number, AbortController>());

  // --- 데이터 요청 함수 ---
  const fetchChartData = useCallback(
    async (chartConfig: ChartConfig, start: string, end: string) => {
      inFlight.current.get(chartConfig.id)?.abort();
      const controller = new AbortController();
      inFlight.current.set(chartConfig.id, controller);
      setCharts((prev) =>
        prev.map((c) =>
          c.id === chartConfig.id ? { ...c, loading: true, error: null } : c
        )
      );
      try {
        const query = new URLSearchParams({
          asset: chartConfig.asset,
          startDate: start,
          endDate: end,
          maPeriod: String(chartConfig.maPeriod),
        });
        if (chartConfig.basis !== "original") query.set("basis", chartConfig.basis);
        query.set("v", SERIES_VERSION); // 응답 모양이 바뀌면 올려서 브라우저·CDN에 남은 옛 응답을 쓰지 않게 합니다
        const response = await fetch(`/api/krx?${query}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          const err = await response.json();
          throw new Error(err.details || "Failed to fetch data");
        }
        const result: Series = await response.json();
        const data: NitiData[] = result.points.map((p) => ({ ...p, nitiMean: result.nitiMean }));
        setCharts((prev) =>
          prev.map((c) =>
            c.id === chartConfig.id
              ? { ...c, data, loading: false, source: result.source, failedYears: result.failedYears }
              : c
          )
        );
      } catch (err: any) {
        if (controller.signal.aborted) return; // 더 새 요청이 대신합니다
        setCharts((prev) =>
          prev.map((c) =>
            c.id === chartConfig.id
              ? { ...c, error: err.message, loading: false, data: [] }
              : c
          )
        );
      }
    },
    []
  );

  // --- 기간 변경 시 모든 차트 데이터 다시 가져오기 ---
  // 날짜를 고치는 동안 매번 요청하지 않도록 잠깐(0.4초) 멈춘 뒤 요청합니다.
  useEffect(() => {
    if (!initialLoadDone.current) return;
    const timer = setTimeout(
      () => charts.forEach((chart) => fetchChartData(chart, startDate, endDate)),
      400
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  // --- 차트 개별 설정 변경 시 해당 차트만 데이터 다시 가져오기 ---
  const handleChartConfigChange = (
    id: number,
    newConfig: Partial<Pick<ChartConfig, "asset" | "maPeriod">>
  ) => {
    const chartToUpdate = charts.find((c) => c.id === id);
    if (chartToUpdate) {
      const updatedChart = { ...chartToUpdate, ...newConfig };
      setCharts((prev) => prev.map((c) => (c.id === id ? updatedChart : c)));
      fetchChartData(updatedChart, startDate, endDate);
    }
  };

  // --- 차트 추가/제거 ---
  const addChart = () => {
    const [newChart] = toCharts([{ asset: charts.at(-1)?.asset ?? "코스피200" }]);
    setCharts((prev) => [...prev, newChart]);
    fetchChartData(newChart, startDate, endDate);
  };
  // 기본 세트: 지금 차트를 세트의 차트로 바꿉니다.
  const applyPreset = (preset: Preset) => {
    inFlight.current.forEach((c) => c.abort());
    inFlight.current.clear();
    const next = toCharts(preset.charts);
    setCharts(next);
    next.forEach((c) => fetchChartData(c, startDate, endDate));
  };
  const setBasis = (chart: ChartConfig, basis: NitiBasis) => {
    const updated = { ...chart, basis };
    setCharts((prev) => prev.map((c) => (c.id === chart.id ? updated : c)));
    fetchChartData(updated, startDate, endDate);
  };
  const setNitiMode = (id: number, nitiMode: NitiMode) =>
    setCharts((prev) => prev.map((c) => (c.id === id ? { ...c, nitiMode } : c)));
  const removeChart = (id: number) => {
    inFlight.current.get(id)?.abort();
    inFlight.current.delete(id);
    setCharts((prev) => prev.filter((c) => c.id !== id));
  };

  // 지금 차트들의 자료가 시작하는 가장 이른 해(종목마다 다름, symbols.ts의 since)
  const earliestOfCharts = () => {
    const ys = charts.map((c) => findSymbol(c.asset)).filter(Boolean).map((s) => firstYear(s!));
    return ys.length ? Math.min(...ys) : EARLIEST_YEAR;
  };
  // --- 기간 간편 선택 ---
  const quickStart = (period: (typeof QUICK_DATES)[number]) => {
    const end = startOfDay(new Date());
    const start =
      period === "3M" ? sub(end, { months: 3 }) : period === "6M" ? sub(end, { months: 6 }) : period === "1Y" ? sub(end, { years: 1 })
      : period === "2Y" ? sub(end, { years: 2 }) : period === "5Y" ? sub(end, { years: 5 }) : new Date(`${earliestOfCharts()}-01-01`);
    return format(start, "yyyy-MM-dd");
  };
  const handleQuickDateSelect = (period: (typeof QUICK_DATES)[number]) => {
    const end = startOfDay(new Date());
    let start;
    if (period === "3M") start = sub(end, { months: 3 });
    else if (period === "6M") start = sub(end, { months: 6 });
    else if (period === "1Y") start = sub(end, { years: 1 });
    else if (period === "2Y") start = sub(end, { years: 2 });
    else if (period === "5Y") start = sub(end, { years: 5 });
    else start = new Date(`${earliestOfCharts()}-01-01`); // 지금 차트들 가운데 가장 이른 자료 시작
    setStartDate(format(start, "yyyy-MM-dd"));
    setEndDate(format(end, "yyyy-MM-dd"));
  };

  // --- 최초 로딩 시 기본 차트 설정 ---
  useEffect(() => {
    if (!initialLoadDone.current) {
      const initialCharts =
        loadSaved() ?? toCharts(PRESETS.find((p) => p.name === DEFAULT_PRESET)!.charts);
      setCharts(initialCharts);
      const oneYearAgo = format(sub(new Date(), { years: 1 }), "yyyy-MM-dd");
      const today = format(new Date(), "yyyy-MM-dd");
      initialCharts.forEach((chart) =>
        fetchChartData(chart, oneYearAgo, today)
      );
      initialLoadDone.current = true;
    }
  }, [fetchChartData]);

  useEffect(() => {
    if (!initialLoadDone.current) return;
    const saved: SavedChart[] = charts.map(({ asset, maPeriod, nitiMode, basis }) => ({ asset, maPeriod, nitiMode, basis }));
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    } catch {
      /* 저장 공간을 못 쓰면 기억만 안 합니다 */
    }
  }, [charts]);

  // ======================== JSX 렌더링 시작 ========================
  return (
    // ★★★ 모바일에서는 세로, 데스크탑에서는 가로로 배치 ★★★
    <div className="flex flex-col md:flex-row min-h-screen bg-secondary">
      {/* --- 사이드바 (컨트롤 패널) --- */}
      <aside className="w-full md:w-[380px] flex-shrink-0 border-b md:border-b-0 md:border-r border-border bg-background p-6 flex flex-col gap-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tighter text-primary">
            추세 국면 분석
          </h1>
          <a href="/backtest" className="text-xs text-primary underline underline-offset-2">
            지표 검증 보기 (백테스트·추가 분석) →
          </a>
          <p className="text-muted-foreground mt-2 text-sm">
            국내·해외 선물, 지수, 코인의 추세 국면을 NITI·효율비·추세일로 봅니다.
          </p>
        </div>

        <div className="border-t border-border pt-6">
          <h2 className="text-lg font-semibold mb-4">기간 설정</h2>
          <div className="space-y-4">
            <RangeBar
              min={`${EARLIEST_YEAR}-01-01`}
              max={format(new Date(), "yyyy-MM-dd")}
              start={startDate}
              end={endDate}
              onCommit={(s, e) => { setStartDate(s); setEndDate(e); }}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="start-date"
                  className="text-sm font-medium text-muted-foreground"
                >
                  시작일
                </label>
                <input
                  type="date"
                  id="start-date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="end-date"
                  className="text-sm font-medium text-muted-foreground"
                >
                  종료일
                </label>
                <input
                  type="date"
                  id="end-date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full mt-1"
                />
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-muted rounded-md">
              {QUICK_DATES.map((p) => (
                <button
                  key={p}
                  onClick={() => handleQuickDateSelect(p)}
                  className="flex-1 px-2 py-1 text-sm rounded-sm bg-background data-[active=true]:bg-primary data-[active=true]:text-primary-foreground hover:bg-muted"
                  data-active={quickStart(p) === startDate && endDate === format(new Date(), "yyyy-MM-dd")}
                >
                  {p === "MAX" ? "전체" : p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-border pt-6 flex-1 flex flex-col gap-4">
          <h2 className="text-lg font-semibold">차트 목록</h2>
          <div>
            <label htmlFor="preset" className="text-xs font-medium text-muted-foreground">
              기본 세트 (고르면 지금 차트를 바꿉니다)
            </label>
            <select
              id="preset"
              value=""
              onChange={(e) => {
                const p = PRESETS.find((x) => x.name === e.target.value);
                if (p) applyPreset(p);
              }}
              className="h-9 w-full mt-1 text-sm"
            >
              <option value="">세트 불러오기…</option>
              {PRESETS.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.charts.length}) · {p.note}
                </option>
              ))}
            </select>
          </div>
          <div className="text-xs">
            <label className="flex items-center gap-2 cursor-pointer select-none font-medium">
              <input type="checkbox" checked={showBasis} onChange={(e) => toggleShowBasis(e.target.checked)} />
              추가 옵션: NITI 계산 방식 고르기 (추세일 NITI·갭 포함 NITI, 더 보기)
            </label>
            <details className="mt-1">
              <summary className="cursor-pointer select-none text-muted-foreground">왜 이렇게 나눴나요?</summary>
              <p className="mt-1 text-muted-foreground leading-snug">기본은 NITI입니다. 2020-01~2026-12 36종목 검증에서 NITI가 추세 추종 필터로 가장 잘 갈랐고, 추세일 NITI는 그날 신호로 두 기간 모두 가장 안정적이었으며, 갭 포함 NITI는 효율비와 함께 쓸 때 가장 좋았습니다(다만 뒤 기간에 약해짐). 장중 NITI·깔끔 NITI·몸통비 NITI·꼬리 차감 NITI는 NITI와 같은 정보이거나 의미가 적어 &apos;더 보기&apos;에 두었습니다.</p>
            </details>
          </div>
          <div className="space-y-4">
            {charts.map((chart) => (
              <div key={chart.id} className="p-3 border rounded-lg bg-muted/50">
                <div className="flex gap-3">
                  <div className="flex-1">
                    <label
                      htmlFor={`asset-${chart.id}`}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      자산
                    </label>
                    <select
                      id={`asset-${chart.id}`}
                      value={chart.asset}
                      onChange={(e) =>
                        handleChartConfigChange(chart.id, {
                          asset: e.target.value,
                        })
                      }
                      className="h-9 w-full mt-1 text-sm"
                    >
                      {GROUPS.map((g) => (
                        <optgroup key={g} label={g}>
                          {SYMBOLS.filter((s) => s.group === g).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <div className="w-20">
                    <label
                      htmlFor={`ma-${chart.id}`}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      MA 주기
                    </label>
                    <input
                      id={`ma-${chart.id}`}
                      type="number"
                      value={chart.maPeriod}
                      onChange={(e) =>
                        handleChartConfigChange(chart.id, {
                          maPeriod: parseInt(e.target.value, 10) || 1,
                        })
                      }
                      className="h-9 w-full mt-1 text-center text-sm"
                    />
                  </div>
                  <div className="self-end">
                    <button
                      onClick={() => removeChart(chart.id)}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90 h-9 w-9 flex items-center justify-center rounded-md"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {(
            <div className="mt-auto pt-4">
              <button
                onClick={addChart}
                className="bg-primary text-primary-foreground hover:bg-primary/90 w-full py-2 rounded-md flex items-center justify-center gap-2"
              >
                <PlusIcon />
                차트 추가 (지금 {charts.length}개)
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* --- 메인 콘텐츠 영역 (차트 표시) --- */}
      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="bg-background border rounded-xl px-4 py-3 mb-6 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-muted-foreground">
            <span className="font-semibold text-foreground">읽는 법</span>
            <Swatch kind="box" color="rgba(16,185,129,0.35)">따라가기 좋았던 조합(추세 시기 + 효율비 높음)</Swatch>
            <Swatch kind="box" color="rgba(245,158,11,0.3)">둘 중 하나만</Swatch>
            <Swatch kind="line" color="#4f46e5">종가</Swatch>
            <span className="inline-flex items-center gap-1"><span className="text-red-500">▲</span>상승 추세일 <span className="text-blue-500">▼</span>하락 추세일</span>
            <span>아래 패널: 선이 점선(기준) 위면 ✓</span>
          </div>
          <details className="mt-2 group">
            <summary className="cursor-pointer select-none text-primary">지표 설명과 검증 결과 보기</summary>
            <ul className="mt-2 space-y-1.5 text-muted-foreground leading-relaxed">
              <li><strong className="text-foreground">배경색</strong>: 초록은 추세 시기이면서 효율비도 높은 날, 옅은 주황은 둘 중 하나만 맞는 날입니다. 검증(37종목, 2020~2026, 기울기 뺀 값)에서 초록일 때 20일 흐름을 따라가는 쪽이 가장 잘 맞았습니다(+0.44 ATR).</li>
              <li><strong className="text-foreground">추세일(빨간 ▲ / 파란 ▼)</strong>: 상승 추세일은 시가가 그날 범위 아래 20%, 종가가 위 20%인 날이고 하락은 반대입니다. 그 뒤 5~20일 같은 방향으로 이어지는 경향이 있었습니다(20일 +0.22 ATR). 다음 날 신호는 아닙니다.</li>
              <li><strong className="text-foreground">NITI MA와 기준선(아래 패널, 주황)</strong>: NITI MA는 최근 20일 동안 하루하루 한 방향으로 간 힘((종가−시가)÷ATR의 크기)의 평균입니다. 실선이 점선(그 전 250거래일 NITI MA의 중앙값) 위에 있으면 '추세 시기'입니다. 그날까지의 자료만 씁니다.</li>
              <li><strong className="text-foreground">효율비와 기준선(아래 패널, 청록, 0~1)</strong>: |20일 종가 변화| ÷ 20일 동안의 일간 종가 변화 절댓값 합. 높을수록 여러 날에 걸쳐 매끈하게 한 방향으로 간 것입니다. 실선이 점선(그 전 250거래일 효율비의 상위 1/3 경계) 위면 '효율비 높음'입니다. 검증에서 모멘텀을 거르는 가장 강한 필터였습니다.</li>
              <li><strong className="text-foreground">일일 NITI(막대, 기본 숨김)</strong>: (종가−시가) ÷ ATR. 다음 날 방향을 맞히지 못했고(48~50%) 상승·하락으로 나눠도 새 정보가 없어 기본으로 숨깁니다. 차트 위 '일일 NITI 막대' 버튼으로 켜면 아래 패널에 빨강(상승)·파랑(하락)으로 그립니다.</li>
              <li><strong className="text-foreground">차트 아래 한 줄</strong>: 보이는 기간에서 초록 구간과 나머지 구간 각각, 그날 20일 방향대로 따라갔을 때 20일 뒤 결과의 평균입니다(그 기간 평균 이동을 뺀 값). 이 종목에서도 검증 결과가 맞았는지 보는 용도이며, 날짜가 겹치게 세므로 표본이 적으면 우연일 수 있습니다.</li>
              <li><strong className="text-foreground">맨 위 판단 줄</strong>: ✓ 추세 시기, ✓ 효율비 높음(그 전 250거래일 중 상위 1/3), ✓ 20일 방향, ✓ 최근 20일 안 추세일이 같은 방향 — 네 가지 중 몇 개가 맞는지입니다. 추세 시기와 효율비 높음이 함께일 때 검증에서 20일 흐름을 따라가는 쪽이 가장 잘 맞았습니다(기울기 뺀 +0.44 ATR). 횡보 시기에 효율비도 낮으면 방향 판단을 쉬는 구간으로 봅니다.</li>
              <li>값은 모두 과거 자료로 계산한 통계이며 매매 권유가 아닙니다. 자세한 검증은 <a href="/backtest" className="text-primary underline underline-offset-2">지표 검증</a>에 있습니다.</li>
            </ul>
          </details>
        </div>
        {/* ★★★ 차트 간 세로 간격을 줄임 (gap-8 -> gap-6) ★★★ */}
        <div className="grid gap-6">
          {charts.length > 0 ? (
            charts.map((chart) => (
              <section key={chart.id} className="card p-4 sm:p-6">
                <div className="flex items-start justify-between gap-3 mb-1">
                  <h3 className="text-xl font-semibold">
                    {findSymbol(chart.asset)?.label ?? chart.asset}
                    {chart.basis !== "original" && <span className="ml-2 text-sm font-normal text-muted-foreground">{BASIS_LABEL[chart.basis]}</span>}
                  </h3>
                  <div className="flex shrink-0 gap-2">
                  {(showBasis || chart.basis !== "original") && <select
                    aria-label="NITI 계산 방식"
                    value={chart.basis}
                    onChange={(e) => setBasis(chart, e.target.value as NitiBasis)}
                    className="h-7 text-xs"
                  >
                    {MAIN_BASES.map((b) => (
                      <option key={b} value={b}>{BASIS_LABEL[b]}</option>
                    ))}
                    <optgroup label="더 보기 (검증에서 의미 적음)">
                      {MORE_BASES.map((b) => (
                        <option key={b} value={b}>{BASIS_LABEL[b]}</option>
                      ))}
                    </optgroup>
                  </select>}
                  <button
                    type="button"
                    aria-pressed={showBars}
                    onClick={() => toggleShowBars(!showBars)}
                    className={`h-7 px-2.5 rounded-md border text-xs ${showBars ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted text-muted-foreground"}`}
                    title="일일 NITI 막대는 다음 날 방향을 맞히지 못해 기본으로 숨깁니다"
                  >
                    일일 NITI 막대
                  </button>
                  {showBars && <div className="flex shrink-0 rounded-md border text-xs overflow-hidden" role="group" aria-label="NITI 막대 보기">
                    {([["signed", "상승·하락"], ["abs", "크기만"]] as const).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={chart.nitiMode === m}
                        onClick={() => setNitiMode(chart.id, m)}
                        className={`px-2.5 py-1 ${chart.nitiMode === m ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mb-3">
                  {chart.source ?? "\u00a0"}
                  {chart.failedYears && chart.failedYears.length > 0 && (
                    <span className="ml-2 text-destructive">
                      일부 기간({chart.failedYears.join(", ")}년)을 받지 못했습니다.
                    </span>
                  )}
                </p>
                {!chart.loading && !chart.error && chart.data.length > 0 && <StatusBar data={chart.data} />}
                <div className="min-h-[460px] w-full">
                  {chart.loading && (
                    <div className="flex items-center justify-center h-full text-muted-foreground">
                      데이터 로딩 중...
                    </div>
                  )}
                  {chart.error && (
                    <div className="flex items-center justify-center h-full text-destructive bg-destructive/10 p-4 rounded-md">
                      오류: {chart.error}
                    </div>
                  )}
                  {!chart.loading && !chart.error && chart.data.length > 0 && (
                    <>
                      <NitiChart data={chart.data} mode={chart.nitiMode} showBars={showBars} syncId={`c${chart.id}`} />
                      <EdgeLine data={chart.data} />
                    </>
                  )}
                  {!chart.loading &&
                    !chart.error &&
                    chart.data.length === 0 && (
                      <div className="flex items-center justify-center h-full text-muted-foreground">
                        해당 기간에 데이터가 없습니다.
                      </div>
                    )}
                </div>
              </section>
            ))
          ) : (
            <div className="flex flex-col items-center justify-center text-center h-96 border-2 border-dashed rounded-lg">
              <h3 className="text-lg font-semibold">분석할 차트가 없습니다.</h3>
              <p className="text-muted-foreground mt-1">
                왼쪽 패널에서 '차트 추가' 버튼을 눌러 분석을 시작하세요.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
