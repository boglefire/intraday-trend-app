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
  opts: { now?: Date; cache?: (fn: Loader) => Loader } = {}
): Promise<{ bars: Bar[]; failedYears: number[] }> {
  const now = opts.now ?? new Date();
  const years: number[] = [];
  for (let y = start.getFullYear(); y <= end.getFullYear(); y++) years.push(y);

  const results = await Promise.allSettled(
    years.map(async (y) => {
      const loader = () => loadYear(y);
      const run = opts.cache
        ? opts.cache(loader)
        : await nextCache(loader, ["bars", key, String(y)], revalidateFor(y, now));
      return run();
    })
  );

  const from = format(start, "yyyy-MM-dd");
  const to = format(end, "yyyy-MM-dd");
  const bars: Bar[] = [];
  const failedYears: number[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      for (const b of r.value) if (b.date >= from && b.date <= to) bars.push(b);
    } else {
      console.error(`[bars] ${key} ${years[i]}:`, r.reason);
      failedYears.push(years[i]);
    }
  });
  return { bars, failedYears };
}
