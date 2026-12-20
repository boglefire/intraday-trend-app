// 파일: src/app/components/NitiChart.tsx
// 차트는 두 패널입니다(날짜를 맞춰 함께 움직임).
//   위: 종가 + 판단 단계 배경(초록 = 추세 시기이면서 효율비 높음, 옅은 주황 = 둘 중 하나) + 추세일(빨간 ▲ 상승 / 파란 ▼ 하락)
//   아래: 판단의 근거 — NITI MA와 그 기준선(그 전 250거래일 중앙값), 효율비와 그 기준선(그 전 250거래일 상위 1/3 경계).
//         일일 NITI 막대는 다음 날 방향을 맞히지 못해(검증 48~50%) 기본으로 숨기고, 켜면 아래 패널에 그립니다.

"use client";

import React, { useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  Scatter,
  Cell,
} from "recharts";
import type { NitiData } from "@/lib/krx";

const UP = "#ef4444";
const DOWN = "#3b82f6";
const FLAT = "#9ca3af";
const barColor = (v: number | null) => (v === null || v === 0 ? FLAT : v > 0 ? UP : DOWN);

// 판단 단계: 2 = 추세 시기이면서 효율비 높음(검증에서 20일 흐름을 따라가기 가장 좋았던 조합), 1 = 둘 중 하나, 0 = 둘 다 아님, null = 자료 부족
export function verdictLevel(d: NitiData): 0 | 1 | 2 | null {
  if (d.regime === null || d.erLevel === null || d.erLevel === undefined) return null;
  const a = d.regime === true;
  const b = d.erLevel === "high";
  return a && b ? 2 : a || b ? 1 : 0;
}
const LEVEL_TEXT = ["둘 다 아님", "추세 근거 일부", "따라가기 좋았던 조합"];
const LEVEL_FILL = ["", "#f59e0b", "#10b981"];
const LEVEL_OPACITY = [0, 0.1, 0.16];

const fmt = (v: number | null | undefined, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : v.toFixed(d));

const DayTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload as NitiData & { lvl: 0 | 1 | 2 | null };
  const er = d.erLevel === "high" ? "높음" : d.erLevel === "mid" ? "보통" : d.erLevel === "low" ? "낮음" : "–";
  return (
    <div className="p-3 bg-background border border-border rounded-lg shadow-lg text-xs space-y-0.5 min-w-[210px]">
      <p className="font-semibold text-sm">{label}</p>
      <p>종가 <b className="tabular-nums">{d.close?.toLocaleString()}</b></p>
      <p>
        {d.regime === null ? "국면 판단 전" : d.regime ? <span className="text-amber-700">추세 시기</span> : "횡보 시기"}
        <span className="text-muted-foreground"> (NITI MA {fmt(d.ma)} {d.ma !== null && d.maRef !== null ? (d.ma >= d.maRef ? "≥" : "<") : "/"} 기준 {fmt(d.maRef)})</span>
      </p>
      <p>
        효율비 <b className="tabular-nums">{fmt(d.er)}</b> {er}
        <span className="text-muted-foreground"> (높음 기준 {fmt(d.erRef)})</span>
      </p>
      <p>20일 방향 {d.mom > 0 ? <span className="text-red-500">▲ 상승</span> : d.mom < 0 ? <span className="text-blue-500">▼ 하락</span> : "–"}</p>
      {d.td ? <p>추세일 {d.td > 0 ? <span className="text-red-500 font-semibold">▲ 상승</span> : <span className="text-blue-500 font-semibold">▼ 하락</span>}</p> : null}
      {d.signed !== null && <p className="text-muted-foreground">일일 NITI {fmt(d.signed)}</p>}
      <p className="pt-1 border-t mt-1">
        판단: <b className={d.lvl === 2 ? "text-emerald-700" : d.lvl === 1 ? "text-amber-700" : ""}>{d.lvl === null ? "자료 부족" : LEVEL_TEXT[d.lvl]}</b>
      </p>
    </div>
  );
};

const Tri = ({ cx, cy, up }: { cx?: number; cy?: number; up: boolean }) =>
  cx == null || cy == null ? <g /> : (
    <path d={up ? `M${cx},${cy - 5}L${cx + 4.5},${cy + 3}L${cx - 4.5},${cy + 3}Z` : `M${cx},${cy + 5}L${cx + 4.5},${cy - 3}L${cx - 4.5},${cy - 3}Z`} fill={up ? UP : DOWN} />
  );

type Key = "close" | "td" | "ma" | "er" | "bars";

const NitiChart: React.FC<{ data: NitiData[]; mode?: "signed" | "abs"; showBars?: boolean; syncId?: string }> = ({ data, mode = "signed", showBars = false, syncId }) => {
  const abs = mode === "abs";
  const [hidden, setHidden] = useState<Record<Key, boolean>>({ close: false, td: false, ma: false, er: false, bars: false });
  const toggle = (k: Key) => setHidden((h) => ({ ...h, [k]: !h[k] }));

  // 추세일은 가격선 위(상승) / 아래(하락)에 ATR의 0.6배만큼 떨어뜨려 찍습니다.
  const rows = data.map((d) => ({
    ...d,
    lvl: verdictLevel(d),
    tdUp: d.td > 0 && d.atr ? d.close + d.atr * 0.6 : null,
    tdDown: d.td < 0 && d.atr ? d.close - d.atr * 0.6 : null,
  }));
  // 같은 판단 단계가 이어진 구간을 묶어 배경을 칠합니다.
  const spans: { x1: string; x2: string; lvl: 1 | 2 }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const l = rows[i].lvl;
    if (l !== 1 && l !== 2) continue;
    const s = i;
    while (i + 1 < rows.length && rows[i + 1].lvl === l) i++;
    spans.push({ x1: rows[s].time, x2: rows[i].time, lvl: l });
  }
  const barMax = Math.max(0.01, ...data.map((d) => Math.abs((abs ? d.value : d.signed) ?? 0)));

  const chip = (k: Key, label: React.ReactNode) => (
    <button type="button" onClick={() => toggle(k)} className={`inline-flex items-center gap-1.5 ${hidden[k] ? "opacity-40 line-through" : ""}`}>
      {label}
    </button>
  );
  const swLine = (c: string, dash = false) => <span className="inline-block w-4" style={{ borderTop: `2px ${dash ? "dashed" : "solid"} ${c}` }} />;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground px-2 mb-1">
        <span className="inline-flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "rgba(16,185,129,0.3)" }} />따라가기 좋았던 조합</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: "rgba(245,158,11,0.25)" }} />추세 근거 일부</span>
        {chip("close", <>{swLine("#4f46e5")}종가</>)}
        {chip("td", <><span className="text-red-500">▲</span><span className="text-blue-500">▼</span>추세일</>)}
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={rows} syncId={syncId} margin={{ top: 8, right: 44, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f3" vertical={false} />
          <XAxis dataKey="time" hide />
          <YAxis yAxisId="p" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} domain={["auto", "auto"]} width={56} tickFormatter={(v) => Number(v).toLocaleString()} />
          {spans.map((s) => (
            <ReferenceArea key={s.x1} yAxisId="p" x1={s.x1} x2={s.x2} fill={LEVEL_FILL[s.lvl]} fillOpacity={LEVEL_OPACITY[s.lvl]} strokeOpacity={0} ifOverflow="extendDomain" />
          ))}
          <Tooltip content={<DayTooltip />} />
          <Line hide={hidden.close} yAxisId="p" type="monotone" dataKey="close" name="종가" stroke="#4f46e5" strokeWidth={1.8} dot={false} isAnimationActive={false} />
          <Scatter hide={hidden.td} yAxisId="p" dataKey="tdUp" name="추세일 상승" isAnimationActive={false} shape={(p: any) => <Tri cx={p.cx} cy={p.cy} up />} />
          <Scatter hide={hidden.td} yAxisId="p" dataKey="tdDown" name="추세일 하락" isAnimationActive={false} shape={(p: any) => <Tri cx={p.cx} cy={p.cy} up={false} />} />
        </ComposedChart>
      </ResponsiveContainer>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground px-2 mt-2 mb-1">
        <span className="font-medium text-foreground">판단 근거</span>
        {chip("ma", <>{swLine("#f97316")}NITI MA{swLine("#f97316", true)}기준(위면 추세 시기)</>)}
        {chip("er", <>{swLine("#0d9488")}효율비{swLine("#0d9488", true)}기준(위면 높음)</>)}
        {showBars && chip("bars", <><span className="inline-block w-2 h-3 rounded-sm" style={{ background: abs ? FLAT : UP }} />일일 NITI</>)}
      </div>
      <ResponsiveContainer width="100%" height={150}>
        <ComposedChart data={rows} syncId={syncId} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f3" vertical={false} />
          <XAxis dataKey="time" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} minTickGap={40} />
          <YAxis yAxisId="ma" stroke="#f97316" fontSize={11} tickLine={false} axisLine={false} domain={["auto", "auto"]} width={56} tickFormatter={(v) => Number(v).toFixed(2)} />
          <YAxis yAxisId="er" orientation="right" stroke="#0d9488" fontSize={11} tickLine={false} axisLine={false} domain={[0, 1]} width={36} ticks={[0, 0.5, 1]} />
          <YAxis yAxisId="bar" hide domain={abs ? [0, barMax] : [-barMax, barMax]} />
          <Tooltip content={() => null} cursor={{ stroke: "#9ca3af", strokeDasharray: "3 3" }} />
          {showBars && !hidden.bars && (
            <Bar yAxisId="bar" dataKey={abs ? "value" : "signed"} fill={FLAT} fillOpacity={0.45} isAnimationActive={false}>
              {rows.map((d) => <Cell key={d.time} fill={abs ? FLAT : barColor(d.signed)} />)}
            </Bar>
          )}
          {showBars && !abs && !hidden.bars && <ReferenceLine yAxisId="bar" y={0} stroke="#e5e7eb" />}
          <Line hide={hidden.ma} yAxisId="ma" type="monotone" dataKey="maRef" stroke="#f97316" strokeWidth={1} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
          <Line hide={hidden.ma} yAxisId="ma" type="monotone" dataKey="ma" stroke="#f97316" strokeWidth={1.8} dot={false} isAnimationActive={false} />
          <Line hide={hidden.er} yAxisId="er" type="monotone" dataKey="erRef" stroke="#0d9488" strokeWidth={1} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
          <Line hide={hidden.er} yAxisId="er" type="monotone" dataKey="er" stroke="#0d9488" strokeWidth={1.4} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};

export default NitiChart;
