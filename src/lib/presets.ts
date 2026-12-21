// 한 번에 불러오는 차트 묶음(기본 세트). asset은 symbols.ts의 id.
export type NitiMode = "signed" | "abs"; // 상승·하락 구분 / 크기만
export interface PresetChart {
  asset: string;
  maPeriod?: number;
  nitiMode?: NitiMode;
  basis?: "original" | "intraday" | "gap"; // 계산 방식(niti.ts 참고)
}
export interface Preset {
  name: string;
  note: string;
  charts: PresetChart[];
}

const each = (ids: string[], extra: Omit<PresetChart, "asset"> = {}) => ids.map((asset) => ({ asset, ...extra }));

export const DEFAULT_PRESET = "국내 대표";

export const PRESETS: Preset[] = [
  { name: "국내 대표", note: "처음 화면과 같은 두 차트", charts: each(["미니코스피200", "코스닥150"]) },
  { name: "섹터별 국면", note: "국면 판정이 있는 섹터 대표: 코스피200·나스닥100 지수·ES·금·생우·BTC", charts: each(["코스피200", "IDX-NDX", "MES", "MGC", "LE", "KRW-BTC"]) },
  { name: "국내 선물 전체", note: "코스피200·미니·코스닥150·달러·10년국채", charts: each(["코스피200", "미니코스피200", "코스닥150", "미국달러", "10년국채"]) },
  { name: "미국 지수 선물", note: "S&P500·나스닥100·다우 마이크로", charts: each(["MES", "MNQ", "MYM"]) },
  { name: "선물과 기초 지수", note: "선물과 그 지수를 나란히", charts: each(["미니코스피200", "IDX-KS200", "MES", "IDX-SPX", "GXM", "IDX-DAX", "OMK", "IDX-N225"]) },
  { name: "아시아·유럽", note: "DAX·닛케이·VN30 선물과 항셍 지수", charts: each(["GXM", "OMK", "VN", "IDX-HSI"]) },
  { name: "원자재", note: "에너지·금속·곡물·축산", charts: each(["MCL", "NG", "MGC", "MHG", "ZL", "ZM", "ZW", "LE"]) },
  { name: "통화·금리", note: "원/달러·엔화·10년국채", charts: each(["미국달러", "6J", "10년국채"]) },
  { name: "세계 지수", note: "기초 지수 9개", charts: each(["IDX-KS200", "IDX-KQ150", "IDX-SPX", "IDX-NDX", "IDX-DJI", "IDX-DAX", "IDX-N225", "IDX-HSI", "IDX-VN30"]) },
  { name: "코인 선물", note: "Binance 무기한 선물", charts: each(["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "OPENAIUSDT"]) },
  { name: "업비트 원화", note: "btc·eth·sol", charts: each(["KRW-BTC", "KRW-ETH", "KRW-SOL"]) },
  { name: "추세 강도만(크기만 보기)", note: "방향 없이 크기만 보는 막대", charts: each(["미니코스피200", "MES", "BTCUSDT"], { nitiMode: "abs" }) },
  { name: "계산 방식 비교", note: "같은 종목을 NITI·장중 NITI·갭 포함 NITI로 나란히", charts: [{ asset: "미니코스피200" }, { asset: "미니코스피200", basis: "intraday" }, { asset: "미니코스피200", basis: "gap" }, { asset: "MES" }, { asset: "MES", basis: "intraday" }, { asset: "MES", basis: "gap" }] },
  { name: "긴 이동평균(MA 60)", note: "느린 흐름 비교", charts: each(["미니코스피200", "MES", "MNQ", "BTCUSDT"], { maPeriod: 60 }) },
];
