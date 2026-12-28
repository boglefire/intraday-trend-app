// 첫 화면의 결론: 종목마다 이번 주 계약 수에 곱할 배수 하나.
// - fixed(계약 수를 고정): 변동성 비중. 국면은 따로 적기만 합니다. 둘을 곱하면 최대 낙폭이 커져 기준을 넘지 못했습니다(분석 12단계).
// - atr(이미 ATR·손절폭으로 계약 수를 정함): 변동성은 이미 반영돼 있으므로 주가지수 스윙의 국면 비중만(과열 0.5, 유리 1.5).
import type { OverviewRow, Side } from "./overview";
import type { VolSize } from "./volsize";
import { byMarket, futureName, market } from "./labels";

export type Mode = "fixed" | "atr";
export const isMode = (v: unknown): v is Mode => v === "fixed" || v === "atr";
export type Act = "cut" | "add" | "keep";
export type PlanItem = {
  key: string;
  row: OverviewRow;
  code: string; // 매매하는 종목 코드. 없으면 빈 글자
  name: string;
  futures: { id: string; name: string }[]; // 계약 수를 넣는 칸(코스피200과 미니처럼 여럿일 수 있음)
  coin: boolean;
  mult: number;
  prev: number | null; // 지난주 배수
  act: Act;
  day: boolean; // 나스닥100 데이
  cutOnly: boolean;
  byRegime: boolean; // 배수가 변동성이 아니라 추세 국면에서 나옴
};
export const REGIME_MULT: Record<string, number> = { "-1": 0.5, "0": 1, "1": 1.5 };
export const actOf = (m: number): Act => (m < 0.9 ? "cut" : m > 1.1 ? "add" : "keep");

export function buildPlan(rows: OverviewRow[], dayUs: VolSize | null, mode: Mode): PlanItem[] {
  const out: PlanItem[] = [];
  for (const g of byMarket(rows.filter((r) => !r.twin))) {
    const r = g[0];
    const mult = mode === "fixed" ? r.size?.w ?? null : r.rule && r.side !== null ? REGIME_MULT[String(r.side)] : null;
    if (mult === null) continue;
    out.push({
      key: r.id, row: r, ...market(r), coin: r.group === "코인",
      futures: g.map((x) => ({ id: x.id, name: x.trade ?? (x.judge ? futureName(x.label) : "") })),
      mult, prev: mode === "fixed" ? r.size!.prev ?? null : null, act: actOf(mult), day: false, cutOnly: r.sector === "농산", byRegime: mode === "atr",
    });
  }
  const ndx = rows.find((r) => r.id === "MNQ") ?? rows.find((r) => r.id === "IDX-NDX");
  if (mode === "fixed" && dayUs && ndx)
    out.push({ key: "NDX-DAY", row: ndx, code: "MNQ 데이", name: "나스닥100 데이", futures: [{ id: "MNQ-DAY", name: "MNQ" }], coin: false, mult: dayUs.w, prev: dayUs.prev ?? null, act: actOf(dayUs.w), day: true, cutOnly: true, byRegime: false });
  // 계좌(국내 선물 → 해외 선물 → 코인)끼리 모으고, 그 안에서는 많이 줄이는 것부터
  const acct = (p: PlanItem) => (p.row.group === "국내 선물" ? 0 : p.coin ? 2 : 1);
  return out.sort((a, b) => acct(a) - acct(b) || a.mult - b.mult);
}

// 평소 계약 수 → 이번 주 계약 수. '평소대로'(0.9~1.1)면 그대로 두고, 아니면 선물은 내림, 코인은 소수 셋째 자리까지.
export function contracts(base: number, mult: number, coin: boolean): { raw: number; n: number } {
  if (actOf(mult) === "keep") return { raw: base, n: base };
  const raw = base * mult, k = coin ? 1000 : 1;
  return { raw, n: Math.floor(raw * k + 1e-9) / k };
}
export const isContracts = (v: unknown): v is Record<string, number> =>
  !!v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => typeof x === "number" && x > 0);
export const isMine = (p: PlanItem, c: Record<string, number>) => p.futures.some((f) => c[f.id] > 0);

// 배수를 할 일로: 0.62 → "38% 줄이기"
export function adjustText(mult: number): string {
  const act = actOf(mult), n = Math.round(Math.abs(1 - mult) * 100);
  return act === "cut" ? `${n}% 줄이기` : act === "add" ? `${n}% 늘리기` : "평소대로";
}

export function whyOf(p: PlanItem): string {
  const was = p.prev !== null && Math.abs(p.prev - p.mult) >= 0.05 ? ` 지난주: ${adjustText(p.prev)}.` : "";
  if (p.byRegime) return { "-1": "추세 국면이 과열입니다.", "0": "추세 국면이 보통입니다.", "1": "추세 국면이 유리합니다." }[String(p.row.side as Side)]!;
  if (p.cutOnly && p.mult >= 1) return `늘리는 쪽은 효과가 확인되지 않아 줄일 때만 조절합니다.${was}`;
  return `${p.act === "keep" ? "평소와 비슷하게 흔들립니다." : p.mult <= 0.25 ? "평소의 4배 넘게 흔들립니다." : `평소의 ${(1 / p.mult).toFixed(1)}배로 흔들립니다.`}${was}`;
}

export function headline(plan: PlanItem[], mode: Mode, mine: boolean): { big: string; small: string } {
  if (!plan.length) return { big: "판단을 받지 못했습니다", small: "잠시 뒤 새로 고침을 눌러 주세요." };
  const cut = plan.filter((p) => p.act === "cut").length, add = plan.filter((p) => p.act === "add").length;
  const who = mine ? "내 종목 " : "";
  return {
    big: cut ? `이번 주는 ${who}${cut}개의 계약 수를 줄이세요` : add ? `이번 주는 ${who}${add}개의 계약 수를 늘려도 됩니다` : `이번 주는 ${who}모두 평소 계약 수대로 하세요`,
    small: mode === "fixed" ? "평소보다 크게 흔들리는 종목은 계약 수를 줄여, 하루에 흔들리는 금액을 비슷하게 맞춥니다."
      : "변동성은 이미 계약 수에 들어 있으니, 주가지수 스윙만 추세 국면에 따라 조절합니다.",
  };
}
