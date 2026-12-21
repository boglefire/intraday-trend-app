// 전체 현황: 종목마다 마지막 거래일의 국면을 한 줄로 요약합니다(차트와 같은 판단 함수를 씁니다).
import type { Terciles } from "./regimeRules";
import { profileFor, swingSide, swingIsRule, daySignals, keysFor, ruleKeys, type Profile } from "./regimeRules";
import type { RegimeKey } from "./regime";

export type OverviewPoint = { time: string; close: number; rg: { t: Terciles; r: Record<RegimeKey, number | null> } | null };
export type OverviewRow = {
  asset: string;
  profile: Profile;
  date: string;
  close: number;
  chg20: number | null; // 20거래일 전 종가 대비 %
  side: -1 | 0 | 1 | null; // 스윙: +1 유리, −1 과열, 0 보통, null 판단 없음
  rule: boolean; // 규칙으로 써도 되는 판단인지
  since: number; // 지금 스윙 판단이 이어진 거래일 수(오늘 포함)
  sinceFrom: string | null;
  day: number | null; // 데이: +면 추세일이 많아질 쪽, −면 잦아들 쪽, 데이 대상이 아니면 null
  pct: { key: RegimeKey; r: number | null; main: boolean }[]; // 판단에 쓰는 지표의 백분위(0~1)
};

export function summarize(asset: string, points: OverviewPoint[]): OverviewRow | null {
  const pts = points.filter((p) => p.rg);
  const last = pts.at(-1);
  if (!last?.rg) return null;
  const profile = profileFor(asset);
  const side = swingSide(profile, last);
  let since = 0;
  let sinceFrom: string | null = null;
  if (side !== null) {
    for (let i = pts.length - 1; i >= 0; i--) {
      if (swingSide(profile, pts[i]) !== side) break;
      since++;
      sinceFrom = pts[i].time;
    }
  }
  const all = points.filter((p) => Number.isFinite(p.close));
  const i = all.length - 1;
  const chg20 = i >= 20 && all[i - 20].close ? (all[i].close / all[i - 20].close - 1) * 100 : null;
  const main = new Set(ruleKeys(profile));
  const keys = keysFor(profile);
  return {
    asset, profile, date: last.time, close: last.close, chg20, side, rule: swingIsRule(profile), since, sinceFrom,
    day: profile.day ? daySignals(profile, last.rg.t) : null,
    pct: keys.map((k) => ({ key: k, r: last.rg!.r[k] ?? null, main: main.has(k) })),
  };
}

// 화면에 섹터를 보여 주는 순서: 규칙이 있는 섹터 → 참고 판단이 있는 섹터 → 판정 없는 섹터
export const SECTOR_ORDER = ["주가지수", "금속", "축산", "코인", "에너지", "농산", "통화", "금리"];
