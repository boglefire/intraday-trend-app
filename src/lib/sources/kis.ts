import type { Bar } from "../bars";
import { callToolRaw, SonbalError, type CallTool } from "../sonbal";
import { num, validBar, VIEW } from "./common";

const MONTH_LETTERS = "FGHJKMNQUVXZ";

// 그 해의 월물과 다음 해 1~3월 월물. 코드는 <상품><월 글자><yy> (예: GXMH26).
export function contractsFor(product: string, months: string, year: number): string[] {
  const yy = (y: number) => String(y % 100).padStart(2, "0");
  const out: string[] = [];
  for (const l of months) out.push(`${product}${l}${yy(year)}`);
  for (const l of months) if (MONTH_LETTERS.indexOf(l) <= 2) out.push(`${product}${l}${yy(year + 1)}`);
  return out;
}

const expiryKey = (code: string) => {
  const l = code.at(-3)!;
  return 2000 + Number(code.slice(-2)) + (MONTH_LETTERS.indexOf(l) + 1) / 100;
};

// 한 월물의 일봉을 최근부터 거슬러 받습니다(QRY_TP P, 앞 답의 index_key). 그 해 1월 1일 앞이면 멈춥니다.
async function contractBars(code: string, exchange: string, year: number, call: CallTool): Promise<Bar[]> {
  const bars: Bar[] = [];
  let indexKey = "";
  for (let page = 0; page < 10; page++) {
    let env;
    try {
      env = await call("get", {
        connector: "kis",
        path: "/uapi/overseas-futureoption/v1/quotations/daily-ccnl",
        headers: page === 0 ? { tr_id: "HHDFC55020100" } : { tr_id: "HHDFC55020100", tr_cont: "N" },
        params: { SRS_CD: code, EXCH_CD: exchange, START_DATE_TIME: "", CLOSE_DATE_TIME: "", QRY_TP: page === 0 ? "Q" : "P", QRY_CNT: "120", QRY_GAP: "", INDEX_KEY: indexKey },
        ...VIEW,
      });
    } catch (e) {
      // KIS가 그 월물을 모름(아직 상장 전 등) = 자료 없음. 허브·토큰 문제는 그대로 올립니다.
      if (e instanceof SonbalError && e.cause === "upstream_error" && page === 0) return [];
      throw e;
    }
    const d = env.data as any;
    const rows: any[] = Array.isArray(d?.output2) ? d.output2 : [];
    for (const r of rows) {
      const ds: string = String(r.data_date ?? "").trim();
      const b = { date: `${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}`, open: num(r.open_price), high: num(r.high_price), low: num(r.low_price), close: num(r.last_price) };
      if (ds.length === 8 && validBar(b)) bars.push(b);
    }
    indexKey = String(d?.output1?.index_key ?? "").trim();
    const oldest = rows.map((r) => String(r.data_date)).sort()[0];
    if (!rows.length || !indexKey || !oldest || oldest < `${year}0101`) break;
  }
  return bars;
}

// 날마다 거래가 있는 가장 가까운 월물(근월물)을 이어 붙입니다.
export async function loadKisYear(
  spec: { product: string; exchange: string; months: string },
  year: number,
  call: CallTool = callToolRaw
): Promise<Bar[]> {
  const codes = contractsFor(spec.product, spec.months, year);
  const all = await Promise.all(codes.map((c) => contractBars(c, spec.exchange, year, call)));
  const best = new Map<string, { key: number; bar: Bar }>();
  all.forEach((bars, i) => {
    const key = expiryKey(codes[i]);
    for (const b of bars) {
      if (!b.date.startsWith(`${year}-`)) continue;
      const cur = best.get(b.date);
      if (!cur || key < cur.key) best.set(b.date, { key, bar: b });
    }
  });
  return Array.from(best.values(), (v) => v.bar);
}
