// 파일: src/app/api/backtest/route.ts — 한 종목의 NITI 백테스트(2001년부터, 늦게 시작하는 종목은 그 해부터 오늘까지)
import { NextResponse } from "next/server";
import { format } from "date-fns";
import { getBacktest, SeriesError } from "@/lib/krx";

export const maxDuration = 60;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const asset = searchParams.get("asset");
  const maPeriod = parseInt(searchParams.get("maPeriod") ?? "20", 10);
  if (!asset) return NextResponse.json({ error: "Missing asset" }, { status: 400 });
  if (isNaN(maPeriod) || maPeriod < 1 || maPeriod > 250) {
    return NextResponse.json({ error: "Invalid maPeriod", details: "MA 주기는 1~250 사이여야 합니다." }, { status: 400 });
  }
  try {
    // extra=1: '더 보기'의 계산 방식 4가지까지 함께 계산합니다.
    const r = await getBacktest(asset, maPeriod, format(new Date(), "yyyy-MM-dd"), { extra: searchParams.get("extra") === "1" });
    return NextResponse.json(r, {
      headers: { "Cache-Control": `public, s-maxage=${r.failedYears.length ? 60 : 3600}, stale-while-revalidate=86400` },
    });
  } catch (error) {
    console.error("[backtest]", error);
    const status = error instanceof SeriesError ? error.status : 500;
    return NextResponse.json({ error: "Backtest failed", details: error instanceof Error ? error.message : String(error) }, { status });
  }
}
