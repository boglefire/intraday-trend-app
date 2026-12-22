// 전체 현황 한 번에: 45종목의 마지막 거래일 판단. 브라우저가 종목마다 시계열을 받던 것을 서버 계산으로 바꾼 것입니다.
import { NextResponse } from "next/server";
import { cdnCache } from "@/lib/cacheHeaders";
import { format, sub } from "date-fns";
import { getSeries } from "@/lib/krx";
import { buildOverview, type OverviewPoint } from "@/lib/overview";

export const maxDuration = 60;

export async function GET(request: Request) {
  new URL(request.url); // 요청마다 실행(빌드할 때 미리 만들지 않게)
  const now = new Date();
  // 잔고 반영 판단은 자기 손익 곡선의 250일 백분위가 필요해 약 2년 반을 봅니다(끝난 해는 저장본).
  const start = format(sub(now, { months: 30 }), "yyyy-MM-dd");
  const end = format(now, "yyyy-MM-dd");
  const o = await buildOverview(async (id) => {
    const s = await getSeries(id, start, end, 20);
    return { points: s.points as unknown as OverviewPoint[], failedYears: s.failedYears };
  }, { now });
  // 못 받은 종목이 있으면 짧게만 담아 두고 곧 다시 시도합니다.
  const maxAge = o.errors.length ? 60 : 900;
  return NextResponse.json(o, { headers: cdnCache(maxAge) });
}
