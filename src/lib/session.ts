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
    case "yahoo_months": return NY_FUTURES;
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

// 지금 나와 있어야 할 자료의 이름표. 그 시장의 새 거래일이 끝날 때마다 한 번 바뀝니다(평일만 셈, 휴장일은 따지지 않음).
// 올해 시세의 캐시 이름에 넣어, 장이 끝난 뒤 첫 요청이 어제 저장분을 그대로 받지 않게 합니다.
export function sessionStamp(s: SymbolSpec, now: Date = new Date()): string {
  const c = closeOf(s);
  if (!c) return now.toISOString().slice(0, 10); // 코인: UTC 0시(한국 9시)에 하루가 바뀜
  const [day, time] = localStamp(c.tz, now).split(" ");
  const d = new Date(`${day}T00:00:00Z`);
  if (time < c.at) d.setUTCDate(d.getUTCDate() - 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  const stamp = d.toISOString().slice(0, 10);
  // data.go.kr는 다음 영업일 오후 1시쯤 올라오므로 그때 한 번 더 새로 받습니다.
  return s.source.startsWith("datagokr") ? `${stamp}|${day}${time >= "13:20" ? "p" : "a"}` : stamp;
}
// 바로 앞 이름표들(가까운 것부터). 새 자료를 못 받을 때 마지막으로 저장된 자료를 찾는 데 씁니다.
export function earlierStamps(s: SymbolSpec, now: Date = new Date()): string[] {
  const cur = sessionStamp(s, now);
  const out: string[] = [];
  for (let h = 6; h <= 120; h += 6) {
    const x = sessionStamp(s, new Date(now.getTime() - h * 3600_000));
    if (x !== cur && !out.includes(x)) out.push(x);
  }
  return out.slice(0, 5);
}
