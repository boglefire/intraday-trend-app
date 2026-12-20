// 하루 시세 한 줄. date는 그 시장의 거래일(yyyy-MM-dd).
export interface Bar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}
