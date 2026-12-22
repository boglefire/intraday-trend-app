// 계좌 단위 잔고 반영 판단: 종목마다의 판단(+1·0·−1)을 사용자가 넣은 비중으로 평균합니다.
import type { BalanceView } from "./overview";

export const ACCOUNTS = ["국내 선물", "해외 선물", "코인"] as const;
export type Account = (typeof ACCOUNTS)[number];
export type AccountRead = { account: Account; weight: number; cover: number; score: number; verdict: "none" | "norule" | "good" | "bad" | "mixed" };

export function readAccount(account: Account, items: { id: string; group: string; bal: BalanceView | null }[], weights: Record<string, number>): AccountRead {
  let weight = 0, used = 0, s = 0;
  for (const x of items) {
    const w = weights[x.id] ?? 0;
    if (x.group !== account || !(w > 0)) continue;
    weight += w;
    if (x.bal?.usable && x.bal.lines.length) { used += w; s += w * Math.sign(x.bal.score); }
  }
  const score = used ? s / used : 0;
  const verdict = !weight ? "none" : !used ? "norule" : score > 0.2 ? "good" : score < -0.2 ? "bad" : "mixed";
  return { account, weight, cover: weight ? used / weight : 0, score, verdict };
}
