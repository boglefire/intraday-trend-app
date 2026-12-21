// 파일: src/app/api/bars/route.ts — 한 종목·한 해의 일봉 원자료(시·고·저·종)를 내보냅니다.
// 이 PC의 시세 DB를 만들고 해마다 이어 붙이는 데만 씁니다. 헤더 x-export-key에 BACKFILL_KEY의 SHA-256(hex)이 있어야 합니다.
import { NextResponse } from "next/server";
import { backfillKey, exportAllowed } from "@/lib/backfill";
import { findSymbol, sourceLabel } from "@/lib/symbols";
import { loadYearFor } from "@/lib/krx";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!exportAllowed(request.headers.get("x-export-key"), backfillKey())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const spec = findSymbol(searchParams.get("asset") ?? "");
  const year = parseInt(searchParams.get("year") ?? "", 10);
  if (!spec || !(year >= 1980 && year <= 2100)) return NextResponse.json({ error: "asset, year가 필요합니다." }, { status: 400 });
  try {
    const bars = await loadYearFor(spec, year);
    return NextResponse.json({ id: spec.id, year, source: sourceLabel(spec), bars }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: "Load failed", details: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
