// 파일: src/app/api/krx/route.ts

import { NextResponse } from "next/server";
import { getMarketDataAndNiti } from "@/lib/krx";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const asset = searchParams.get("asset");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const maPeriodStr = searchParams.get("maPeriod");

    if (!asset || !startDate || !endDate || !maPeriodStr) {
      return NextResponse.json(
        { error: "Missing required query parameters" },
        { status: 400 }
      );
    }

    const maPeriod = parseInt(maPeriodStr, 10);
    // 너무 큰 값은 시작일 앞에서 받을 자료만 늘립니다.
    if (isNaN(maPeriod) || maPeriod < 1 || maPeriod > 250) {
      return NextResponse.json(
        { error: "Invalid maPeriod", details: "MA 주기는 1~250 사이여야 합니다." },
        { status: 400 }
      );
    }

    const data = await getMarketDataAndNiti(
      asset,
      startDate,
      endDate,
      maPeriod
    );
    // 하루 한 번 바뀌는 자료라 Vercel CDN에 1시간 담아 둡니다.
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("[API Error]", error);
    const message =
      error instanceof Error ? error.message : "An unknown error occurred";
    return NextResponse.json(
      { error: "Failed to fetch data", details: message },
      { status: 500 }
    );
  }
}
