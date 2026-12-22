// 차트 한 종목. 기간은 3년(3y)과 전체(all) 두 가지만 받아 CDN에 오래 남게 하고, 화면의 기간 바꾸기는 받은 자료 안에서 합니다.
import { NextResponse } from "next/server";
import { cdnCache } from "@/lib/cacheHeaders";
import { buildChart, SPANS, type Span } from "@/lib/chartData";
import { isNitiBasis } from "@/lib/niti";
import { SeriesError } from "@/lib/krx";

export const maxDuration = 60;

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const asset = q.get("asset");
  const span = (q.get("span") ?? "3y") as Span;
  const basis = q.get("basis") ?? "original";
  if (!asset || !SPANS.includes(span) || !isNitiBasis(basis)) {
    return NextResponse.json({ error: "asset, span(3y·all), basis를 확인하세요." }, { status: 400 });
  }
  try {
    const d = await buildChart(asset, span, basis);
    const maxAge = d.failedYears.length ? 60 : 900;
    return NextResponse.json(d, { headers: cdnCache(maxAge) });
  } catch (error) {
    console.error("[series]", error);
    const status = error instanceof SeriesError ? error.status : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "알 수 없는 오류" }, { status });
  }
}
