// 파일: src/app/api/krx/route.ts

import { NextResponse } from "next/server";
import { isNitiBasis } from "@/lib/niti";
import { getSeries, SeriesError } from "@/lib/krx";

// 캐시가 빈 상태에서 여러 해를 처음 받을 때를 위한 여유. 못 받은 해는 45초에 끊어 안내합니다.
export const maxDuration = 60;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const asset = searchParams.get("asset");
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const maPeriod = parseInt(searchParams.get("maPeriod") ?? "", 10);

  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!asset || !startDate || !endDate || !day.test(startDate) || !day.test(endDate)) {
    return NextResponse.json({ error: "Missing required query parameters" }, { status: 400 });
  }
  // 너무 큰 값은 시작일 앞에서 받을 자료만 늘립니다.
  if (isNaN(maPeriod) || maPeriod < 1 || maPeriod > 250) {
    return NextResponse.json(
      { error: "Invalid maPeriod", details: "MA 주기는 1~250 사이여야 합니다." },
      { status: 400 }
    );
  }

  try {
    const b = searchParams.get("basis");
    const basis = isNitiBasis(b) ? b : searchParams.get("gap") === "1" ? "gap" : "original";
    const series = await getSeries(asset, startDate, endDate, maPeriod, { basis });
    // 받지 못한 해가 있으면 짧게만 담아 둡니다(곧 다시 시도).
    const maxAge = series.failedYears.length ? 60 : 3600;
    return NextResponse.json(series, {
      headers: { "Cache-Control": `public, s-maxage=${maxAge}, stale-while-revalidate=86400` },
    });
  } catch (error) {
    console.error("[API Error]", error);
    const status = error instanceof SeriesError ? error.status : 500;
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    return NextResponse.json({ error: "Failed to fetch data", details: message }, { status });
  }
}
