// 아직 끝나지 않은 하루의 봉을 가려냅니다. Yahoo·KIS·VNDirect는 장중에도 오늘 봉을 돌려주는데,
// 그 봉으로 국면(ADX·몸통 등)을 판단하면 장이 끝날 때까지 판단이 계속 흔들립니다. 그날 장이 끝난 봉만 씁니다.
import type { SymbolSpec } from "./symbols";

type Close = { tz: string; at: string }; // at: 그 시장 현지 시각 HH:mm (정규 마감 + 시세 지연 여유 20분)

const NY_FUTURES: Close = { tz: "America/New_York", at: "17:20" }; // CME·CBOT·NYMEX 거래일 끝
const YAHOO_INDEX: Record<string, Close> = {
  "^N225": { tz: "Asia/Tokyo", at: "15:50" },
  "^HSI": { tz: "Asia/Hong_Kong", at: "16:30" },
  "^TWII": { tz: "Asia/Taipei", at: "13:50" },
  "^GDAXI": { tz: "Europe/Berlin", at: "17:55" },
};
const US_INDEX: Close = { tz: "America/New_York", at: "16:20" };
const KIS: Record<string, Close> = {
  EUREX: { tz: "Europe/Berlin", at: "22:20" },
  OSE: { tz: "Asia/Tokyo", at: "16:05" },
  HNX: { tz: "Asia/Ho_Chi_Minh", at: "15:05" },
  CME: NY_FUTURES,
};

// 마감을 따질 필요가 없는 출처(코인은 출처 쪽에서 이미 끝난 봉만 받음)는 null
export function closeOf(s: SymbolSpec): Close | null {
  switch (s.source) {
    case "yahoo": return s.ticker.startsWith("^") ? YAHOO_INDEX[s.ticker] ?? US_INDEX : NY_FUTURES;
    case "kis": return KIS[s.exchange] ?? NY_FUTURES;
    case "vndirect": return { tz: "Asia/Ho_Chi_Minh", at: "15:20" };
    case "datagokr":
    case "datagokr_index": return { tz: "Asia/Seoul", at: "16:05" };
    default: return null;
  }
}

export function localStamp(tz: string, now: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((x) => [x.type, x.value])
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export function onlyFinished<T extends { date: string }>(s: SymbolSpec, bars: T[], now: Date = new Date()): T[] {
  const c = closeOf(s);
  if (!c) return bars;
  const stamp = localStamp(c.tz, now);
  return bars.filter((b) => `${b.date} ${c.at}` <= stamp);
}
