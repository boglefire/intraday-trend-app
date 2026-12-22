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
// 만기월이 지났거나 다음 달까지인 월물은 상장돼 있었어야 합니다. 이런 월물의 오류는 "자료 없음"이 아니라 실패입니다.
function mustExist(code: string, now: Date): boolean {
  const y = 2000 + Number(code.slice(-2));
  const m = MONTH_LETTERS.indexOf(code.at(-3)!);
  return y * 12 + m <= now.getUTCFullYear() * 12 + now.getUTCMonth() + 1;
}

// 한 월물은 두 해에 걸쳐 쓰입니다(예: GXMH26은 2025년 12월과 2026년 3월). 해마다 따로 받지 않도록
// 월물의 전체 일봉을 한 번 받아 10분 동안 같은 프로세스 안에서 나눠 씁니다.
const MEMO_MS = 10 * 60_000;
const memos = new WeakMap<CallTool, Map<string, { at: number; p: Promise<Bar[]> }>>();
function contractBarsShared(code: string, exchange: string, call: CallTool, now: Date): Promise<Bar[]> {
  let memo = memos.get(call);
  if (!memo) memos.set(call, (memo = new Map()));
  const key = `${exchange}|${code}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < MEMO_MS) return hit.p;
  const p = settledContract(code, exchange, call, now);
  memo.set(key, { at: Date.now(), p });
  p.catch(() => memo!.delete(key)); // 실패는 남기지 않습니다
  return p;
}

// 만기 달이 두 달 넘게 지난 월물은 더 바뀌지 않으므로 한 번만 받아 계속 씁니다(해마다 만기 월물 여러 개를 매번 다시 받지 않게).
export function isSettled(code: string, now: Date): boolean {
  const y = 2000 + Number(code.slice(-2)), m = MONTH_LETTERS.indexOf(code.at(-3)!);
  return y * 12 + m + 2 <= now.getUTCFullYear() * 12 + now.getUTCMonth();
}
async function settledContract(code: string, exchange: string, call: CallTool, now: Date): Promise<Bar[]> {
  if (call !== callToolRaw || !isSettled(code, now)) return contractBars(code, exchange, call, now);
  const { unstable_cache } = await import("next/cache");
  return unstable_cache(() => contractBars(code, exchange, call, now), ["kis-contract", "v1", exchange, code], { revalidate: false })();
}

async function contractBars(code: string, exchange: string, call: CallTool, now: Date): Promise<Bar[]> {
  const bars: Bar[] = [];
  let indexKey = "";
  // 한 번에 40일까지만 옵니다(120을 청하면 그 120일 중 가장 오래된 40일만 줌). 최근부터 거슬러 받습니다.
  for (let page = 0; page < 20; page++) {
    let env;
    try {
      env = await call("get", {
        connector: "kis",
        path: "/uapi/overseas-futureoption/v1/quotations/daily-ccnl",
        headers: page === 0 ? { tr_id: "HHDFC55020100" } : { tr_id: "HHDFC55020100", tr_cont: "N" },
        params: { SRS_CD: code, EXCH_CD: exchange, START_DATE_TIME: "", CLOSE_DATE_TIME: "", QRY_TP: page === 0 ? "Q" : "P", QRY_CNT: "40", QRY_GAP: "", INDEX_KEY: indexKey },
        ...VIEW,
      });
    } catch (e) {
      // KIS가 그 월물을 모름(아직 상장 전 등) = 자료 없음. 허브·토큰 문제는 그대로 올립니다.
      if (e instanceof SonbalError && e.cause === "upstream_error" && page === 0 && !mustExist(code, now)) return [];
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
    const oldest = rows.map((r) => String(r.data_date ?? "").trim()).sort()[0];
    if (!rows.length || !indexKey || !oldest) break; // 월물이 상장된 날까지 거슬러 받습니다
  }
  return bars;
}

// 날마다 거래가 있는 가장 가까운 월물(근월물)을 이어 붙입니다.
export async function loadKisYear(
  spec: { product: string; exchange: string; months: string },
  year: number,
  call: CallTool = callToolRaw,
  now: Date = new Date()
): Promise<Bar[]> {
  const codes = contractsFor(spec.product, spec.months, year);
  const all = await Promise.all(codes.map((c) => contractBarsShared(c, spec.exchange, call, now)));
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
