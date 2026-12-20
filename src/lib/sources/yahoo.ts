import type { Bar } from "../bars";
import { callToolRaw, type CallTool } from "../sonbal";
import { num, validBar, VIEW } from "./common";

// Yahoo 연속물(비공식). 마이크로 계약(MCL=F 등)은 과거 시세가 없어 같은 가격의 일반 계약(CL=F)을 씁니다.
export async function loadYahooYear(spec: { ticker: string }, year: number, call: CallTool = callToolRaw): Promise<Bar[]> {
  const period1 = Date.UTC(year, 0, 1) / 1000 - 86400;
  const period2 = Date.UTC(year + 1, 0, 1) / 1000 + 86400;
  const env = await call("yahoo_chart", { symbol: spec.ticker, period1, period2, interval: "1d", ...VIEW });
  const r = (env.data as any)?.chart?.result?.[0];
  const ts: number[] = r?.timestamp ?? [];
  const q = r?.indicators?.quote?.[0] ?? {};
  // 일봉 시각은 거래소 현지 0시라, 현지 시간대의 날짜가 거래일입니다.
  // meta.gmtoffset은 조회한 순간의 오프셋이라 서머타임 기간 봉을 하루 당기므로 쓰지 않습니다.
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: r?.meta?.exchangeTimezoneName ?? "UTC", year: "numeric", month: "2-digit", day: "2-digit" });
  const bars: Bar[] = [];
  ts.forEach((t, i) => {
    const date = day.format(new Date(t * 1000));
    const b = { date, open: num(q.open?.[i]), high: num(q.high?.[i]), low: num(q.low?.[i]), close: num(q.close?.[i]) };
    if (date.startsWith(`${year}-`) && validBar(b)) bars.push(b);
  });
  return bars;
}
