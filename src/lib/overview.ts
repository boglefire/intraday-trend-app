// 전체 현황: 종목마다 마지막 거래일의 국면을 한 줄로 요약합니다(차트와 같은 판단 함수). 서버에서 계산합니다.
import type { Terciles } from "./regimeRules";
import { profileFor, swingSide, swingIsRule, daySignals, keysFor, ruleKeys } from "./regimeRules";
import type { RegimeKey } from "./regime";
import { symbolBalance, SCALE_STATE_LABEL, STAGE7, DIRS, type BalancePoint, type Dir } from "./scaleup";
import { sizeFor, sizeMode, type VolSize } from "./volsize";
import { forwardDays, scorecard, type FwdDay, type FwdPoint, type Scorecard } from "./scorecard";
import { US3 } from "./stages";
import { SYMBOLS, hasFuture, type Group, type SymbolSpec } from "./symbols";

export type OverviewPoint = { time: string; close: number; rg: { t: Terciles; r: Record<RegimeKey, number | null> } | null };
export type Side = -1 | 0 | 1;
export type BalanceView = { score: number; usable: boolean; lines: { label: string; ter: 0 | 1 | 2 | null; dir: number }[] };
export type OverviewRow = {
  id: string;
  label: string;
  group: Group;
  sector: string | null;
  judge: string | null; // 주가지수 선물: 판단·종가·등락률에 쓴 지수 이름
  trade: string | null; // 마이크로로 매매하는 종목의 매매 코드(시세는 원래 크기 선물)
  twin: boolean; // 같은 시장의 선물이 이미 있어 표에서는 뺄 지수
  dayHint: boolean; // 미국 주가지수 선물: 데이 판단은 나스닥100 지수로
  date: string;
  close: number;
  chg1: number | null; // 전 거래일 종가 대비 %
  chg20: number | null; // 20거래일 전 종가 대비 %
  side: Side | null; // 스윙: +1 유리, −1 과열, 0 보통, null 판단 없음
  rule: boolean; // 규칙으로 써도 되는 판단인지
  since: number; // 지금 스윙 판단이 이어진 거래일 수(오늘 포함)
  sinceFrom: string | null;
  prev: Side | null; // 바로 앞 판단(언제 무엇에서 바뀌었는지)
  day: number | null; // 데이: +면 추세일이 많아질 쪽, −면 잦아들 쪽, 데이 대상이 아니면 null
  pct: { key: RegimeKey; r: number | null; main: boolean }[]; // 판단에 쓰는 지표의 백분위(0~1)
  spark: number[]; // 최근 90거래일 종가를 0~100으로 맞춘 값(작은 추이 그림)
  ribbon: (Side | null)[]; // spark와 같은 날들의 스윙 판단(배경색)
  bal: Record<Dir, BalanceView | null> | null;
  size: VolSize | null; // 변동성에 맞춘 비중. 검증을 통과한 섹터만
};
export type OverviewError = { id: string; label: string; group: Group; sector: string | null; error: string };
export type Overview = {
  generatedAt: string;
  rows: OverviewRow[];
  errors: OverviewError[];
  forward: Scorecard; // 규칙을 정한 뒤에 생긴 자료만 센 성적(지수 10개)
  dayUs: VolSize | null; // 나스닥 데이의 변동성 비중(줄일 때만 검증을 통과)
  us3: { n: number; eff: number } | null; // 미국 지수 세 종목을 함께 할 때의 실질 종목 수
  usable: { group: string; dir: Dir }[]; // 잔고 반영 규칙을 쓸 만한 섹터·방향
};

const chg = (xs: { close: number }[], k: number): number | null => {
  const i = xs.length - 1;
  return i >= k && xs[i - k].close ? (xs[i].close / xs[i - k].close - 1) * 100 : null;
};

export const SPARK_DAYS = 90;
export function sparkOf(closes: number[]): number[] {
  const lo = Math.min(...closes), hi = Math.max(...closes);
  return closes.map((c) => (hi > lo ? Math.round(((c - lo) / (hi - lo)) * 100) : 50));
}

export function summarize(spec: Pick<SymbolSpec, "id" | "label" | "group" | "trade">, points: OverviewPoint[], size: VolSize | null = null): OverviewRow | null {
  const pts = points.filter((p) => p.rg);
  const last = pts.at(-1);
  if (!last?.rg) return null;
  const profile = profileFor(spec.id);
  const side = swingSide(profile, last);
  let since = 0;
  let sinceFrom: string | null = null;
  let prev: Side | null = null;
  if (side !== null) {
    for (let i = pts.length - 1; i >= 0; i--) {
      const s = swingSide(profile, pts[i]);
      if (s !== side) { prev = s; break; }
      since++;
      sinceFrom = pts[i].time;
    }
  }
  const all = points.filter((p) => Number.isFinite(p.close));
  const main = new Set(ruleKeys(profile));
  const full = points as unknown as BalancePoint[];
  const hasPnl = last.rg && "sd" in last.rg;
  const bal = hasPnl
    ? (Object.fromEntries(DIRS.map((d) => {
        const b = symbolBalance(spec.id, profile.sector, d, full);
        return [d, b && { score: b.score, usable: b.usable, lines: b.lines.map((l) => ({ label: SCALE_STATE_LABEL[l.v.state], ter: l.ter, dir: l.dir })) }];
      })) as Record<Dir, BalanceView | null>)
    : null;
  return {
    id: spec.id, label: spec.label, group: spec.group, sector: profile.sector, judge: profile.judge, trade: spec.trade ?? null, twin: hasFuture(spec.id), dayHint: profile.dayHint,
    date: last.time, close: last.close, chg1: chg(all, 1), chg20: chg(all, 20),
    side, rule: swingIsRule(profile), since, sinceFrom, prev,
    day: profile.day ? daySignals(profile, last.rg.t) : null,
    pct: keysFor(profile).map((k) => ({ key: k, r: last.rg!.r[k] ?? null, main: main.has(k) })),
    spark: sparkOf(all.slice(-SPARK_DAYS).map((p) => p.close)),
    ribbon: all.slice(-SPARK_DAYS).map((p) => swingSide(profile, p)),
    bal, size: sizeFor(profile.sector, size),
  };
}

// 모든 종목을 한 번에. 한 종목이 실패하거나 늦어도 나머지는 돌려줍니다.
export async function buildOverview(
  load: (id: string) => Promise<{ points: OverviewPoint[]; failedYears: number[]; size?: VolSize | null }>,
  opts: { concurrency?: number; deadlineMs?: number; now?: Date; symbols?: SymbolSpec[] } = {}
): Promise<Overview> {
  const symbols = opts.symbols ?? SYMBOLS;
  const queue = symbols.map((s, i) => ({ s, i }));
  const out: (OverviewRow | OverviewError)[] = new Array(symbols.length);
  const fwd: FwdDay[][] = [];
  const fail = (s: SymbolSpec, error: string): OverviewError => ({ id: s.id, label: s.label, group: s.group, sector: profileFor(s.id).sector, error });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<"late">((r) => { timer = setTimeout(() => r("late"), opts.deadlineMs ?? 50_000); });
  const work = async () => {
    for (let x = queue.shift(); x; x = queue.shift()) {
      try {
        const r = await load(x.s.id);
        const row = summarize(x.s, r.points, r.size);
        if (x.s.group === "지수" && row) fwd[x.i] = forwardDays(r.points as unknown as FwdPoint[]);
        // 올해를 못 받았으면 마지막 날이 작년 말이라 '지금 판단'이 아닙니다.
        const thisYear = (opts.now ?? new Date()).getFullYear();
        out[x.i] = r.failedYears.includes(thisYear) ? fail(x.s, "올해 시세를 받지 못했습니다") : row ?? fail(x.s, "국면을 판단할 자료가 아직 모자랍니다");
      } catch (e) {
        out[x.i] = fail(x.s, e instanceof Error ? e.message : String(e));
      }
    }
  };
  await Promise.race([Promise.all(Array.from({ length: opts.concurrency ?? 8 }, work)), deadline]);
  clearTimeout(timer);
  queue.length = 0;
  const done = symbols.map((s, i) => out[i] ?? fail(s, "시간 안에 받지 못했습니다"));
  const ndx = done.find((r): r is OverviewRow => r.id === "IDX-NDX" && !("error" in r))?.size;
  return {
    generatedAt: (opts.now ?? new Date()).toISOString(),
    rows: done.filter((r): r is OverviewRow => !("error" in r)),
    errors: done.filter((r): r is OverviewError => "error" in r),
    dayUs: ndx && sizeMode("데이", "미국") ? { ...ndx, w: Math.min(1, ndx.w), prev: ndx.prev ? Math.min(1, ndx.prev) : null } : null,
    us3: US3 && { n: US3.n, eff: US3.eff },
    forward: scorecard(fwd.filter(Boolean)),
    usable: (STAGE7.usable ?? []).filter((u) => u.kind === "스윙").map((u) => ({ group: u.group, dir: u.dir })),
  };
}
