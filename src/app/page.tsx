// 파일: src/app/page.tsx (최종 수정본)

"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import RangeBar from "@/app/components/RangeBar";
import SiteNav from "@/app/components/SiteNav";
import { summarize, type OverviewPoint } from "@/lib/overview";
import { format, sub, startOfDay } from "date-fns";
import type { NitiData, Series } from "@/lib/krx";
import { SYMBOLS, findSymbol, firstYear, EARLIEST_YEAR, type Group } from "@/lib/symbols";
import { PRESETS, PRESET_GROUPS, DEFAULT_PRESET, type NitiMode, type Preset } from "@/lib/presets";
import type { NitiBasis } from "@/lib/niti";
import { profileFor, readToday, daySignals, persistFor, swingSide, ruleCheck, swingIsRule, IND_LABEL, type RuleCheck } from "@/lib/regimeRules";

const BASIS_LABEL: Record<NitiBasis, string> = {
  original: "기본 몸통(÷ATR)",
  intraday: "범위 기준 몸통",
  gap: "갭 포함 몸통",
  body: "몸통 비율",
  clean: "깔끔한 몸통",
  wick: "꼬리 뺀 몸통",
  trendday: "추세일 몸통",
};
// 범위 기준 몸통·갭 포함 몸통은 추가 옵션입니다. 2020-01~2026-12 36종목 백테스트(/backtest)에서 범위 기준 몸통은 몸통과 거의 같고
// 갭 포함 몸통은 추세 지속 신호가 더 약해, 기본 화면은 몸통만 보여 줍니다. 켜 두면 차트마다 계산 방식을 고를 수 있습니다.
const SHOW_BASIS_KEY = "intraday.showBasis.v1";
const SHOW_BARS_KEY = "intraday.showBars.v1";
// 계산 방식은 하루 몸통 막대에만 적용됩니다(국면 판단은 언제나 분석과 같은 몸통). 장중·깔끔·몸통비·꼬리 뺀 몸통은 '더 보기'.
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
// 차트 아래 한 줄: 보이는 기간에서 이 종목에도 분석 결과가 맞았는지 봅니다. 그날 뒤 20일을 쓰므로 지난 날에만 값이 있고,
// 날짜가 겹치게 세므로 t값은 내지 않고 날 수만 보여 줍니다.
function RegimeCheck({ data, asset }: { data: NitiData[]; asset: string }) {
  const p = profileFor(asset);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const f = (v: number | null, d = 2) => (v === null ? "–" : `${v >= 0 ? "+" : ""}${v.toFixed(d)}`);
  const parts: React.ReactNode[] = [];
  if (p.swing.length) {
    const g: Record<string, number[]> = { "1": [], "-1": [], "0": [] };
    for (const d of data) {
      const s = swingSide(p, d);
      if (s === null || d.rg?.s1 == null) continue;
      g[String(s)].push(d.rg.s1);
    }
    if (g["1"].length + g["-1"].length >= 10)
      parts.push(
        <span key="s">
          다음 20일 5일 채널 돌파 합(ATR): 유리했던 쪽 <b className="text-emerald-700">{f(avg(g["1"]))}</b> ({g["1"].length}일) · 과열 쪽{" "}
          <b className="text-amber-700">{f(avg(g["-1"]))}</b> ({g["-1"].length}일) · 나머지 {f(avg(g["0"]))} ({g["0"].length}일)
        </span>
      );
  }
  if (p.day) {
    const g: Record<string, number[]> = { up: [], rest: [] };
    for (let i = 0; i + 20 < data.length; i++) {
      const d = data[i];
      if (!d.rg) continue;
      const s = daySignals(p, d.rg.t);
      let n = 0, c = 0;
      for (let j = i + 1; j <= i + 20; j++) if (data[j].rg) { n++; c += data[j].rg!.td ? 1 : 0; }
      if (n) g[s > 0 ? "up" : "rest"].push(c / n);
    }
    if (g.up.length >= 10)
      parts.push(
        <span key="d">
          다음 20일 추세일 비율: 추세일이 많았던 쪽 <b>{avg(g.up) === null ? "–" : `${(avg(g.up)! * 100).toFixed(0)}%`}</b> ({g.up.length}일) vs 나머지{" "}
          <b>{avg(g.rest) === null ? "–" : `${(avg(g.rest)! * 100).toFixed(0)}%`}</b> ({g.rest.length}일)
        </span>
      );
  }
  if (!parts.length) return null;
  return (
    <p className="text-[11px] text-muted-foreground px-2 mt-2 flex flex-wrap gap-x-4 gap-y-1">
      <span className="font-medium text-foreground">이 기간 이 종목에서도 맞았나</span>
      {parts}
    </p>
  );
}

const SERIES_VERSION = "6";

// 차트 위 범례 견본
function Swatch({ kind, color, children }: { kind: "box" | "line" | "dash"; color: string; children: React.ReactNode }) {
  const mark =
    kind === "box" ? <span className="inline-block w-3 h-3 rounded-sm" style={{ background: color }} />
    : <span className="inline-block w-4" style={{ borderTop: `2px ${kind === "dash" ? "dashed" : "solid"} ${color}` }} />;
  return <span className="inline-flex items-center gap-1.5">{mark}{children}</span>;
}

// 차트 위 '지금 상태': 마지막 날의 국면을, 그 종목 섹터에서 검증을 통과한 지표로만 읽습니다(시장 국면 분석, 2026-12-21).
// 나스닥100 지수의 데이 판단(마지막 거래일). 한 화면에서 한 번만 받아 여러 차트가 나눠 씁니다.
let ndxDayPromise: Promise<number | null> | null = null;
function loadNdxDay(): Promise<number | null> {
  if (!ndxDayPromise) {
    const q = new URLSearchParams({ asset: "IDX-NDX", startDate: format(sub(new Date(), { months: 3 }), "yyyy-MM-dd"), endDate: format(new Date(), "yyyy-MM-dd"), maPeriod: "20", v: SERIES_VERSION });
    ndxDayPromise = fetch(`/api/krx?${q}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: Series) => summarize("IDX-NDX", j.points as unknown as OverviewPoint[])?.day ?? null)
      .catch(() => { ndxDayPromise = null; return null; });
  }
  return ndxDayPromise;
}
function useNdxDay(on: boolean): number | null | undefined {
  const [v, setV] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (!on) return;
    let live = true;
    loadNdxDay().then((x) => live && setV(x));
    return () => { live = false; };
  }, [on]);
  return v;
}

function RegimeStatus({ data, asset }: { data: NitiData[]; asset: string }) {
  const p = profileFor(asset);
  // 미국 주가지수 선물(MES·MNQ·MYM): 데이 판단은 나스닥100 지수(정규장) 일봉으로 낸 것을 그대로 보여 줍니다.
  const ndxDay = useNdxDay(p.dayHint);
  const last = [...data].reverse().find((d) => d.rg);
  const chip = "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5";
  if (!last?.rg) return <div className="mb-2 text-xs text-muted-foreground">국면을 판단할 자료가 아직 모자랍니다(지표 준비에 약 2년이 필요).</div>;
  const read = readToday(p, last.rg.t);
  const side = swingSide(p, last);
  const ds = p.day ? daySignals(p, last.rg.t) : 0;
  const rule = swingIsRule(p);
  // 규칙으로 쓸 수 없는 판단은 회색 점선 테두리에 '참고'를 붙입니다.
  const ref = "border-dashed bg-background text-muted-foreground font-normal";
  // 지수 차트의 스윙 판단은 선물에서 검증한 규칙을 빌려 쓴 것이라 참고로만 보여 줍니다.
  const idxNote = p.indexProxy ? "(판단은 선물 차트 기준)" : "";

  const swingChip = !p.sector
    ? { text: "섹터 정보 없음", cls: "bg-muted text-muted-foreground" }
    : !p.swing.length
      ? { text: `스윙: ${p.sector} 섹터는 검증을 통과한 국면 지표 없음`, cls: "bg-muted text-muted-foreground" }
      : side === 1
        ? rule ? { text: "스윙: 추세 추종에 유리했던 국면", cls: "border-emerald-300 bg-emerald-50 text-emerald-800" } : { text: `참고 · 스윙${idxNote}: 추세 추종에 유리했던 쪽`, cls: ref }
        : side === -1
          ? rule ? { text: "스윙: 추세 과열 — 비중을 줄이는 쪽", cls: "border-amber-300 bg-amber-50 text-amber-800" } : { text: `참고 · 스윙${idxNote}: 추세 과열 쪽`, cls: ref }
          : side === 0
            ? { text: "스윙: 뚜렷한 차이 없던 국면", cls: "bg-muted text-muted-foreground" }
            : { text: "스윙: 판단 전", cls: "bg-muted text-muted-foreground" };
  const dayChip = p.day
    ? ds > 0
      ? { text: "참고 · 데이: 다음 1주일쯤 추세일·휩쏘가 많아질 쪽", cls: ref }
      : ds < 0
        ? { text: "참고 · 데이: 움직임이 잦아들 쪽", cls: ref }
        : { text: "참고 · 데이: 보통", cls: ref }
    : null;
  const pers = [
    ...p.swing.map((v) => [v.ind, persistFor("스윙", v.scope, v.ind)] as const),
    ...p.dayRules.map((v) => [v.ind, persistFor("데이", v.scope, v.ind)] as const),
  ].filter((x, i, a) => x[1] !== null && a.findIndex((y) => y[0] === x[0]) === i);
  const checks = [
    { k: "스윙", rc: p.swing.length ? ruleCheck("스윙", p.sector) : null },
    { k: "데이", rc: p.dayRules.length ? ruleCheck("데이", p.day) : null },
  ].filter((x): x is { k: string; rc: RuleCheck } => x.rc !== null);
  const toneCls = { up: "text-emerald-700", down: "text-amber-700", flat: "text-muted-foreground", na: "text-muted-foreground" };
  const Lines = ({ title, lines }: { title: string; lines: ReturnType<typeof readToday>["day"] }) =>
    lines.length ? (
      <div>
        <span className="font-medium text-foreground">{title}</span>
        <ul className="mt-0.5 space-y-0.5">
          {lines.map((l, i) => (
            <li key={i} className={toneCls[l.tone]}>
              {l.text}
              {l.flags.map((f) => <span key={f} className="ml-1.5 rounded bg-muted px-1 py-px text-[10px] text-muted-foreground">{f}</span>)}
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div className="mb-2 space-y-1.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${chip} font-semibold ${swingChip.cls}`}>{swingChip.text}</span>
        {dayChip && <span className={`${chip} font-semibold ${dayChip.cls}`}>{dayChip.text}</span>}
        {p.dayHint && (
          <span className={`${chip} ${ref}`} title="NQ 연결선물 일봉은 24시간 봉이라, 정규장 데이 판단은 같은 시간대의 나스닥100 지수 일봉으로 냅니다.">
            참고 · 데이(나스닥100 정규장): {ndxDay === undefined ? "불러오는 중" : ndxDay === null ? "판단 전" : ndxDay > 0 ? "다음 1주일쯤 추세일·휩쏘가 많아질 쪽" : ndxDay < 0 ? "움직임이 잦아들 쪽" : "보통"}
          </span>
        )}
        <span className="text-muted-foreground">{last.time} 기준 · 과거 통계일 뿐 매매 권유가 아닙니다</span>
      </div>
      <details>
        <summary className="cursor-pointer select-none text-primary">근거 보기</summary>
        <div className="mt-1 space-y-1.5 pl-1">
          <Lines title="스윙(그 뒤 20일)" lines={read.swing} />
          <Lines title={`데이(${p.day === "미국" ? "나스닥100 정규장" : "국내 선물"}, 그 뒤 20일)`} lines={read.day} />
          {checks.map(({ k, rc }) => (
            <p key={k} className={rc.helps ? "text-emerald-700" : "text-muted-foreground"}>
              {k} 비중 조절 규칙 백테스트(2001년부터): 샤프 {rc.base.toFixed(2)} → {(rc.best === "기울이기" ? rc.tilt : rc.reduce).toFixed(2)}, 네 시기 중 {rc.periodsBetter}번 좋아짐{rc.oos ? `, 처음 보는 시기에서 ${Math.round(rc.oos.secBetter * 100)}% 나음(평균 ${rc.oos.secMinusBase >= 0 ? "+" : ""}${rc.oos.secMinusBase.toFixed(2)})` : ""} — {rc.helps ? "규칙으로 써도 됨" : rc.inSample ? "처음 보는 시기에서 나아지지 않음, 참고만" : "규칙으로 바꾸면 나아지지 않음, 참고만"}
            </p>
          ))}
          {pers.length > 0 && (
            <p className="text-muted-foreground">
              20일 뒤에도 같은 3분위에 있을 확률: {pers.map(([ind, v]) => `${IND_LABEL[ind]} ${Math.round(v! * 100)}%`).join(" · ")} (33%면 우연 수준 — 국면이 몇 주 안에 자주 바뀝니다)
            </p>
          )}
        </div>
      </details>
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
  // 하루 몸통 막대: 다음 날 방향을 맞히지 못해(검증 48~50%) 기본으로 숨깁니다. 켜면 차트 아래 패널에 그립니다.
  const [showBars, setShowBars] = useState(false);
  useEffect(() => {
    try { setShowBars(localStorage.getItem(SHOW_BARS_KEY) === "1"); } catch {}
  }, []);
  const toggleShowBars = (on: boolean) => {
    setShowBars(on);
    try { localStorage.setItem(SHOW_BARS_KEY, on ? "1" : "0"); } catch {}
  };
  // 좁은 화면에서 왼쪽 패널(기간·차트 목록)을 펼쳤는지
  const [panelOpen, setPanelOpen] = useState(false);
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
      let initialCharts =
        loadSaved() ?? toCharts(PRESETS.find((p) => p.name === DEFAULT_PRESET)!.charts);
      // 전체 현황에서 종목을 눌러 왔으면(?asset=) 그 종목 차트를 맨 위에 둡니다(없으면 추가).
      const want = new URLSearchParams(window.location.search).get("asset");
      if (want && findSymbol(want)) {
        const have = initialCharts.find((c) => c.asset === want);
        initialCharts = have ? [have, ...initialCharts.filter((c) => c !== have)] : [...toCharts([{ asset: want }]), ...initialCharts];
        window.history.replaceState(null, "", window.location.pathname);
      }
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
    // 넓은 화면(1024px 이상)에서만 왼쪽 패널과 차트를 나란히 둡니다. 좁은 화면에서는 설정을 접어 차트가 바로 보이게 합니다.
    <div className="flex flex-col lg:flex-row min-h-screen bg-secondary">
      {/* --- 사이드바 (컨트롤 패널) --- */}
      <aside className="w-full lg:w-[380px] flex-shrink-0 border-b lg:border-b-0 lg:border-r border-border bg-background p-4 lg:p-6 flex flex-col gap-4 lg:gap-8">
        <div className="space-y-3">
          <h1 className="text-2xl font-bold tracking-tighter text-primary">
            시장 국면 판독
          </h1>
          <SiteNav current="/" />
          <p className="hidden lg:block text-muted-foreground text-sm">
            국내·해외 선물, 지수, 코인의 시장 국면을 섹터마다 검증을 통과한 지표(ADX·효율비·몸통 크기 등)로 봅니다. 데이 트레이딩과 스윙 트레이딩을 따로 판단합니다.
          </p>
          <button
            type="button"
            onClick={() => setPanelOpen((o) => !o)}
            aria-expanded={panelOpen}
            className="lg:hidden flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm"
          >
            <span>기간·차트 목록 설정 <span className="text-muted-foreground">({startDate} ~ {endDate} · 차트 {charts.length}개)</span></span>
            <span aria-hidden>{panelOpen ? "▴" : "▾"}</span>
          </button>
        </div>
        <div className={`${panelOpen ? "flex" : "hidden"} lg:flex flex-col gap-6 lg:gap-8`}>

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
              {PRESET_GROUPS.map((g) => (
                <optgroup key={g} label={g}>
                  {PRESETS.filter((p) => p.group === g).map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} ({p.charts.length}) · {p.note}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <details className="text-xs rounded-md border px-3 py-2">
            <summary className="cursor-pointer select-none font-medium">고급 옵션 (검증에서 의미가 적었던 표시)</summary>
            <div className="mt-2 space-y-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={showBars} onChange={(e) => toggleShowBars(e.target.checked)} />
                하루 몸통 막대 보기 (다음 날 방향 48~50%로 맞히지 못함)
              </label>
              {showBars && (
                <div className="flex items-center gap-2 pl-5">
                  <span className="text-muted-foreground">막대</span>
                  <div className="flex rounded-md border overflow-hidden" role="group" aria-label="몸통 막대 보기">
                    {([["signed", "상승·하락"], ["abs", "크기만"]] as const).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={charts.every((c) => c.nitiMode === m)}
                        onClick={() => setCharts((prev) => prev.map((c) => ({ ...c, nitiMode: m })))}
                        className={`px-2.5 py-1 ${charts.every((c) => c.nitiMode === m) ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {showBars && (
                <label className="flex items-center gap-2 cursor-pointer select-none pl-5">
                  <input type="checkbox" checked={showBasis} onChange={(e) => toggleShowBasis(e.target.checked)} />
                  차트마다 막대의 계산 방식 고르기
                </label>
              )}
              <p className="text-muted-foreground leading-snug">
                국면 판단(판단 줄·배경색·아래 패널)은 이 옵션과 상관없이 분석과 같은 계산(20일, 최근 250거래일)으로 고정되어 있습니다. 그래서 차트마다 있던 &apos;MA 주기&apos; 입력칸도 없앴습니다.
              </p>
            </div>
          </details>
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
        </div>
      </aside>

      {/* --- 메인 콘텐츠 영역 (차트 표시) --- */}
      <main className="flex-1 p-3 sm:p-4 lg:p-8 overflow-y-auto">
        <div className="bg-background border rounded-xl px-4 py-3 mb-6 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-muted-foreground">
            <span className="font-semibold text-foreground">읽는 법</span>
            <Swatch kind="box" color="rgba(16,185,129,0.35)">스윙: 추세 추종에 유리했던 쪽</Swatch>
            <Swatch kind="box" color="rgba(245,158,11,0.35)">스윙: 추세 과열 · 추종이 약했던 쪽</Swatch>
            <Swatch kind="line" color="#4f46e5">종가</Swatch>
            <span className="inline-flex items-center gap-1"><span className="text-red-500">▲</span>상승 추세일 <span className="text-blue-500">▼</span>하락 추세일</span>
            <span>아래 패널: 점선 위 = 상위 1/3, 아래 = 하위 1/3</span>
          </div>
          <details className="mt-2 group">
            <summary className="cursor-pointer select-none text-primary">지표 설명과 검증 결과 보기</summary>
            <ul className="mt-2 space-y-1.5 text-muted-foreground leading-relaxed">
              <li><strong className="text-foreground">지표 이름</strong>: <b>몸통 크기</b>(예전 이름 NITI) = 최근 20일 동안 하루 몸통 |종가−시가|를 ATR로 나눈 값의 평균. <b>효율비</b> = |20일 종가 변화| ÷ 날마다 종가 변화의 합(0~1). <b>ADX</b> = 14일 방향성 추세 지수. <b>변동성 수준</b> = ATR 20일 ÷ ATR 250일. <b>추세일 비율</b>·<b>휩쏘 날 비율</b> = 최근 20일 중 추세일, 시가 위아래로 0.5 ATR 넘게 흔든 날의 비율.</li>
              <li><strong className="text-foreground">기준</strong>: 시장 국면 분석(2026-12-21)에서 2001년부터(코인은 2014년부터) 네 시기 중 세 시기 이상 같은 방향이고 99% 구간이 0을 넘은 지표만, 그 종목이 속한 섹터에 한해 씁니다. 분석 전에 설정(20일, 250거래일)을 고정했고 결과를 보고 고르지 않았습니다.</li>
              <li><strong className="text-foreground">규칙과 참고</strong>: 판단으로 비중을 조절하는 규칙을 백테스트해서 네 시기 대부분 성과가 좋아졌고, 시기 하나를 빼고 고른 규칙이 빼 둔 시기에서도 나았던 판단만 진한 칩·진한 배경·굵은 선(&apos;규칙&apos;)으로 보여 줍니다. 지금은 스윙 주가지수 선물뿐입니다. 지수 차트의 스윙 판단은 선물에서 검증한 규칙을 빌려 쓴 것이라 참고로 보여 주고, 선물과 지수가 다르면 선물을 따릅니다(ADX 3분위가 같은 날은 S&amp;P500 76%, 나스닥 77%, 다우 81%, 코스피200 88%). 차이는 있었지만 규칙으로 나아지지 않은 판단(데이 전부, 금속·축산·코인 스윙)은 점선 칩에 &apos;참고&apos;를 붙이고 옅게·가늘게 그립니다.</li>
              <li><strong className="text-foreground">배경색(스윙)</strong>: 주가지수·금속·축산은 ADX가 상위 1/3이면 주황입니다. 이미 추세가 강할 때 그 뒤 20일 5일 채널 돌파 손익과 추세 지속도가 오히려 낮았습니다(주가지수 상위−하위 −0.56 ATR, 네 시기 모두 같은 방향). 하위 1/3이면 초록입니다. 금속은 변동성 수준, 축산은 휩쏘 날 비율, 코인은 몸통 크기·추세일 비율도 함께 봅니다. 에너지·농산·통화·금리는 통과한 지표가 없어 칠하지 않습니다. 이 판단으로 스윙 비중을 조절하는 규칙(불리 0.5 · 유리 1.5)을 백테스트하면 주가지수·축산은 네 시기 모두 샤프가 좋아졌지만, 시기 하나를 빼고 고른 규칙으로 빼 둔 시기를 재면 주가지수만 나았습니다. 금속은 차이가 거의 없었고, 코인은 2020년 뒤에 오히려 나빠졌습니다.</li>
              <li><strong className="text-foreground">데이 판단</strong>: 국내 선물(코스피200·코스닥150·미국달러·10년국채)과 나스닥100 지수(미국 정규장)에만 냅니다. 효율비·몸통 크기·추세일 비율이 상위 1/3이면 그 뒤 20일 추세일이 조금 많았습니다(평균 24%에서 상위−하위 약 2~3%p). 다만 손익의 흔들림도 함께 커져, 이 판단으로 비중을 조절하는 규칙은 샤프를 오히려 낮췄습니다. 시장 성격을 아는 참고로만 쓰세요. 미국은 24시간 선물과 정규장 지수의 추세일·휩쏘 판정이 50~60%만 일치해, 정규장 데이 판단은 나스닥100 지수 일봉으로 내고 MES·MNQ·MYM 차트에도 그 판단을 그대로 보여 줍니다.</li>
              <li><strong className="text-foreground">추세일(▲▼)</strong>: 몸통(종가−시가)이 하루 범위의 60% 이상이고 범위가 전날 ATR(20)의 0.8배 이상인 날입니다. 몸통 방향으로 표시합니다.</li>
              <li><strong className="text-foreground">아래 패널</strong>: 판단에 쓰는 지표를 그날을 포함한 최근 250거래일 안의 백분위(0~1)로 그립니다. 점선 위가 상위 1/3, 아래가 하위 1/3입니다. 해외 연속 선물은 만기 교체 갭(전날 ATR의 2배 넘는 시가 갭)을 비율로 보정해 계산합니다.</li>
              <li><strong className="text-foreground">국면이 오래 가지 않습니다</strong>: 효율비·몸통 크기·추세일 비율의 3분위는 20일 뒤에도 같을 확률이 33~36%로 우연과 비슷합니다. 변동성 수준은 약 64%로 오래 갑니다. 몇 주짜리 판단에는 수시로 다시 확인해야 합니다.</li>
              <li><strong className="text-foreground">하루 몸통(막대, 기본 숨김)</strong>: (종가−시가) ÷ ATR. 다음 날 방향을 맞히지 못했습니다(48~50%). 왼쪽 &apos;고급 옵션&apos;에서 켤 수 있고, 계산 방식 옵션은 이 막대에만 적용됩니다.</li>
              <li><strong className="text-foreground">차트 아래 한 줄</strong>: 보이는 기간에서 이 종목에도 결과가 맞았는지 봅니다. 그날 뒤 20일을 쓰므로 최근 20일은 빠지고, 날짜가 겹치게 세므로 날 수가 적으면 우연일 수 있습니다.</li>
              <li>판단 값은 모두 그날까지의 자료로만 계산합니다(차트 아래 한 줄만 예외). 과거 통계이며 매매 권유가 아닙니다. 자세한 검증은 <a href="/backtest" className="text-primary underline underline-offset-2">지표 검증</a>에 있습니다.</li>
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
                    {showBars && chart.basis !== "original" && <span className="ml-2 text-sm font-normal text-muted-foreground">막대: {BASIS_LABEL[chart.basis]}</span>}
                  </h3>
                  <div className="flex shrink-0 gap-2">
                  {showBars && (showBasis || chart.basis !== "original") && <select
                    aria-label="몸통 막대 계산 방식"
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
                {!chart.loading && !chart.error && chart.data.length > 0 && <RegimeStatus data={chart.data} asset={chart.asset} />}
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
                      <NitiChart data={chart.data} asset={chart.asset} mode={chart.nitiMode} showBars={showBars} syncId={`c${chart.id}`} />
                      <RegimeCheck data={chart.data} asset={chart.asset} />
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
