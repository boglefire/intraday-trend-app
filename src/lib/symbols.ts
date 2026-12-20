// 차트에서 고를 수 있는 종목과 각 종목의 시세 출처.
// id는 화면 설정에 저장되는 값이라 바꾸지 않습니다(국내 5개는 예전 이름 그대로).
export type Group = "국내 선물" | "해외 선물" | "지수" | "코인";

type Base = { id: string; label: string; group: Group };
export type SymbolSpec =
  | (Base & { source: "datagokr"; like: string; prefix: string })
  | (Base & { source: "yahoo"; ticker: string })
  | (Base & { source: "kis"; product: string; exchange: string; months: string })
  | (Base & { source: "vndirect"; code: string })
  | (Base & { source: "datagokr_index"; index: string })
  | (Base & { source: "binance"; pair: string })
  | (Base & { source: "upbit"; market: string });

const QUARTERLY = "HMUZ";
const MONTHLY = "FGHJKMNQUVXZ";

export const SYMBOLS: SymbolSpec[] = [
  { id: "코스피200", label: "코스피200", group: "국내 선물", source: "datagokr", like: "코스피200 F", prefix: "코스피200 F" },
  { id: "미니코스피200", label: "미니코스피200", group: "국내 선물", source: "datagokr", like: "미니코스피 F", prefix: "미니코스피 F" },
  { id: "코스닥150", label: "코스닥150", group: "국내 선물", source: "datagokr", like: "코스닥150 F", prefix: "코스닥150 F" },
  { id: "미국달러", label: "미국달러", group: "국내 선물", source: "datagokr", like: "미국달러 F", prefix: "미국달러 F" },
  // 실제 종목명은 "10년국채   F 202703"처럼 공백이 여러 개라 검색어는 이름만 씁니다.
  { id: "10년국채", label: "10년국채", group: "국내 선물", source: "datagokr", like: "10년국채", prefix: "10년국채 F" },

  // CME 마이크로는 Yahoo에 과거 시세가 없어 같은 가격의 일반 계약 연속물을 씁니다.
  { id: "MES", label: "MES 마이크로 S&P500", group: "해외 선물", source: "yahoo", ticker: "ES=F" },
  { id: "MNQ", label: "MNQ 마이크로 나스닥100", group: "해외 선물", source: "yahoo", ticker: "NQ=F" },
  { id: "MYM", label: "MYM 마이크로 다우", group: "해외 선물", source: "yahoo", ticker: "YM=F" },
  { id: "MCL", label: "MCL 마이크로 WTI 원유", group: "해외 선물", source: "yahoo", ticker: "CL=F" },
  { id: "MGC", label: "MGC 마이크로 금", group: "해외 선물", source: "yahoo", ticker: "GC=F" },
  { id: "MHG", label: "MHG 마이크로 구리", group: "해외 선물", source: "yahoo", ticker: "HG=F" },
  { id: "NG", label: "NG 천연가스", group: "해외 선물", source: "yahoo", ticker: "NG=F" },
  { id: "ZL", label: "ZL 대두유", group: "해외 선물", source: "yahoo", ticker: "ZL=F" },
  { id: "ZM", label: "ZM 대두박", group: "해외 선물", source: "yahoo", ticker: "ZM=F" },
  { id: "ZW", label: "ZW 소맥", group: "해외 선물", source: "yahoo", ticker: "ZW=F" },
  { id: "LE", label: "LE 생우", group: "해외 선물", source: "yahoo", ticker: "LE=F" },
  { id: "6J", label: "6J 엔화", group: "해외 선물", source: "yahoo", ticker: "6J=F" },
  { id: "GXM", label: "GXM 마이크로 DAX (Eurex)", group: "해외 선물", source: "kis", product: "GXM", exchange: "EUREX", months: QUARTERLY },
  { id: "OMK", label: "OMK 미니 닛케이225 (OSE)", group: "해외 선물", source: "kis", product: "OMK", exchange: "OSE", months: QUARTERLY },
  { id: "VN", label: "VN VN30 (HNX)", group: "해외 선물", source: "kis", product: "VN", exchange: "HNX", months: MONTHLY },

  // 선물의 기초 지수. 선물과 따로 고릅니다.
  // Yahoo ^KS200은 일봉 과거 시세가 없어 공공데이터포털 지수시세를 씁니다.
  { id: "IDX-KS200", label: "코스피200 지수", group: "지수", source: "datagokr_index", index: "코스피 200" },
  { id: "IDX-KQ150", label: "코스닥150 지수", group: "지수", source: "datagokr_index", index: "코스닥 150" },
  { id: "IDX-SPX", label: "S&P500 지수", group: "지수", source: "yahoo", ticker: "^GSPC" },
  { id: "IDX-NDX", label: "나스닥100 지수", group: "지수", source: "yahoo", ticker: "^NDX" },
  { id: "IDX-DJI", label: "다우 지수", group: "지수", source: "yahoo", ticker: "^DJI" },
  { id: "IDX-DAX", label: "DAX 지수", group: "지수", source: "yahoo", ticker: "^GDAXI" },
  { id: "IDX-N225", label: "닛케이225 지수", group: "지수", source: "yahoo", ticker: "^N225" },
  { id: "IDX-HSI", label: "항셍 지수", group: "지수", source: "yahoo", ticker: "^HSI" },
  { id: "IDX-VN30", label: "VN30 지수", group: "지수", source: "vndirect", code: "VN30" },

  { id: "BTCUSDT", label: "BTCUSDT (Binance 선물)", group: "코인", source: "binance", pair: "BTCUSDT" },
  { id: "ETHUSDT", label: "ETHUSDT (Binance 선물)", group: "코인", source: "binance", pair: "ETHUSDT" },
  { id: "SOLUSDT", label: "SOLUSDT (Binance 선물)", group: "코인", source: "binance", pair: "SOLUSDT" },
  { id: "BNBUSDT", label: "BNBUSDT (Binance 선물)", group: "코인", source: "binance", pair: "BNBUSDT" },
  { id: "OPENAIUSDT", label: "OPENAIUSDT (Binance 선물)", group: "코인", source: "binance", pair: "OPENAIUSDT" },
  { id: "KRW-BTC", label: "btc (업비트 원화)", group: "코인", source: "upbit", market: "KRW-BTC" },
  { id: "KRW-ETH", label: "eth (업비트 원화)", group: "코인", source: "upbit", market: "KRW-ETH" },
  { id: "KRW-SOL", label: "sol (업비트 원화)", group: "코인", source: "upbit", market: "KRW-SOL" },
];

export const findSymbol = (id: string): SymbolSpec | undefined => SYMBOLS.find((s) => s.id === id);

export function sourceLabel(s: SymbolSpec): string {
  switch (s.source) {
    case "datagokr": return "data.go.kr 금융위원회 파생상품시세정보 (근월물)";
    case "yahoo": return `Yahoo Finance ${s.ticker} ${s.ticker.startsWith("^") ? "지수" : "연속물"} (비공식)`;
    case "kis": return `한국투자증권 해외선물 ${s.exchange} (근월물)`;
    case "vndirect": return `VNDirect ${s.code} 지수 일봉`;
    case "datagokr_index": return "data.go.kr 금융위원회 지수시세정보";
    case "binance": return "Binance 무기한 선물 일봉 (UTC)";
    case "upbit": return "업비트 원화 마켓 일봉 (KST 9시)";
  }
}
