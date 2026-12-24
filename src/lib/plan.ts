// 첫 화면의 결론: 종목마다 이번 주 계약 수에 곱할 배수 하나.
// - fixed(계약 수를 고정): 변동성 비중. 국면은 따로 적기만 합니다. 둘을 곱하면 최대 낙폭이 커져 기준을 넘지 못했습니다(분석 12단계).
// - atr(이미 ATR·손절폭으로 계약 수를 정함): 변동성은 이미 반영돼 있으므로 주가지수 스윙의 국면 비중만(과열 0.5, 유리 1.5).
import type { OverviewRow, Side } from "./overview";
import type { VolSize } from "./volsize";
import { byMarket, futureName, tinyName } from "./labels";

export type Mode = "fixed" | "atr";
export const isMode = (v: unknown): v is Mode => v === "fixed" || v === "atr";
export type Act = "cut" | "add" | "keep";
export type PlanItem = {
  key: string;
  row: OverviewRow;
  name: string;
  futures: { id: string; name: string }[]; // 계약 수를 넣는 칸(코스피200과 미니처럼 여럿일 수 있음)
  coin: boolean;
  mult: number;
  prev: number | null; // 지난주 배수
  act: Act;
  day: boolean; // 나스닥100 데이
  cutOnly: boolean;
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
      key: r.id, row: r, name: r.judge ? r.judge.replace(/ 지수$/, "") : tinyName(r.label), coin: r.group === "코인",
      futures: g.map((x) => ({ id: x.id, name: x.trade ?? (x.judge ? futureName(x.label) : "") })),
      mult, prev: mode === "fixed" ? r.size!.prev ?? null : null, act: actOf(mult), day: false, cutOnly: r.sector === "농산",
    });
  }
  const ndx = rows.find((r) => r.id === "MNQ") ?? rows.find((r) => r.id === "IDX-NDX");
  if (mode === "fixed" && dayUs && ndx)
    out.push({ key: "NDX-DAY", row: ndx, name: "나스닥100 데이", futures: [{ id: "MNQ-DAY", name: "MNQ" }], coin: false, mult: dayUs.w, prev: dayUs.prev ?? null, act: actOf(dayUs.w), day: true, cutOnly: true });
  // 계좌(국내 선물 → 해외 선물 → 코인)끼리 모으고, 그 안에서는 많이 줄이는 것부터
  const acct = (p: PlanItem) => (p.row.group === "국내 선물" ? 0 : p.coin ? 2 : 1);
  return out.sort((a, b) => acct(a) - acct(b) || a.mult - b.mult);
}

// 한눈에 보기 표의 세 칸. 배수도 국면도 없는 섹터(에너지·통화·금리)는 뺍니다.
export type BoardItem = { key: string; name: string; r: OverviewRow; p: PlanItem | undefined; day: boolean };
export function boardColumns(rows: OverviewRow[], plan: PlanItem[]): { t: string; bal: boolean; items: BoardItem[] }[] {
  const by = new Map(plan.map((p) => [p.key, p]));
  const all: BoardItem[] = byMarket(rows.filter((r) => !r.twin && (r.size || r.side !== null))).map(([r]) => ({ key: r.id, r, p: by.get(r.id), day: false, name: r.judge ? r.judge.replace(/ 지수$/, "") : tinyName(r.label) }));
  const pick = (ss: string[]) => ss.flatMap((s) => all.filter((x) => x.r.sector === s));
  const day = plan.find((p) => p.day);
  return [
    { t: "주가지수", bal: true, items: [...pick(["주가지수"]), ...(day ? [{ key: day.key, name: "나스닥 데이", r: day.row, p: day, day: true }] : [])] },
    { t: "금속·농산·축산", bal: false, items: pick(["금속", "농산", "축산"]) },
    { t: "코인", bal: false, items: pick(["코인"]) },
  ].filter((c) => c.items.length);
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

export function whyOf(p: PlanItem, mode: Mode): string {
  if (mode === "atr") {
    const adx = p.row.pct.find((x) => x.key === "adx")?.r;
    const at = adx === null || adx === undefined ? "" : ` (ADX 위치 ${Math.round(adx * 100)})`;
    return { "-1": `추세가 과열${at}`, "0": `가운데 구간${at}`, "1": `추종에 유리한 구간${at}` }[String(p.row.side as Side)]!;
  }
  const x = 1 / p.mult;
  if (p.cutOnly && p.mult >= 1) return "늘리는 쪽은 검증을 통과하지 못해 1에서 멈춤";
  return p.act === "keep" ? "평소와 비슷하게 흔들림" : p.mult <= 0.25 ? "평소의 4배 넘게 흔들림" : `평소의 ${x.toFixed(1)}배로 흔들림`;
}

export function headline(plan: PlanItem[], mode: Mode, mine: boolean): { big: string; small: string } {
  if (!plan.length) return { big: "판단을 받지 못했습니다", small: "잠시 뒤 새로 고침을 눌러 주세요." };
  const cut = plan.filter((p) => p.act === "cut"), add = plan.filter((p) => p.act === "add");
  const who = mine ? "내 종목" : mode === "fixed" ? "" : "주가지수 스윙";
  const n = `${who ? `${who} ` : ""}${plan.length}개`;
  const far = (p: PlanItem) => Math.abs(Math.log(p.mult));
  const list = (xs: PlanItem[]) => [...xs].sort((a, b) => far(b) - far(a)).slice(0, 4).map((p) => `${p.name} ×${p.mult.toFixed(2)}`).join(", ") + (xs.length > 4 ? ` 외 ${xs.length - 4}개` : "");
  const big = cut.length ? `이번 주는 ${n} 가운데 ${cut.length}개의 계약 수를 줄일 때` : add.length ? `이번 주는 ${n} 가운데 ${add.length}개를 늘릴 여지가 있음` : `이번 주는 ${n} 모두 평소 계약 수 그대로`;
  const small = [cut.length ? `줄이기: ${list(cut)}.` : "", add.length ? `늘릴 여지: ${list(add)}.` : ""].filter(Boolean).join(" ") || "평소보다 크게 흔들리거나 과열인 종목이 없습니다.";
  return { big, small };
}
