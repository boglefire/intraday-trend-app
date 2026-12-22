// 차트 화면용 응답: 날짜별 값은 열마다 배열로 줄여 보내고, 판단 문장은 서버에서 만들어 보냅니다.
// 그래서 브라우저는 분석 결과 파일(260KB)도 계산 코드도 받지 않습니다.
import { format, sub } from "date-fns";
import { getSeries } from "./krx";
import type { NitiBasis } from "./niti";
import type { RegimeKey } from "./regime";
import {
  IND_LABEL, daySignals, keysFor, persistFor, profileFor, readToday, ruleCheck, ruleKeys, swingIsRule, swingSide, type Line, type RuleCheck,
} from "./regimeRules";
import { KEY_LABEL } from "./labels";
import { sizeFor, sizeMode, type VolSize } from "./volsize";
import { findSymbol, firstYear, JUDGE_INDEX, type Group } from "./symbols";

export const SPANS = ["3y", "all"] as const;
export type Span = (typeof SPANS)[number];
export type Check = { kind: "스윙" | "데이"; rc: RuleCheck };
export type ChartData = {
  asset: string;
  label: string;
  group: Group;
  source: string;
  span: Span;
  firstYear: number;
  failedYears: number[];
  generatedAt: string;
  sector: string | null;
  judge: string | null; // 이 선물의 판단에 쓰는 지수 이름
  trade: string | null; // 마이크로 매매 코드(시세는 원래 크기 선물)
  dayMarket: "국내" | "미국" | null;
  dayHint: boolean;
  hasSwing: boolean;
  rule: boolean; // 스윙 판단을 규칙으로 써도 되는지
  keys: { key: RegimeKey; label: string; strong: boolean }[];
  now: { date: string; side: -1 | 0 | 1 | null; day: number | null; swing: Line[]; dayLines: Line[] } | null;
  size: VolSize | null; // 지금 변동성 비중. 검증을 통과한 섹터만
  sizeMode: "주마다" | "줄이기만" | null;
  w: (number | null)[]; // 날마다의 변동성 비중(통과한 섹터만, 아니면 빈 배열)
  checks: Check[];
  persist: { label: string; p: number }[];
  t: string[]; // 날짜
  c: number[]; // 종가
  side: (-1 | 0 | 1 | null)[];
  day: (number | null)[]; // 데이 판단 부호
  td: (number | null)[]; // 추세일 방향, 국면 자료가 없는 날은 null
  s1: (number | null)[]; // 그 뒤 20일 5일 채널 돌파 합(ATR)
  body: (number | null)[]; // 하루 몸통 ÷ ATR
  r: Partial<Record<RegimeKey, (number | null)[]>>; // 백분위 0~1
  v: Partial<Record<RegimeKey, (number | null)[]>>; // 지표 값
};

const rd = (v: number | null | undefined, d: number): number | null => (v === null || v === undefined || !Number.isFinite(v) ? null : Number(v.toFixed(d)));

export async function buildChart(id: string, span: Span, basis: NitiBasis = "original", now: Date = new Date(), opts: Parameters<typeof getSeries>[4] = {}): Promise<ChartData> {
  const spec = findSymbol(id);
  const from = findSymbol(JUDGE_INDEX[id] ?? id) ?? spec; // 자료가 시작하는 해는 판단에 쓰는 시세 기준
  const end = format(now, "yyyy-MM-dd");
  const start = span === "all" && from ? `${firstYear(from)}-01-01` : format(sub(now, { years: 3 }), "yyyy-MM-dd");
  const s = await getSeries(id, start, end, 20, { ...opts, basis });
  const p = profileFor(id);
  const keys = keysFor(p);
  const strong = new Set(ruleKeys(p));
  const pts = s.points;
  const last = pts.findLast((x) => x.rg);
  const read = last?.rg ? readToday(p, last.rg.t) : null;
  const checks: Check[] = [];
  const sw = p.swing.length ? ruleCheck("스윙", p.sector) : null;
  const dy = p.dayRules.length ? ruleCheck("데이", p.day) : null;
  if (sw) checks.push({ kind: "스윙", rc: sw });
  if (dy) checks.push({ kind: "데이", rc: dy });
  const mode = sizeMode("스윙", p.sector);
  const persist = new Map<string, number>();
  for (const [kind, vs] of [["스윙", p.swing], ["데이", p.dayRules]] as const)
    for (const v of vs) {
      const x = persistFor(kind, v.scope, v.ind);
      if (x !== null && !persist.has(IND_LABEL[v.ind])) persist.set(IND_LABEL[v.ind], x);
    }
  return {
    asset: id, label: spec!.label, group: spec!.group, source: s.source, span, firstYear: firstYear(from!), failedYears: s.failedYears, generatedAt: now.toISOString(),
    sector: p.sector, judge: p.judge, trade: spec!.trade ?? null, dayMarket: p.day, dayHint: p.dayHint, hasSwing: p.swing.length > 0, rule: swingIsRule(p),
    keys: keys.map((k) => ({ key: k, label: KEY_LABEL[k], strong: strong.has(k) })),
    now: last?.rg && read ? { date: last.time, side: swingSide(p, last), day: p.day ? daySignals(p, last.rg.t) : null, swing: read.swing, dayLines: read.day } : null,
    size: sizeFor(p.sector, s.size ?? null), sizeMode: mode,
    w: mode ? pts.map((x) => { const w = x.rg?.w; return w == null ? null : rd(mode === "줄이기만" ? Math.min(1, w) : w, 3); }) : [],
    checks, persist: Array.from(persist, ([label, x]) => ({ label, p: x })),
    t: pts.map((x) => x.time),
    c: pts.map((x) => Number(x.close.toPrecision(8))),
    side: pts.map((x) => swingSide(p, x)),
    day: pts.map((x) => (p.day && x.rg ? Math.sign(daySignals(p, x.rg.t)) : null)),
    td: pts.map((x) => (x.rg ? x.rg.td : null)),
    s1: pts.map((x) => rd(x.rg?.s1, 2)),
    body: pts.map((x) => rd(x.signed, 2)),
    r: Object.fromEntries(keys.map((k) => [k, pts.map((x) => rd(x.rg?.r[k], 3))])),
    v: Object.fromEntries(keys.map((k) => [k, pts.map((x) => rd(x.rg?.v[k], k === "adx" ? 1 : 3))])),
  };
}
