import { format } from "date-fns";
import type { Bar } from "./bars";

// 끝난 해는 다시 받지 않고(false), 올해와 막 끝난 해(다음 해 10일까지)는 1시간마다 새로 받습니다.
// 12월 마지막 거래일 시세가 다음 해 초에 올라오기 때문입니다.
export function revalidateFor(year: number, now: Date): number | false {
  const settled = new Date(year + 1, 0, 10);
  return now >= settled ? false : 3600;
}

type Loader = () => Promise<Bar[]>;

async function nextCache(fn: Loader, keyParts: string[], revalidate: number | false): Promise<Loader> {
  const { unstable_cache } = await import("next/cache");
  return unstable_cache(fn, keyParts, { revalidate });
}

// 출처가 오류를 내면 그 해는 저장하지 않습니다(unstable_cache는 던진 오류를 담지 않음).
// 출처는 "자료 없음"일 때만 빈 배열을 돌려줘야 합니다.
export async function loadRange(
  key: string,
  start: Date,
  end: Date,
  loadYear: (year: number) => Promise<Bar[]>,
  opts: { now?: Date; cache?: (fn: Loader, keyParts: string[]) => Loader; deadlineMs?: number; stamp?: string; earlier?: string[]; freshMs?: number; stored?: (year: number) => Bar[] } = {}
): Promise<{ bars: Bar[]; failedYears: number[] }> {
  // 함수 실행 시간(60초) 안에 답하도록, 이 시간까지 못 받은 해는 기다리지 않고 '못 받은 해'로 돌립니다.
  const deadlineMs = opts.deadlineMs ?? 45_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`not loaded within ${deadlineMs} ms`)), deadlineMs);
  });
  const now = opts.now ?? new Date();
  const years: number[] = [];
  for (let y = start.getFullYear(); y <= end.getFullYear(); y++) years.push(y);

  const results = await Promise.allSettled(
    years.map(async (y) => {
      const loader = () => loadYear(y);
      const ttl = revalidateFor(y, now);
      const cached = async (fn: Loader, parts: string[]) => (opts.cache ? opts.cache(fn, parts) : await nextCache(fn, parts, ttl))();
      const base = ["bars", key, String(y)];
      if (ttl === false || !opts.stamp) return Promise.race([cached(loader, base), deadline]);
      // 올해: 새 거래일 자료를 먼저 청하고, 늦거나 실패하면 마지막으로 저장된 자료로 답합니다(종목을 통째로 빼지 않게).
      const fresh = cached(loader, [...base, opts.stamp]);
      fresh.catch(() => {});
      let late: ReturnType<typeof setTimeout> | undefined;
      const slow = new Promise<never>((_, reject) => { late = setTimeout(() => reject(new Error("slow")), opts.freshMs ?? 20_000); });
      try {
        return await Promise.race([fresh, slow, deadline]);
      } catch (first) {
        for (const s of opts.earlier ?? []) {
          try { return await cached(async () => { throw new Error("not stored"); }, [...base, s]); } catch { /* 그 이름표로 저장된 것이 없음 */ }
        }
        if (first instanceof Error && first.message === "slow") return Promise.race([fresh, deadline]);
        throw first;
      } finally {
        clearTimeout(late);
      }
    })
  );
  clearTimeout(timer);

  const from = format(start, "yyyy-MM-dd");
  const to = format(end, "yyyy-MM-dd");
  const byDate = new Map<string, Bar>();
  const failedYears: number[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      for (const b of r.value) if (b.date >= from && b.date <= to) byDate.set(b.date, b);
    } else {
      console.error(`[bars] ${key} ${years[i]}:`, r.reason);
      // 파일에 저장된 날까지는 씁니다. 며칠 늦은 정도면 그대로 답하고, 많이 비면 못 받은 해로 알립니다.
      const kept = opts.stored?.(years[i]) ?? [];
      for (const b of kept) if (b.date >= from && b.date <= to) byDate.set(b.date, b);
      const last = kept.at(-1)?.date;
      if (!last || now.getTime() - Date.parse(last) > 10 * 86400_000) failedYears.push(years[i]);
    }
  });
  // 출처마다 순서가 다릅니다(data.go.kr는 최근부터, KIS는 월물별로). ATR·ADX는 앞날에서 이어 계산하므로 반드시 날짜순이어야 합니다.
  const bars = Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? -1 : 1));
  return { bars, failedYears };
}
