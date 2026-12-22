// 분석 10단계(함께 잃는 위험)와 11단계(성적표를 언제 믿을 수 있나)의 집계값
import { RESULTS } from "./regimeRules";

export type Joint = { name: string; n: number; rho: number; eff: number; loseBad: number; loseNull: number; loseAll: number; weeks: number };
type Extra = {
  stage10?: { rho: number; pairs: number; sets: Joint[] };
  stage11?: { side: Record<string, [number, number]>; power: { years: number; windows: number; hit: number; rule: number }[] };
};
export const S10 = (RESULTS as unknown as Extra).stage10;
export const S11 = (RESULTS as unknown as Extra).stage11;
export const US3 = S10?.sets.find((s) => s.name === "미국 지수 3종") ?? null;
