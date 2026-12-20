import type { Bar } from "../bars";
import { callToolRaw, type CallTool } from "../sonbal";
import { num, pacer, validBar, VIEW } from "./common";

// 업비트 공식 한도: 캔들 조회는 IP당 초당 10회(docs.upbit.com/kr/reference/rate-limits, 2026-12-21 확인).
// 넘기면 429로 막고, Sonbal은 그 뒤 한동안 이 네트워크에서 부르지 않습니다.
// 간격은 함수 인스턴스마다 따로 세므로(여러 개가 동시에 뜰 수 있음) 넉넉히 0.35초(초당 약 3회)로 둡니다.
const paced = pacer(350);

// 업비트 원화 마켓 일봉. 하루는 한국 시간 9시부터. 한 번에 200개, 최신부터라 'to'로 거슬러 받습니다.
export async function loadUpbitYear(
  spec: { market: string },
  year: number,
  call: CallTool = callToolRaw,
  now: Date = new Date()
): Promise<Bar[]> {
  const yearEnd = new Date(`${year + 1}-01-01T09:00:00+09:00`);
  let to: string | undefined = now < yearEnd ? undefined : `${year + 1}-01-01T09:00:00+09:00`;
  const bars: Bar[] = [];
  for (let page = 0; page < 5; page++) {
    const env = await paced(() => call("upbit_candles", { market: spec.market, interval: "days", count: 200, ...(to ? { to } : {}), ...VIEW }));
    const rows = (env.data as any[]) ?? [];
    for (const c of rows) {
      const kst: string = c.candle_date_time_kst;
      const start = new Date(`${kst}+09:00`);
      if (start.getTime() + 86400_000 > now.getTime()) continue; // 진행 중인 봉
      const b = { date: kst.slice(0, 10), open: num(c.opening_price), high: num(c.high_price), low: num(c.low_price), close: num(c.trade_price) };
      if (b.date.startsWith(`${year}-`) && validBar(b)) bars.push(b);
    }
    const oldest = rows.at(-1)?.candle_date_time_kst as string | undefined;
    if (!oldest || rows.length < 200 || oldest.slice(0, 10) < `${year}-01-01`) break;
    to = `${oldest}+09:00`;
  }
  return bars.sort((a, b) => (a.date < b.date ? -1 : 1));
}
