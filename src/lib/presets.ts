// 한 번에 불러오는 차트 묶음(기본 세트). asset은 symbols.ts의 id.
// 시장 국면 분석(2026-12-21)에 맞춰 데이 트레이딩 · 스윙 트레이딩 · 비교·참고로 나눕니다.
export type NitiMode = "signed" | "abs"; // 상승·하락 구분 / 크기만
export interface PresetChart {
  asset: string;
  maPeriod?: number;
  nitiMode?: NitiMode;
  basis?: "original" | "intraday" | "gap"; // 하루 몸통 막대의 계산 방식(niti.ts 참고)
}
export type PresetGroup = "데이 트레이딩" | "스윙 트레이딩" | "비교·참고";
export interface Preset {
  name: string;
  group: PresetGroup;
  note: string;
  charts: PresetChart[];
}

const each = (ids: string[], extra: Omit<PresetChart, "asset"> = {}) => ids.map((asset) => ({ asset, ...extra }));

export const DEFAULT_PRESET = "국내 대표";

export const PRESETS: Preset[] = [
  // 데이 판단이 나오는 시장: 국내 선물 4개와 나스닥100 지수(미국 정규장)
  { name: "국내 대표", group: "데이 트레이딩", note: "미니코스피200·코스닥150 (처음 화면)", charts: each(["미니코스피200", "코스닥150"]) },
  { name: "국내 선물 전체", group: "데이 트레이딩", note: "코스피200·미니·코스닥150·미국달러·10년국채", charts: each(["코스피200", "미니코스피200", "코스닥150", "미국달러", "10년국채"]) },
  { name: "미국 정규장", group: "데이 트레이딩", note: "나스닥100 지수로 판단, MNQ는 나란히 비교", charts: each(["IDX-NDX", "MNQ"]) },
  // 스윙 판단이 나오는 섹터: 주가지수(규칙)·금속·축산·코인(참고)
  { name: "섹터별 국면", group: "스윙 트레이딩", note: "규칙으로 쓸 수 있는 주가지수 선물: 코스피200·S&P500·나스닥100·다우·DAX·닛케이·VN30", charts: each(["코스피200", "MES", "MNQ", "MYM", "GXM", "OMK", "VN"]) },
  { name: "해외 주가지수 선물", group: "스윙 트레이딩", note: "S&P500·나스닥100·다우·DAX·닛케이·VN30", charts: each(["MES", "MNQ", "MYM", "GXM", "OMK", "VN"]) },
  { name: "금속·축산·코인(참고)", group: "스윙 트레이딩", note: "판정은 있지만 규칙으로는 나아지지 않은 섹터: 금·은·구리·생우·육우·돈육·BTC·ETH", charts: each(["MGC", "SIL", "MHG", "LE", "GF", "HE", "KRW-BTC", "KRW-ETH"]) },
  { name: "코인 원화", group: "스윙 트레이딩", note: "업비트 BTC·ETH·SOL", charts: each(["KRW-BTC", "KRW-ETH", "KRW-SOL"]) },
  { name: "코인 선물", group: "스윙 트레이딩", note: "Binance 무기한 BTC·ETH·SOL·BNB", charts: each(["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"]) },
  // 판정 없는 섹터와 비교용
  { name: "선물과 기초 지수", group: "비교·참고", note: "같은 시장의 선물과 지수를 나란히", charts: each(["코스피200", "IDX-KS200", "MES", "IDX-SPX", "MNQ", "IDX-NDX", "MYM", "IDX-DJI"]) },
  { name: "판정 없는 섹터", group: "비교·참고", note: "에너지·농산·통화(검증을 통과한 국면 지표 없음)", charts: each(["MCL", "NG", "HO", "RB", "ZS", "ZC", "ZL", "ZM", "ZW", "6J"]) },
  { name: "세계 지수", group: "비교·참고", note: "기초 지수 10개", charts: each(["IDX-KS200", "IDX-KQ150", "IDX-SPX", "IDX-NDX", "IDX-DJI", "IDX-DAX", "IDX-N225", "IDX-HSI", "IDX-TWII", "IDX-VN30"]) },
];
export const PRESET_GROUPS: PresetGroup[] = ["데이 트레이딩", "스윙 트레이딩", "비교·참고"];
