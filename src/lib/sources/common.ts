import type { Bar } from "../bars";

// KIS 값처럼 앞뒤 공백이 붙은 숫자 문자열도 받습니다.
export const num = (v: unknown): number => (typeof v === "number" ? v : parseFloat(String(v ?? "").trim()));

export function validBar(b: Bar): boolean {
  return [b.open, b.high, b.low, b.close].every((v) => Number.isFinite(v) && v > 0);
}

// Sonbal 답이 길면 앞부분만 오므로 항상 크게 받습니다(허용 최대).
export const VIEW = { fmt: "json", max_chars: 140000 } as const;
