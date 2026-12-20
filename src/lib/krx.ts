// 파일: src/lib/krx.ts (최종 수정본)

import { format, add, parse } from "date-fns";

export interface MarketData {
  TRD_DD: string;
  TDD_CLSPRC: string;
  TDD_OPNPRC: string;
  TDD_HGPRC: string;
  TDD_LWPRC: string;
}

export interface NitiData {
  time: string;
  close: number;
  value: number | null; // 일일 NITI
  ma: number | null; // NITI MA
  nitiMean: number | null; // NITI 평균값
}

// 시세 출처: 공공데이터포털 금융위원회_파생상품시세정보 (data.go.kr).
// KRX 정보데이터시스템(data.krx.co.kr)이 자동 요청을 403으로 막아 바꿨습니다.
// 자료는 2020-01-02부터 있고, 영업일 다음 날 오후에 올라옵니다.
// Vercel 환경 변수 DATA_GO_KR_SERVICE_KEY 에 일반 인증키(Decoding)를 넣어야 합니다.
const DERIVATIVE_API =
  "https://apis.data.go.kr/1160100/GetDerivativeProductInfoService_V2/getStockFuturesPriceInfo_V2";
const PAGE_SIZE = 10000;

// like: API 검색어, prefix: 근월물을 고를 일반 선물 종목명 앞부분(스프레드 제외)
const PRODUCTS: { [key: string]: { like: string; prefix: string } } = {
  코스피200: { like: "코스피200 F", prefix: "코스피200 F" },
  미니코스피200: { like: "미니코스피 F", prefix: "미니코스피 F" },
  코스닥150: { like: "코스닥150 F", prefix: "코스닥150 F" },
  미국달러: { like: "미국달러 F", prefix: "미국달러 F" },
  // 실제 종목명은 "10년국채   F 202703"처럼 공백이 여러 개라 검색어는 이름만 씁니다.
  "10년국채": { like: "10년국채", prefix: "10년국채 F" },
};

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
  const response = await fetch(`${DERIVATIVE_API}?${params}`, {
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

// 기간을 1년씩 나눠 동시에 받습니다. 한 해는 대개 한 쪽(1만 줄)에 들어가서,
// 긴 기간도 한 해를 받는 시간 정도면 끝납니다.
async function fetchFuturesRows(
  like: string,
  start: Date,
  endExclusive: Date,
  key: string
): Promise<FuturesRow[]> {
  const ranges: [string, string][] = [];
  for (let from = start; from < endExclusive; ) {
    const next = add(from, { years: 1 });
    const to = next < endExclusive ? next : endExclusive;
    ranges.push([format(from, "yyyyMMdd"), format(to, "yyyyMMdd")]);
    from = to;
  }
  const chunks = await Promise.all(
    ranges.map(([b, e]) => fetchRange(like, b, e, key))
  );
  return chunks.flat();
}

// 날마다 만기가 가장 가까운(거래가 있었던) 주간 일반 선물 = 근월물을 고릅니다.
function frontMonth(rows: FuturesRow[], prefix: string): MarketData[] {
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
    TRD_DD: `${row.basDt.slice(0, 4)}/${row.basDt.slice(4, 6)}/${row.basDt.slice(6, 8)}`,
    TDD_CLSPRC: row.clpr,
    TDD_OPNPRC: row.mkp,
    TDD_HGPRC: row.hipr,
    TDD_LWPRC: row.lopr,
  }));
}

function calculateNITI(
  data: MarketData[],
  atrPeriod = 20,
  maPeriod = 20
): NitiData[] {
  if (data.length === 0) return [];

  const parsedData = data
    .map((d) => ({
      date: parse(d.TRD_DD.split(" ")[0], "yyyy/MM/dd", new Date()),
      close: parseFloat(d.TDD_CLSPRC.replace(/,/g, "")),
      open: parseFloat(d.TDD_OPNPRC.replace(/,/g, "")),
      high: parseFloat(d.TDD_HGPRC.replace(/,/g, "")),
      low: parseFloat(d.TDD_LWPRC.replace(/,/g, "")),
    }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  let trHistory: number[] = [];
  // Wilder smoothing needs the previous day's ATR, which parsedData does not
  // hold: carry it across iterations.
  let prevAtr: number | null = null;
  const calculated = parsedData.map((current, i, all) => {
    if (i === 0) return { ...current, tr: 0, atr: null, niti: null };

    const high = current.high;
    const low = current.low;
    const prevClose = all[i - 1].close;
    const tr = Math.max(
      high - low,
      Math.abs(high - prevClose),
      Math.abs(low - prevClose)
    );
    trHistory.push(tr);

    let atr: number | null = null;
    if (i >= atrPeriod - 1) {
      if (i === atrPeriod - 1) {
        atr = trHistory.reduce((sum, val) => sum + val, 0) / atrPeriod;
      } else if (prevAtr) {
        atr = (prevAtr * (atrPeriod - 1) + tr) / atrPeriod;
      }
    }
    prevAtr = atr;

    const niti = atr ? Math.abs(current.close - current.open) / atr : null;
    return { ...current, tr, atr, niti };
  });

  // ★★★ NITI 평균값 계산 로직 ★★★
  const allNitiValues = calculated
    .map((d) => d.niti)
    .filter((n) => n !== null) as number[];
  const nitiMean =
    allNitiValues.length > 0
      ? allNitiValues.reduce((sum, val) => sum + val, 0) / allNitiValues.length
      : null;

  return calculated.map((current, i, all) => {
    let ma: number | null = null;
    // 최근 maPeriod일만 봅니다 (전체를 매번 자르지 않음).
    const validNitiInWindow = all
      .slice(Math.max(0, i - maPeriod + 1), i + 1)
      .map((d) => d.niti)
      .filter((n) => n !== null);

    if (validNitiInWindow.length === maPeriod) {
      ma =
        validNitiInWindow.reduce((sum, val) => sum + (val as number), 0) /
        maPeriod;
    }

    return {
      time: format(current.date, "yyyy-MM-dd"),
      close: current.close,
      value: current.niti,
      ma: ma,
      nitiMean: nitiMean,
    };
  });
}

export async function getMarketDataAndNiti(
  asset: string,
  startDateStr: string,
  endDateStr: string,
  maPeriod: number
): Promise<NitiData[]> {
  const product = PRODUCTS[asset];
  if (!product) throw new Error("Invalid asset");
  // Decoding 키를 받지만, Encoding 키(%2B 등)를 넣어도 풀어서 씁니다.
  const raw = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!raw) throw new Error("DATA_GO_KR_SERVICE_KEY is not set");
  const key = raw.includes("%") ? decodeURIComponent(raw) : raw;
  const startDate = parse(startDateStr, "yyyy-MM-dd", new Date());
  const endDate = parse(endDateStr, "yyyy-MM-dd", new Date());

  // ATR(20일)과 NITI MA(maPeriod일)가 시작일부터 채워지도록, 그만큼의 영업일을
  // 시작일 앞에서 더 받아 계산한 뒤 잘라 냅니다. 영업일→달력일은 넉넉히 1.5배 + 15일.
  const atrPeriod = 20;
  const warmupDays = Math.ceil((atrPeriod + maPeriod) * 1.5) + 15;
  const fetchStart = add(startDate, { days: -warmupDays });

  // endBasDt는 그날을 빼고 셉니다: 끝 날짜를 넣으려고 하루 더합니다.
  const rows = await fetchFuturesRows(
    product.like,
    fetchStart,
    add(endDate, { days: 1 }),
    key
  );
  const all = calculateNITI(frontMonth(rows, product.prefix), atrPeriod, maPeriod);
  const shown = all.filter((d) => d.time >= startDateStr);

  // 평균선은 화면에 보이는 기간의 일일 NITI로 다시 계산합니다.
  const values = shown
    .map((d) => d.value)
    .filter((v): v is number => v !== null);
  const nitiMean =
    values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : null;
  return shown.map((d) => ({ ...d, nitiMean }));
}
