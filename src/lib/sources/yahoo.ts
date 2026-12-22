import type { Bar } from "../bars";
import { callToolRaw, SonbalError, type CallTool } from "../sonbal";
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

const LETTERS = "FGHJKMNQUVXZ";
// 그날 거래가 몰리는 월물: 인도월 전달 25일쯤 다음 월물로 넘어갑니다(예스트레이더 연결선물이 2026년 11월 25일 무렵 바꾼 것과 같은 때).
// 0이면 그날의 월물, 1이면 그다음 월물.
export function activeMonth(root: string, months: string, date: string, ahead = 0): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 6);
  let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; // 다음 달부터 찾습니다
  for (let left = ahead; ; m++) {
    if (m > 11) { m -= 12; y++; }
    if (months.includes(LETTERS[m]) && left-- === 0) return `${root}${LETTERS[m]}${String(y % 100).padStart(2, "0")}`;
  }
}

// 월물별 일봉을 그날의 월물로 골라 잇습니다. 만기가 지난 월물은 Yahoo에서 사라지므로, 없으면 그다음 월물로 채웁니다.
// after: 이 날까지는 저장돼 있어 그 뒤만 필요하다는 뜻. 그동안의 월물과 다음 월물만 받습니다.
export async function loadYahooMonths(spec: { root: string; suffix: string; months: string }, year: number, now: Date = new Date(), after = "", call: CallTool = callToolRaw): Promise<Bar[]> {
  const today = now.toISOString().slice(0, 10), last = today < `${year}-12-31` ? today : `${year}-12-31`;
  const live = activeMonth(spec.root, spec.months, today);
  const codes = new Set<string>([live]);
  const first = after > `${year}-01-01` ? after : `${year}-01-01`;
  for (let t = Date.parse(first); t <= Date.parse(last); t += 5 * 86400_000) codes.add(activeMonth(spec.root, spec.months, new Date(t).toISOString().slice(0, 10)));
  codes.add(activeMonth(spec.root, spec.months, last)).add(activeMonth(spec.root, spec.months, last, 1));
  const by = new Map<string, Map<string, Bar>>();
  await Promise.all(Array.from(codes, async (code) => {
    try {
      by.set(code, new Map((await loadYahooYear({ ticker: `${code}.${spec.suffix}` }, year, call)).map((b) => [b.date, b])));
    } catch (e) {
      // 만기가 지나 사라진 월물(404)만 자료 없음으로 봅니다. 지금 거래되는 월물의 오류는 실패입니다.
      if (e instanceof SonbalError && /\b404\b/.test(e.message) && code !== live) return;
      throw e;
    }
  }));
  const dates = new Set(Array.from(by.values()).flatMap((m) => Array.from(m.keys())));
  const out: Bar[] = [];
  for (const date of Array.from(dates).sort()) {
    for (let k = 0; k < 6; k++) {
      const b = by.get(activeMonth(spec.root, spec.months, date, k))?.get(date);
      if (b) { out.push(b); break; }
    }
  }
  return out;
}
