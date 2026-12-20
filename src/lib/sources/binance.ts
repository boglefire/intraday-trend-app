import type { Bar } from "../bars";
import { callToolRaw, type CallTool } from "../sonbal";
import { num, validBar, VIEW } from "./common";

// Binance 무기한 선물 일봉. 하루는 UTC 0시부터. 아직 끝나지 않은 오늘 봉은 뺍니다.
export async function loadBinanceYear(
  spec: { pair: string },
  year: number,
  call: CallTool = callToolRaw,
  now: Date = new Date()
): Promise<Bar[]> {
  const env = await call("get", {
    connector: "binance",
    path: "/fapi/v1/klines",
    params: { symbol: spec.pair, interval: "1d", startTime: Date.UTC(year, 0, 1), endTime: Date.UTC(year + 1, 0, 1) - 1, limit: 1500 },
    ...VIEW,
  });
  const rows = (env.data as unknown[][]) ?? [];
  const bars: Bar[] = [];
  for (const k of rows) {
    if (Number(k[6]) > now.getTime()) continue;
    const b = { date: new Date(Number(k[0])).toISOString().slice(0, 10), open: num(k[1]), high: num(k[2]), low: num(k[3]), close: num(k[4]) };
    if (b.date.startsWith(`${year}-`) && validBar(b)) bars.push(b);
  }
  return bars;
}
