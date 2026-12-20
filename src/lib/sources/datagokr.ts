import type { Bar } from "../bars";
import { callToolRaw, type CallTool } from "../sonbal";
import { fetchRetry, num, VIEW } from "./common";

// 국내 선물: 공공데이터포털 금융위원회_파생상품시세정보(data.go.kr), 자료는 2020-01-02부터.
// DATA_GO_KR_SERVICE_KEY가 있으면 직접(빠름), 없으면 Sonbal의 datagokr_derivative_price로 받습니다.
const DERIVATIVE_API =
  "https://apis.data.go.kr/1160100/GetDerivativeProductInfoService_V2/getStockFuturesPriceInfo_V2";
const PAGE_SIZE = 10000;

interface FuturesRow {
  basDt: string;
  prdCtg: string;
  itmsNm: string;
  clpr: string;
  mkp: string;
  hipr: string;
  lopr: string;
}

async function fetchPage(
  like: string,
  begin: string,
  end: string,
  pageNo: number,
  key: string
): Promise<{ total: number; rows: FuturesRow[] }> {
  const params = new URLSearchParams({
    serviceKey: key,
    resultType: "json",
    likeItmsNm: like,
    beginBasDt: begin,
    endBasDt: end,
    numOfRows: String(PAGE_SIZE),
    pageNo: String(pageNo),
  });
  const response = await fetchRetry(`${DERIVATIVE_API}?${params}`, {
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      `HTTP error! status: ${response.status} ${text.replace(/\s+/g, " ").slice(0, 200)}`
    );
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    // 키 오류 등은 JSON이 아닌 XML로 옵니다.
    throw new Error(`data.go.kr error: ${text.slice(0, 200)}`);
  }
  const header = data?.response?.header;
  if (header?.resultCode !== "00") {
    throw new Error(
      `data.go.kr error ${header?.resultCode}: ${header?.resultMsg}`
    );
  }
  const body = data.response.body;
  const item = body?.items?.item;
  const rows: FuturesRow[] = Array.isArray(item) ? item : item ? [item] : [];
  return { total: Number(body?.totalCount) || 0, rows };
}

async function fetchRange(
  like: string,
  begin: string,
  end: string,
  key: string
): Promise<FuturesRow[]> {
  const first = await fetchPage(like, begin, end, 1, key);
  const pages = Math.ceil(first.total / PAGE_SIZE);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
      fetchPage(like, begin, end, i + 2, key)
    )
  );
  return first.rows.concat(...rest.map((p) => p.rows));
}

// 날마다 만기가 가장 가까운(거래가 있었던) 주간 일반 선물 = 근월물을 고릅니다.
export function frontMonth(rows: FuturesRow[], prefix: string): Bar[] {
  const best = new Map<string, { expiry: string; row: FuturesRow }>();
  for (const row of rows) {
    if (row.prdCtg.includes("야간")) continue;
    const name = row.itmsNm.replace(/\s+/g, " ").trim();
    if (!name.startsWith(prefix + " ")) continue;
    const expiry = name.slice(prefix.length + 1);
    if (!/^\d{6}$/.test(expiry)) continue;
    const prices = [row.clpr, row.mkp, row.hipr, row.lopr];
    if (!prices.every((v) => parseFloat(v) > 0)) continue;
    const current = best.get(row.basDt);
    if (!current || expiry < current.expiry) {
      best.set(row.basDt, { expiry, row });
    }
  }
  return Array.from(best.values(), ({ row }) => ({
    date: `${row.basDt.slice(0, 4)}-${row.basDt.slice(4, 6)}-${row.basDt.slice(6, 8)}`,
    open: num(row.mkp),
    high: num(row.hipr),
    low: num(row.lopr),
    close: num(row.clpr),
  }));
}


export function directKey(): string | undefined {
  // Decoding 키를 받지만, Encoding 키(%2B 등)를 넣어도 풀어서 씁니다.
  const raw = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!raw) return undefined;
  return raw.includes("%") ? decodeURIComponent(raw) : raw;
}

const FIELDS = ["basDt", "prdCtg", "itmsNm", "clpr", "mkp", "hipr", "lopr"];

async function viaSonbal(like: string, begin: string, end: string, call: CallTool): Promise<FuturesRow[]> {
  const rows: FuturesRow[] = [];
  let offset: number | undefined;
  for (let part = 0; part < 50; part++) {
    const env = await call("datagokr_derivative_price", {
      like, start: begin, end, rows: PAGE_SIZE, all: true, fields: FIELDS, ...VIEW, ...(offset ? { offset } : {}),
    });
    const item = (env.data as any)?.response?.body?.items?.item;
    rows.push(...(Array.isArray(item) ? item : item ? [item] : []));
    offset = env.page?.next_offset;
    if (!offset) break;
  }
  return rows;
}

export async function loadDatagokrYear(
  spec: { like: string; prefix: string },
  year: number,
  call: CallTool = callToolRaw,
  opts: { useDirect?: boolean } = {}
): Promise<Bar[]> {
  const begin = `${year}0101`;
  const end = `${year + 1}0101`; // endBasDt는 그날을 빼고 셉니다
  const key = directKey();
  const useDirect = opts.useDirect ?? Boolean(key);
  const rows = useDirect && key ? await fetchRange(spec.like, begin, end, key) : await viaSonbal(spec.like, begin, end, call);
  return frontMonth(rows, spec.prefix).filter((b) => b.date.startsWith(`${year}-`));
}
