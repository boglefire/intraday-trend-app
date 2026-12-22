// 검증 관문: 범위마다 세 단계를 차례로 통과했는지. ① 차이가 있었나 ② 비중 규칙으로 바꾸면 나아지나 ③ 처음 보는 시기에서도 나았나
import { RESULTS, ruleCheck, type RuleCheck } from "./regimeRules";

export type Gate = { kind: "스윙" | "데이"; scope: string; found: number; rc: RuleCheck | null; pass: [boolean, boolean | null, boolean | null] };
const SCOPES: [Gate["kind"], string][] = [["스윙", "주가지수"], ["스윙", "축산"], ["스윙", "금속"], ["스윙", "코인"], ["데이", "국내"], ["데이", "미국"], ["스윙", "에너지"], ["스윙", "농산"], ["스윙", "통화"], ["스윙", "금리"]];

export function gates(): Gate[] {
  return SCOPES.map(([kind, scope]) => {
    const found = RESULTS.verdicts.filter((v) => v.kind === kind && v.scope === scope && v.useful).length;
    const rc = found ? ruleCheck(kind, scope) : null;
    const second = rc ? rc.inSample : null;
    const third = rc?.oos ? rc.oos.secMinusBase > 0 && rc.oos.secBetter >= 0.5 : null;
    return { kind, scope, found, rc, pass: [found > 0, second, third] };
  });
}
