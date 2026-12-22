import type { NitiBasis } from "@/lib/niti";
export type BasisId = NitiBasis;
export const BASIS_LABEL: Record<BasisId, string> = {
  original: "기본 몸통", trendday: "추세일 몸통", gap: "갭 포함 몸통", intraday: "범위 기준 몸통", clean: "깔끔한 몸통", body: "몸통 비율", wick: "꼬리 뺀 몸통",
};
