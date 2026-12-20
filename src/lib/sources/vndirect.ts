import type { Bar } from "../bars";
import { num, validBar } from "./common";

// 베트남 VN30 지수: VNDirect 공개 시세(키 없음, 2017-08부터). 앱 서버에서 바로 부릅니다.
const API = "https://api-finfo.vndirect.com.vn/v4/vnmarket_prices";

export async function loadVndirectYear(
  spec: { code: string },
  year: number,
  get: (url: string) => Promise<Response> = (u) => fetch(u, { cache: "no-store", signal: AbortSignal.timeout(20_000) })
): Promise<Bar[]> {
  const q = `code:${spec.code}~date:gte:${year}-01-01~date:lte:${year}-12-31`;
  const url = `${API}?sort=date:asc&size=400&fields=date,open,high,low,close&q=${encodeURIComponent(q)}`;
  const res = await get(url);
  if (!res.ok) throw new Error(`VNDirect HTTP ${res.status}`);
  const rows: any[] = (await res.json())?.data ?? [];
  return rows
    .map((r) => ({ date: String(r.date), open: num(r.open), high: num(r.high), low: num(r.low), close: num(r.close) }))
    .filter((b) => b.date.startsWith(`${year}-`) && validBar(b));
}
