"use client";
// 국면 지도: 주가지수마다 놓인 칸이 판단이고, 칸 안의 자리는 ADX가 최근 250거래일 가운데 어디쯤인지입니다.
// ADX가 가운데일 때는 효율비가 판단을 가르므로, 칸은 ADX 값이 아니라 판단을 따릅니다.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { OverviewRow } from "@/lib/overview";
import { tinyName } from "@/lib/labels";

const LANE = 38;
export function placeLanes(items: { x: number; w: number; zone?: number }[], width: number): { left: number; lane: number }[] {
  const ends: number[] = [];
  return items.map(({ x, w, zone: z }) => {
    // 이름표가 옆 칸으로 넘어가면 판단을 잘못 읽으므로, 들어갈 수 있으면 자기 칸 안에 둡니다.
    const zone = z ?? Math.min(2, Math.floor(x * 3 + 1e-9)), a = (zone * width) / 3 + 4, b = ((zone + 1) * width) / 3 - 4 - w;
    const left = Math.max(0, Math.min(b >= a ? Math.min(Math.max(x * width - 10, a), b) : a, width - w));
    let lane = ends.findIndex((e) => left >= e + 6);
    if (lane < 0) lane = ends.push(0) - 1;
    ends[lane] = left + w;
    return { left, lane };
  });
}

export default function RegimeMap({ rows }: { rows: OverviewRow[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const items = rows
    .map((r) => ({ r, x: r.pct.find((p) => p.key === "adx")?.r ?? null }))
    .filter((i): i is { r: OverviewRow; x: number } => i.x !== null && i.r.side !== null)
    .sort((a, b) => b.r.side! - a.r.side! || a.x - b.x);
  const names = items.map((i) => tinyName(i.r.label));
  const spots = placeLanes(items.map((i, k) => ({ x: i.x, zone: 1 - i.r.side!, w: (width >= 560 ? 56 : 34) + [...names[k]].reduce((s, c) => s + (c.charCodeAt(0) > 255 ? 14 : 8.5), 0) })), width);
  const lanes = Math.max(1, ...spots.map((s) => s.lane + 1));
  const zones = [
    { t: "추종 유리", c: "bg-good-soft text-good", more: "" },
    { t: "보통", c: "bg-raised text-ink-2", more: "" },
    { t: "과열", c: "bg-hot-soft text-hot", more: " · 비중 줄이기" },
  ];
  return (
    <div className="flex flex-1 flex-col">
      <div ref={box} className="relative flex-1" style={{ minHeight: lanes * LANE + 56 }}>
        <div className="absolute inset-0 grid grid-cols-3 gap-0.5 overflow-hidden rounded-lg">
          {zones.map((z) => <div key={z.t} className={`px-2.5 pt-2 text-[13px] font-semibold ${z.c}`}>{z.t}{width >= 560 && z.more}</div>)}
        </div>
        {width > 0 && items.map(({ r, x }, k) => (
          <Link key={r.id} href={`/chart?asset=${encodeURIComponent(r.id)}`} title={`${r.label} · ADX 백분위 ${Math.round(x * 100)}`}
            className="absolute flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border bg-surface pl-1.5 pr-2 text-[13px] font-semibold shadow-sm transition-transform hover:-translate-y-px"
            style={{ left: spots[k].left, top: 42 + spots[k].lane * LANE }}>
            <span className={`h-2 w-2 rounded-full ${r.side === 1 ? "bg-good" : r.side === -1 ? "bg-hot" : "bg-ink-2"}`} />
            {names[k]}{width >= 560 && <span className="text-xs font-normal tabular-nums text-ink-2">{Math.round(x * 100)}</span>}
          </Link>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-ink-2"><span>추세가 약함</span><span className={width >= 560 ? "" : "hidden"}>숫자는 ADX 위치(0~100), 가운데면 효율비로 가름</span><span>추세가 강함</span></div>
    </div>
  );
}
