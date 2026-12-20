import type { Bar } from "../bars";
import { callToolRaw, type CallTool } from "../sonbal";
import { fetchRetry, num, validBar, VIEW } from "./common";
import { directKey } from "./datagokr";

// 국내 지수: 공공데이터포털 금융위원회_지수시세정보. 지수 이름은 idxNm 그대로(예: "코스피 200").
// DATA_GO_KR_SERVICE_KEY가 있으면 직접(이 서비스도 같은 키로 승인돼 있어야 함), 없으면 Sonbal.
const INDEX_API = "https://apis.data.go.kr/1160100/GetMarketIndexInfoService_V2/getStockMarketIndex_V2";

async function direct(index: string, begin: string, end: string, key: string): Promise<unknown> {
  const p = new URLSearchParams({ serviceKey: key, resultType: "json", idxNm: index, beginBasDt: begin, endBasDt: end, numOfRows: "400", pageNo: "1" });
  const res = await fetchRetry(`${INDEX_API}?${p}`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  if (!res.ok || !text.trim().startsWith("{")) throw new Error(`data.go.kr index HTTP ${res.status}: ${text.slice(0, 200)}`);
  const d = JSON.parse(text);
  const code = d?.response?.header?.resultCode;
  if (code && code !== "00") throw new Error(`data.go.kr index ${code}: ${d.response.header.resultMsg}`);
  return d;
}

export async function loadDatagokrIndexYear(
  spec: { index: string },
  year: number,
  call: CallTool = callToolRaw,
  opts: { useDirect?: boolean } = {}
): Promise<Bar[]> {
  const begin = `${year}0101`;
  const end = `${year + 1}0101`; // endBasDt는 그날을 빼고 셉니다
  const key = directKey();
  const useDirect = opts.useDirect ?? Boolean(key);
  const d: any =
    useDirect && key
      ? await direct(spec.index, begin, end, key)
      : (await call("datagokr_index_price", { index: spec.index, start: begin, end, rows: 400, ...VIEW })).data;
  const item = d?.response?.body?.items?.item;
  const rows: any[] = Array.isArray(item) ? item : item ? [item] : [];
  return rows
    .filter((r) => String(r.idxNm) === spec.index)
    .map((r) => {
      const s = String(r.basDt);
      return { date: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`, open: num(r.mkp), high: num(r.hipr), low: num(r.lopr), close: num(r.clpr) };
    })
    .filter((b) => b.date.startsWith(`${year}-`) && validBar(b))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}
