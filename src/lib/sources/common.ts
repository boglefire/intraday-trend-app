import type { Bar } from "../bars";

// KIS 값처럼 앞뒤 공백이 붙은 숫자 문자열도 받습니다.
export const num = (v: unknown): number => (typeof v === "number" ? v : parseFloat(String(v ?? "").trim()));

export function validBar(b: Bar): boolean {
  return [b.open, b.high, b.low, b.close].every((v) => Number.isFinite(v) && v > 0);
}

// Sonbal 답이 길면 앞부분만 오므로 항상 크게 받습니다(허용 최대).
export const VIEW = { fmt: "json", max_chars: 140000 } as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// data.go.kr는 초당 요청 수를 넘기면 429(코드 23)로 거절합니다. 잠깐 쉬었다 다시 보냅니다.
export async function fetchRetry(
  url: string,
  init: RequestInit,
  opts: { tries?: number; baseMs?: number; fetcher?: typeof fetch } = {}
): Promise<Response> {
  const tries = opts.tries ?? 5;
  const base = opts.baseMs ?? 700;
  const get = opts.fetcher ?? fetch;
  for (let k = 0; ; k++) {
    const res = await get(url, init);
    if (res.status !== 429 || k >= tries - 1) return res;
    await sleep(base * 2 ** k + Math.random() * base);
  }
}

// 같은 사이트에 한꺼번에 몰아 보내지 않도록 호출 시작 간격을 둡니다(예: 업비트는 초당 요청 수 제한).
export function pacer(gapMs: number) {
  let next = 0;
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + gapMs;
    if (at > now) await sleep(at - now);
    return fn();
  };
}
