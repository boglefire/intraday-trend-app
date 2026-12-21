// 시장 국면 분석(2026-12-21, 로컬 분석 저장소)의 판정을 차트 종목에 연결합니다.
// 판정 숫자는 src/data/regime-results.json(분석 코드 scripts/export_app_json.py가 만든 집계값)에서 읽습니다.
import results from "../data/regime-results.json";
import { PY_NAME, type RegimeKey } from "./regime";

export type Verdict = {
  kind: "데이" | "스윙";
  scope: string;
  ind: string;
  out: "D1" | "D2" | "D3" | "S1" | "S2";
  diff: number;
  ci99: [number | null, number | null];
  period_diffs: (number | null)[];
  same_dir_periods: number;
  useful: boolean;
  seen_only: boolean;
  small_sample: boolean;
  opposite_sig: boolean;
  n_targets: number;
  broad: boolean;
};
export type Results = {
  generated: string;
  periods: string[];
  coin_periods: string[];
  verdicts: Verdict[];
  persistence: { kind: string; scope: string; ind: string; persist20: number }[];
  walkForward: { kind: string; scope: string; ind: string; out: string; most_chosen: string; gain: number; period_gain: (number | null)[]; better: boolean }[];
  baseline: Record<string, Record<string, Record<string, number>>>;
  agreement: { pair: string; days: number; rates: (number | null)[] }[];
  rows: { day: number; swing: number };
  stage4?: {
    overlay?: { kind: string; scope: string; mode: "그대로" | "줄이기" | "기울이기"; period: string; sharpe: number; per_year: number; maxdd: number; avg_w: number; low_share: number }[];
    robust?: { kind: string; scope: string; ind: string; out: Verdict["out"]; diff: number; vol_ctrl: number | null; quint: number[]; quint_steps: number; h5: number; h10: number; h20: number; h40: number; long: number | null; short: number | null }[];
    corr?: { scope: string; a: string; b: string; rho: number }[];
    null?: Record<"데이" | "스윙", { actual: number; mean: number; p95: number; max: number; p: number; n: number; hist?: number[] }>;
    curves?: { kind: string; scope: string; ym: string[]; base: number[]; tilt: number[] }[];
  };
  // 5단계(종목별 판정): 시기 하나를 빼고 고른 규칙을 빼 둔 시기에서 잰 결과 등
  stage5?: {
    lopo?: { kind: string; group: string; n: number; symBetter: number; symMinusSec: number; secMinusBase: number; secBetter: number }[];
    persist?: Record<string, { rho: number; p: number; null_mean: number; n: number }>;
    symbolPasses?: { kind: string; group: string; target: string; ind: string; out: Verdict["out"]; diff: number; same: number; sector_useful: boolean | null }[];
    null?: Record<string, { actual: number; mean: number; p: number }>;
  };
};
export const RESULTS = results as unknown as Results;

export const IND_LABEL: Record<string, string> = {
  niti_ma: "몸통 크기", er: "효율비", vol_ratio: "변동성 수준", adx: "ADX", ac60: "수익률 자기상관(60일)",
  trend_frac: "추세일 비율(20일)", chop_frac: "휩쏘 날 비율(20일)",
};
export const OUT_LABEL: Record<Verdict["out"], string> = {
  D1: "장중 돌파 손익", D2: "휩쏘 날 비율", D3: "추세일 비율", S1: "5일 채널 돌파 손익", S2: "추세 지속도",
};
export const OUT_NOTE: Record<Verdict["out"], string> = {
  D1: "다음 20일 하루 평균, ATR 단위, 수수료 0.03 ATR 뺌",
  D2: "다음 20일 중 시가 위아래로 0.5 ATR 넘게 흔든 날의 비율",
  D3: "다음 20일 중 몸통이 범위의 60% 이상이고 범위가 0.8 ATR 이상인 날의 비율",
  S1: "다음 20일 동안 5일 고가·저가 돌파로 뒤집는 매매의 손익 합, ATR 단위",
  S2: "다음 20일 효율비(|20일 이동| ÷ 날마다 이동의 합, 0~1)",
};
// 받침이 있으면 '이', 없으면 '가' (마지막 글자가 한글이 아니면 '이(가)')
export function iGa(word: string): string {
  const c = word.trim().slice(-1).charCodeAt(0);
  if (c < 0xac00 || c > 0xd7a3) return `${word}이(가)`;
  return (c - 0xac00) % 28 ? `${word}이` : `${word}가`;
}
export function fmtDiff(out: Verdict["out"], v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "–";
  const s = v >= 0 ? "+" : "−";
  const a = Math.abs(v);
  if (out === "D2" || out === "D3") return `${s}${(a * 100).toFixed(1)}%p`;
  if (out === "D1") return `${s}${a.toFixed(3)} ATR`;
  if (out === "S1") return `${s}${a.toFixed(2)} ATR`;
  return `${s}${a.toFixed(3)}`;
}
export function fmtLevel(out: Verdict["out"], v: number | undefined): string {
  if (v === undefined) return "–";
  if (out === "D2" || out === "D3") return `${(v * 100).toFixed(1)}%`;
  if (out === "D1" || out === "S1") return `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(out === "D1" ? 3 : 2)} ATR`;
  return v.toFixed(3);
}

// 앱 종목 → 분석 섹터. 미니·마이크로는 원래 크기 선물, 지수(IDX-)는 같은 시장의 선물 결과를 씁니다.
const SECTOR: Record<string, string> = {
  코스피200: "주가지수", 미니코스피200: "주가지수", 코스닥150: "주가지수", 미국달러: "통화", "10년국채": "금리",
  MES: "주가지수", MNQ: "주가지수", MYM: "주가지수", GXM: "주가지수", OMK: "주가지수", VN: "주가지수",
  MCL: "에너지", NG: "에너지", HO: "에너지", RB: "에너지", MGC: "금속", MHG: "금속", SIL: "금속",
  ZL: "농산", ZM: "농산", ZW: "농산", ZS: "농산", ZC: "농산", LE: "축산", GF: "축산", HE: "축산", "6J": "통화",
};
const DAY: Record<string, "국내" | "미국"> = {
  코스피200: "국내", 미니코스피200: "국내", 코스닥150: "국내", 미국달러: "국내", "10년국채": "국내", "IDX-NDX": "미국",
};
export type Profile = {
  id: string;
  sector: string | null;
  indexProxy: boolean; // 지수 차트에 선물 결과를 씀
  day: "국내" | "미국" | null;
  dayHint: boolean; // 미국 주가지수 선물: 데이 판단은 나스닥100 지수(정규장)로
  weekends: boolean;
  roll: boolean; // 연속 선물 만기 교체 갭 보정
  swing: Verdict[];
  dayRules: Verdict[];
};
export function profileFor(id: string): Profile {
  const coin = id.startsWith("KRW-") || id.endsWith("USDT");
  const isIdx = id.startsWith("IDX-");
  const sector = coin ? "코인" : isIdx ? "주가지수" : SECTOR[id] ?? null;
  const day = DAY[id] ?? null;
  const useful = RESULTS.verdicts.filter((v) => v.useful);
  return {
    id,
    sector,
    indexProxy: isIdx,
    day,
    dayHint: ["MES", "MNQ", "MYM"].includes(id),
    weekends: coin,
    roll: !coin && !isIdx && !(id in DAY),
    swing: sector ? useful.filter((v) => v.kind === "스윙" && v.scope === sector) : [],
    dayRules: day ? useful.filter((v) => v.kind === "데이" && v.scope === day) : [],
  };
}

export const KEY_OF: Record<string, RegimeKey> = Object.fromEntries(Object.entries(PY_NAME).map(([k, v]) => [v, k as RegimeKey]));
export type Terciles = Record<RegimeKey, 0 | 1 | 2 | null>;
// 상위 1/3이면 차이의 부호, 하위 1/3이면 반대, 가운데면 0
const dirOf = (v: Verdict, t: Terciles): number => {
  const k = KEY_OF[v.ind];
  const x = k ? t[k] : null;
  return x === 2 ? Math.sign(v.diff) : x === 0 ? -Math.sign(v.diff) : 0;
};
// 스윙: 그 섹터에서 통과한 판정들이 '그 뒤 추세 추종이 잘 됐던 쪽'(+)인지 '안 됐던 쪽'(−)인지의 합
export const swingScore = (p: Profile, t: Terciles) => p.swing.reduce((s, v) => s + dirOf(v, t), 0);
// 스윙 국면: 1 = 그 뒤 추세 추종이 잘 됐던 쪽, -1 = 안 됐던 쪽, 0 = 차이 없음, null = 판단 전이거나 판정 없는 섹터
export function swingSide(p: Profile, d: { rg: { t: Terciles } | null }): -1 | 0 | 1 | null {
  if (!d.rg || !p.swing.length) return null;
  if (p.swing.some((v) => d.rg!.t[KEY_OF[v.ind]] === null)) return null;
  const s = swingScore(p, d.rg.t);
  return s > 0 ? 1 : s < 0 ? -1 : 0;
}
// 데이: 추세일 비율·장중 돌파 손익 판정의 합(+면 추세일이 조금 많았던 쪽)
export const daySignals = (p: Profile, t: Terciles) => p.dayRules.filter((v) => v.out === "D1" || v.out === "D3").reduce((s, v) => s + dirOf(v, t), 0);

export type Line = { text: string; tone: "up" | "down" | "flat" | "na"; flags: string[] };
const TER = ["하위 1/3", "가운데", "상위 1/3"];
export function flagsOf(v: Verdict, p?: Profile): string[] {
  const f: string[] = [];
  if (v.broad) f.push("여러 섹터 공통");
  if (v.seen_only) f.push("2020–26만 따로 뚜렷");
  if (v.small_sample) f.push("표본 적음");
  if (v.kind === "스윙" && v.scope === "코인") f.push("기간 짧음");
  if (p?.indexProxy && v.kind === "스윙") f.push("선물 기준 결과");
  return f;
}
function line(v: Verdict, t: Terciles, p: Profile): Line {
  const k = KEY_OF[v.ind];
  const x = k ? t[k] : null;
  const name = IND_LABEL[v.ind] ?? v.ind;
  const flags = flagsOf(v, p);
  if (x === null) return { text: `${name}: 판단할 자료가 아직 모자람`, tone: "na", flags };
  if (x === 1) return { text: `${name} 가운데 → ${OUT_LABEL[v.out]}에 뚜렷한 차이 없던 구간`, tone: "flat", flags };
  const d = x === 2 ? Math.sign(v.diff) : -Math.sign(v.diff);
  return {
    text: `${name} ${TER[x]} → 그 뒤 20일 ${iGa(OUT_LABEL[v.out])} ${d > 0 ? "높았던" : "낮았던"} 구간 (상위−하위 ${fmtDiff(v.out, v.diff)})`,
    tone: d > 0 ? "up" : "down",
    flags,
  };
}
export function readToday(p: Profile, t: Terciles): { day: Line[]; swing: Line[] } {
  return { day: p.dayRules.map((v) => line(v, t, p)), swing: p.swing.map((v) => line(v, t, p)) };
}
export function persistFor(kind: string, scope: string, ind: string): number | null {
  return RESULTS.persistence.find((x) => x.kind === kind && x.scope === scope && x.ind === ind)?.persist20 ?? null;
}
// 그 종목에 쓰는 지표(판정이 있는 것만), 차트 아래 패널에 그립니다.
export function keysFor(p: Profile): RegimeKey[] {
  const s = new Set<RegimeKey>();
  for (const v of [...p.dayRules, ...p.swing]) { const k = KEY_OF[v.ind]; if (k) s.add(k); }
  return Array.from(s);
}

// 4단계 운용 규칙 백테스트(비중 조절)로 그 범위의 샤프 비율이 좋아졌는지. helps: 전체와 네 시기 중 세 시기 이상에서 그대로보다 높음.
// helps: 같은 자료로 고르고 잰 4단계에서 좋아졌고(inSample), 시기 하나를 빼고 고른 규칙이 빼 둔 시기에서도
// 평균 샤프를 올리고 절반 이상에서 나았을 때(oos)만 true. 처음 보는 시기 결과가 없으면 4단계만 봅니다.
export type RuleCheck = {
  base: number; reduce: number; tilt: number; best: "줄이기" | "기울이기"; periodsBetter: number; inSample: boolean;
  oos: { secBetter: number; secMinusBase: number; n: number } | null; helps: boolean;
};
export function ruleCheck(kind: string, scope: string | null): RuleCheck | null {
  const o = RESULTS.stage4?.overlay?.filter((x) => x.kind === kind && x.scope === scope);
  if (!o?.length) return null;
  const sh = (mode: string, period: string) => o.find((x) => x.mode === mode && x.period === period)?.sharpe ?? NaN;
  const per = ["시기1", "시기2", "시기3", "시기4"];
  const cnt = (mode: string) => per.filter((p) => sh(mode, p) > sh("그대로", p)).length;
  const best = sh("기울이기", "전체") >= sh("줄이기", "전체") ? "기울이기" : "줄이기";
  const periodsBetter = cnt(best);
  const inSample = sh(best, "전체") > sh("그대로", "전체") && periodsBetter >= 3;
  const lo = RESULTS.stage5?.lopo?.find((x) => x.kind === kind && x.group === scope);
  const oos = lo ? { secBetter: lo.secBetter, secMinusBase: lo.secMinusBase, n: lo.n } : null;
  const helps = inSample && (!oos || (oos.secMinusBase > 0 && oos.secBetter >= 0.5));
  return { base: sh("그대로", "전체"), reduce: sh("줄이기", "전체"), tilt: sh("기울이기", "전체"), best, periodsBetter, inSample, oos, helps };
}

// 그 종목의 판단을 '규칙으로 써도 됨'과 '참고'로 나눕니다. 스윙은 그 섹터의 비중 조절 백테스트가 좋아졌을 때만 규칙용입니다.
// 지수 차트는 선물에서 검증한 규칙을 빌려 쓴 근사치라 늘 참고입니다(스윙 검증·규칙 백테스트는 연결선물로 했음).
export function swingIsRule(p: Profile): boolean {
  return !p.indexProxy && p.swing.length > 0 && !!ruleCheck("스윙", p.sector)?.helps;
}
// 아래 패널에서 굵게 그릴 지표(규칙용 스윙 판단에 쓰는 지표)
export function ruleKeys(p: Profile): RegimeKey[] {
  if (!swingIsRule(p)) return [];
  return Array.from(new Set(p.swing.map((v) => KEY_OF[v.ind]).filter(Boolean)));
}
