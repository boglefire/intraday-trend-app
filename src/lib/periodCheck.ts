// 차트에 보이는 기간에서 이 종목에도 분석 결과가 맞았는지. 그날 뒤 20일을 쓰므로 지난 날에만 값이 있고,
// 날짜가 겹치게 세므로 t값은 내지 않고 날 수만 보여 줍니다.
import type { ChartData } from "./chartData";

export type Group = { avg: number | null; n: number };
export type PeriodCheck = { swing: { good: Group; hot: Group; mid: Group } | null; day: { up: Group; rest: Group } | null };
const MIN_DAYS = 10;
const g = (xs: number[]): Group => ({ avg: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null, n: xs.length });

export function periodCheck(d: Pick<ChartData, "side" | "s1" | "day" | "td" | "dayMarket" | "hasSwing">, from: number, to: number): PeriodCheck {
  const a = Math.max(0, from), b = Math.min(d.side.length - 1, to);
  let swing: PeriodCheck["swing"] = null, day: PeriodCheck["day"] = null;
  if (d.hasSwing) {
    const s: Record<string, number[]> = { "1": [], "-1": [], "0": [] };
    for (let i = a; i <= b; i++) if (d.side[i] !== null && d.s1[i] !== null) s[String(d.side[i])].push(d.s1[i]!);
    if (s["1"].length + s["-1"].length >= MIN_DAYS) swing = { good: g(s["1"]), hot: g(s["-1"]), mid: g(s["0"]) };
  }
  if (d.dayMarket) {
    const up: number[] = [], rest: number[] = [];
    for (let i = a; i <= b && i + 20 < d.td.length; i++) {
      if (d.day[i] === null) continue;
      const next = d.td.slice(i + 1, i + 21).filter((x): x is number => x !== null);
      if (next.length) (d.day[i]! > 0 ? up : rest).push(next.filter((x) => x !== 0).length / next.length);
    }
    if (up.length >= MIN_DAYS) day = { up: g(up), rest: g(rest) };
  }
  return { swing, day };
}

// 날짜 배열(오름차순)에서 from~to에 드는 첫·마지막 위치
export function indexRange(t: string[], from: string, to: string): [number, number] {
  let a = t.findIndex((x) => x >= from);
  if (a < 0) a = Math.max(0, t.length - 1);
  let b = t.findLastIndex((x) => x <= to);
  if (b < a) b = a;
  return [a, b];
}
