// 차트에서 고를 수 있는 종목과 각 종목의 시세 출처.
// id는 화면 설정에 저장되는 값이라 바꾸지 않습니다(국내 5개는 예전 이름 그대로).
export type Group = "국내 선물" | "해외 선물" | "지수" | "코인";

// since: 쓸 수 있는 자료가 시작하는 해. 그 전 해는 받지 않습니다(없으면 2020).
//   끝난 해는 모든 종목을 저장된 시세 파일(data/backfill/bars.enc, 암호화)에서 읽습니다(src/lib/backfill.ts 참고).
//   Yahoo는 해마다 품질을 검사해(고가=저가 8% 미만, 시가=전날 종가 30% 미만, 시가·종가가 고저 범위 밖 2% 미만인 해가 그 뒤로 이어지는 첫해) 정했습니다(2026-12-21).
// trade: 시세는 원래 크기 선물로 보고 매매는 마이크로로 하는 종목의 매매 코드. past: 저장된 지난 시세가 다른 출처면 그 이름.
type Base = { id: string; label: string; group: Group; since?: number; trade?: string; past?: string };
export type SymbolSpec =
  | (Base & { source: "datagokr"; like: string; prefix: string })
  | (Base & { source: "yahoo"; ticker: string })
  | (Base & { source: "yahoo_months"; root: string; suffix: string; months: string })
  | (Base & { source: "kis"; product: string; exchange: string; months: string })
  | (Base & { source: "vndirect"; code: string })
  | (Base & { source: "datagokr_index"; index: string })
  | (Base & { source: "binance"; pair: string })
  | (Base & { source: "upbit"; market: string });

const QUARTERLY = "HMUZ";
const MONTHLY = "FGHJKMNQUVXZ";

export const SYMBOLS: SymbolSpec[] = [
  { id: "코스피200", since: 1998, label: "코스피200", group: "국내 선물", source: "datagokr", like: "코스피200 F", prefix: "코스피200 F" },
  { id: "미니코스피200", since: 2015, label: "미니코스피200", group: "국내 선물", source: "datagokr", like: "미니코스피 F", prefix: "미니코스피 F" },
  { id: "코스닥150", since: 2016, label: "코스닥150", group: "국내 선물", source: "datagokr", like: "코스닥150 F", prefix: "코스닥150 F" },
  { id: "미국달러", since: 1999, label: "미국달러", group: "국내 선물", source: "datagokr", like: "미국달러 F", prefix: "미국달러 F" },
  // 실제 종목명은 "10년국채   F 202703"처럼 공백이 여러 개라 검색어는 이름만 씁니다.
  { id: "10년국채", since: 2010, label: "10년국채", group: "국내 선물", source: "datagokr", like: "10년국채", prefix: "10년국채 F" },

  // CME 마이크로는 Yahoo에 과거 시세가 없어 같은 가격의 일반 계약 연속물을 씁니다.
  { id: "MES", since: 2005, label: "MES 마이크로 S&P500", group: "해외 선물", source: "yahoo", ticker: "ES=F" },
  { id: "MNQ", since: 2004, label: "MNQ 마이크로 나스닥100", group: "해외 선물", source: "yahoo", ticker: "NQ=F" },
  { id: "MYM", since: 2002, label: "MYM 마이크로 다우", group: "해외 선물", source: "yahoo", ticker: "YM=F" },
  // 원유·금·구리·은은 마이크로로 매매해도 시세는 원래 크기 선물(CL·GC·HG·SI)입니다. id는 저장된 화면 설정 때문에 그대로 둡니다.
  { id: "MCL", since: 2001, label: "CL WTI 원유", trade: "MCL", group: "해외 선물", source: "yahoo", ticker: "CL=F" },
  { id: "MGC", since: 2003, label: "GC 금", trade: "MGC", past: "예스트레이더 연결선물", group: "해외 선물", source: "yahoo", ticker: "GC=F" },
  // 구리·은: Yahoo 연속물(HG=F·SI=F)은 거래가 거의 없는 월물이 끼어 하루 폭이 실제의 1/3도 안 되는 날이 26~30%(2026년)입니다.
  // 그래서 지난 시세는 예스트레이더 연결선물로 저장해 두고, 그 뒤만 거래가 몰리는 월물(3·5·7·9·12월)을 Yahoo에서 받아 잇습니다.
  // (한국투자증권은 COMEX 시세를 신청한 계좌가 없어 원래 크기 은·구리를 주지 않습니다. 2026-12-22 확인)
  { id: "MHG", since: 2003, label: "HG 구리", trade: "MHG", past: "예스트레이더 연결선물", group: "해외 선물", source: "yahoo_months", root: "HG", suffix: "CMX", months: "HKNUZ" },
  { id: "NG", since: 2004, label: "NG 천연가스", group: "해외 선물", source: "yahoo", ticker: "NG=F" },
  { id: "ZL", since: 2012, label: "ZL 대두유", group: "해외 선물", source: "yahoo", ticker: "ZL=F" },
  { id: "ZM", since: 2012, label: "ZM 대두박", group: "해외 선물", source: "yahoo", ticker: "ZM=F" },
  { id: "ZW", since: 2012, label: "ZW 소맥", group: "해외 선물", source: "yahoo", ticker: "ZW=F" },
  { id: "ZS", since: 2010, label: "ZS 대두", group: "해외 선물", source: "yahoo", ticker: "ZS=F" },
  { id: "ZC", since: 2007, label: "ZC 옥수수", group: "해외 선물", source: "yahoo", ticker: "ZC=F" },
  { id: "HO", since: 2000, label: "HO 난방유", group: "해외 선물", source: "yahoo", ticker: "HO=F" },
  { id: "RB", since: 2007, label: "RB 휘발유", group: "해외 선물", source: "yahoo", ticker: "RB=F" },
  { id: "GF", since: 2011, label: "GF 육우", group: "해외 선물", source: "yahoo", ticker: "GF=F" },
  // Yahoo HE=F는 2017년부터 품질을 확인했습니다(그 전은 확인 안 함).
  { id: "HE", since: 2017, label: "HE 돈육", group: "해외 선물", source: "yahoo", ticker: "HE=F" },
  { id: "LE", since: 2012, label: "LE 생우", group: "해외 선물", source: "yahoo", ticker: "LE=F" },
  { id: "6J", since: 2002, label: "6J 엔화", group: "해외 선물", source: "yahoo", ticker: "6J=F" },
  { id: "GXM", label: "GXM 마이크로 DAX (Eurex)", group: "해외 선물", source: "kis", product: "GXM", exchange: "EUREX", months: QUARTERLY },
  { id: "OMK", label: "OMK 미니 닛케이225 (OSE)", group: "해외 선물", source: "kis", product: "OMK", exchange: "OSE", months: QUARTERLY },
  { id: "VN", label: "VN VN30 (HNX)", group: "해외 선물", source: "kis", product: "VN", exchange: "HNX", months: MONTHLY },
  { id: "SIL", since: 2003, label: "SI 은", trade: "SIL", past: "예스트레이더 연결선물", group: "해외 선물", source: "yahoo_months", root: "SI", suffix: "CMX", months: "HKNUZ" },

  // 선물의 기초 지수. 선물과 따로 고릅니다.
  // Yahoo ^KS200은 일봉 과거 시세가 없어 공공데이터포털 지수시세를 씁니다.
  { id: "IDX-KS200", since: 1997, label: "코스피200 지수", group: "지수", source: "datagokr_index", index: "코스피 200" },
  { id: "IDX-KQ150", since: 2016, label: "코스닥150 지수", group: "지수", source: "datagokr_index", index: "코스닥 150" },
  { id: "IDX-SPX", since: 2007, label: "S&P500 지수", group: "지수", source: "yahoo", ticker: "^GSPC" },
  { id: "IDX-NDX", since: 2000, label: "나스닥100 지수", group: "지수", source: "yahoo", ticker: "^NDX" },
  { id: "IDX-DJI", since: 2014, label: "다우 지수", group: "지수", source: "yahoo", ticker: "^DJI" },
  { id: "IDX-DAX", since: 1994, label: "DAX 지수", group: "지수", source: "yahoo", ticker: "^GDAXI" },
  { id: "IDX-N225", since: 1989, label: "닛케이225 지수", group: "지수", source: "yahoo", ticker: "^N225" },
  { id: "IDX-HSI", since: 1992, label: "항셍 지수", group: "지수", source: "yahoo", ticker: "^HSI" },
  { id: "IDX-TWII", since: 1997, label: "대만 가권 지수", group: "지수", source: "yahoo", ticker: "^TWII" },
  { id: "IDX-VN30", since: 2017, label: "VN30 지수", group: "지수", source: "vndirect", code: "VN30" },

  { id: "BTCUSDT", since: 2019, label: "BTCUSDT (Binance 선물)", group: "코인", source: "binance", pair: "BTCUSDT" },
  { id: "ETHUSDT", since: 2019, label: "ETHUSDT (Binance 선물)", group: "코인", source: "binance", pair: "ETHUSDT" },
  { id: "SOLUSDT", since: 2020, label: "SOLUSDT (Binance 선물)", group: "코인", source: "binance", pair: "SOLUSDT" },
  { id: "BNBUSDT", since: 2020, label: "BNBUSDT (Binance 선물)", group: "코인", source: "binance", pair: "BNBUSDT" },
  { id: "OPENAIUSDT", label: "OPENAIUSDT (Binance 선물)", group: "코인", source: "binance", pair: "OPENAIUSDT" },
  { id: "KRW-BTC", since: 2017, label: "btc (업비트 원화)", group: "코인", source: "upbit", market: "KRW-BTC" },
  { id: "KRW-ETH", since: 2017, label: "eth (업비트 원화)", group: "코인", source: "upbit", market: "KRW-ETH" },
  { id: "KRW-SOL", since: 2021, label: "sol (업비트 원화)", group: "코인", source: "upbit", market: "KRW-SOL" },
];

// 주가지수 선물 → 판단에 쓰는 지수(설계 17장). 연결선물은 월물을 갈아탈 때 가격 차이가 끼어들지만,
// 실제 매매는 월물을 갈아타므로 순수 움직임만 손익이 됩니다. 그래서 스윙 국면·손익 곡선·등락률은 지수로 냅니다.
export const JUDGE_INDEX: Record<string, string> = {
  코스피200: "IDX-KS200", 미니코스피200: "IDX-KS200", 코스닥150: "IDX-KQ150", MES: "IDX-SPX", MNQ: "IDX-NDX", MYM: "IDX-DJI",
  GXM: "IDX-DAX", OMK: "IDX-N225", VN: "IDX-VN30",
};
const JUDGED = new Set(Object.values(JUDGE_INDEX));
export const hasFuture = (id: string): boolean => JUDGED.has(id); // 같은 시장의 선물이 목록에 있는 지수

export const findSymbol = (id: string): SymbolSpec | undefined => SYMBOLS.find((s) => s.id === id);

export const sourceLabel = (s: SymbolSpec): string => (s.past ? `${s.past}, 최근은 ${liveLabel(s)}` : liveLabel(s));
function liveLabel(s: SymbolSpec): string {
  switch (s.source) {
    case "yahoo_months": return `Yahoo Finance ${s.root} 월물 (비공식)`;
    case "datagokr": return "data.go.kr 금융위원회 파생상품시세정보 (근월물)";
    case "yahoo": return `Yahoo Finance ${s.ticker} ${s.ticker.startsWith("^") ? "지수" : "연속물"} (비공식)`;
    case "kis": return `한국투자증권 해외선물 ${s.exchange} (근월물)`;
    case "vndirect": return `VNDirect ${s.code} 지수 일봉`;
    case "datagokr_index": return "data.go.kr 금융위원회 지수시세정보";
    case "binance": return "Binance 무기한 선물 일봉 (UTC)";
    case "upbit": return "업비트 원화 마켓 일봉 (KST 9시)";
  }
}

export const DEFAULT_SINCE = 2020;
export const firstYear = (s: SymbolSpec): number => s.since ?? DEFAULT_SINCE;
export const EARLIEST_YEAR = Math.min(...SYMBOLS.map(firstYear));
