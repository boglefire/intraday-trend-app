// 파일: src/app/components/NitiChart.tsx (최종 수정본)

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
  Legend,
  ReferenceLine,
  ReferenceArea,
  Scatter,
  Cell,
} from "recharts";
import type { NitiData } from "@/lib/krx";

// 상승일 빨강, 하락일 파랑(국내 시세 색 관례), 종가=시가면 회색
const UP = "#ef4444";
const DOWN = "#3b82f6";
const FLAT = "#9ca3af";
const barColor = (v: number | null) => (v === null || v === 0 ? FLAT : v > 0 ? UP : DOWN);

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="p-3 bg-background border border-border rounded-lg shadow-lg">
        <p className="font-bold text-foreground">{`날짜: ${label}`}</p>
        {payload.map(
          (pld: any) =>
            pld.value !== null && pld.value !== undefined && (
              <p
                key={pld.dataKey}
                style={{ color: pld.stroke || pld.fill }}
                className="text-sm"
              >
                {`${pld.name}: ${pld.value.toFixed(2)}`}
              </p>
            )
        )}
        {payload[0]?.payload?.regime === true && <p className="text-xs text-amber-700">추세 시기</p>}
        {payload[0]?.payload?.td ? <p className="text-xs">추세일 ({payload[0].payload.td > 0 ? "상승" : "하락"})</p> : null}
      </div>
    );
  }
  return null;
};

const NitiChart: React.FC<{ data: NitiData[]; mode?: "signed" | "abs" }> = ({ data, mode = "signed" }) => {
  const abs = mode === "abs";
  const [hidden, setHidden] = useState({
    close: false,
    ma: false,
    signed: false,
    value: false,
    er: false,
    tdMark: false,
  });

  const handleLegendClick = (o: any) => {
    const { dataKey } = o as { dataKey: keyof typeof hidden };
    setHidden((prev) => ({ ...prev, [dataKey]: !prev[dataKey] }));
  };

  const renderLegendText = (value: string, entry: any) => {
    const { dataKey } = entry;
    // @ts-ignore
    const isHidden = hidden[dataKey];
    return (
      <span
        style={{ color: isHidden ? "#a1a1aa" : "#18181b", cursor: "pointer" }}
      >
        {value}
      </span>
    );
  };

  // 막대 축은 0을 가운데 두고 위아래 같은 폭으로
  const barMax = Math.max(0.01, ...data.map((d) => Math.abs((abs ? d.value : d.signed) ?? 0)));
  // 추세일 표시: 그날 막대 끝 조금 바깥에 점을 찍습니다.
  const rows = data.map((d) => {
    const v = abs ? d.value : d.signed;
    return { ...d, tdMark: d.td && v !== null ? v + Math.sign(abs ? 1 : v || 1) * barMax * 0.08 : null };
  });
  // 추세 시기(지표 검증과 같은 기준)를 이어진 구간으로 묶어 배경을 칠합니다.
  const spans: { x1: string; x2: string }[] = [];
  for (let i = 0; i < data.length; i++) {
    if (data[i].regime !== true) continue;
    const s = i;
    while (i + 1 < data.length && data[i + 1].regime === true) i++;
    spans.push({ x1: data[s].time, x2: data[i].time });
  }

  return (
    <ResponsiveContainer width="100%" height={400}>
      <ComposedChart
        data={rows}
        margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
      >
        <CartesianGrid stroke="#e5e7eb" strokeDasharray="3 3" />
        <XAxis
          dataKey="time"
          stroke="#6b7280"
          fontSize={12}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip content={<CustomTooltip />} />
        <Legend onClick={handleLegendClick} formatter={renderLegendText} />

        {/* --- 3개의 독립된 Y축 (모두 자동 축척) --- */}
        <YAxis
          yAxisId="close"
          orientation="left"
          stroke="#4f46e5"
          fontSize={12}
          tickLine={false}
          axisLine={false}
          domain={["auto", "auto"]}
        />
        <YAxis
          yAxisId="ma"
          orientation="right"
          stroke="#f97316"
          fontSize={12}
          tickLine={false}
          axisLine={false}
          domain={["auto", "auto"]}
        />
        <YAxis
          yAxisId="value"
          orientation="right"
          hide={true}
          domain={abs ? [0, barMax] : [-barMax, barMax]}
        />
        <YAxis yAxisId="er" orientation="right" hide={true} domain={[0, 1]} />
        {spans.map((s) => (
          <ReferenceArea key={s.x1} yAxisId="value" x1={s.x1} x2={s.x2} fill="#f59e0b" fillOpacity={0.08} strokeOpacity={0} ifOverflow="extendDomain" />
        ))}
        {!abs && <ReferenceLine y={0} yAxisId="value" stroke="#d1d5db" />}

        {/* 막대를 먼저 그려 선 뒤에 놓습니다 */}
        {abs ? (
          <Bar
            hide={hidden.value}
            yAxisId="value"
            dataKey="value"
            name="일일 NITI"
            fill={FLAT}
            barSize={20}
          />
        ) : (
          <Bar
            hide={hidden.signed}
            yAxisId="value"
            dataKey="signed"
            name="일일 NITI (▲상승 ▼하락)"
            fill={FLAT}
            barSize={20}
          >
            {data.map((d) => (
              <Cell key={d.time} fill={barColor(d.signed)} />
            ))}
          </Bar>
        )}
        {/* --- 각 데이터를 해당 Y축에 할당, connectNulls로 초기 빈 값 처리 --- */}
        <Line
          hide={hidden.close}
          yAxisId="close"
          type="monotone"
          dataKey="close"
          name="종가"
          stroke="#4f46e5"
          strokeWidth={2}
          dot={false}
          connectNulls={false}
        />
        <Line
          hide={hidden.er}
          yAxisId="er"
          type="monotone"
          dataKey="er"
          name="효율비(20일)"
          stroke="#0d9488"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          dot={false}
          connectNulls={false}
        />
        <Scatter
          hide={hidden.tdMark}
          yAxisId="value"
          dataKey="tdMark"
          name="추세일"
          fill="#111827"
          legendType="diamond"
          isAnimationActive={false}
          shape={(p: any) => (p.cx == null || p.cy == null ? <g /> : <path d={`M${p.cx},${p.cy - 3.5}L${p.cx + 3},${p.cy}L${p.cx},${p.cy + 3.5}L${p.cx - 3},${p.cy}Z`} fill="#111827" />)}
        />
        <Line
          hide={hidden.ma}
          yAxisId="ma"
          type="monotone"
          dataKey="ma"
          name="NITI MA"
          stroke="#f97316"
          strokeWidth={2}
          dot={false}
          connectNulls={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
};

export default NitiChart;
