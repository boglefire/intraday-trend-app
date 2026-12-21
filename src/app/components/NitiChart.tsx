// 파일: src/app/components/NitiChart.tsx
// 차트는 두 패널입니다(날짜를 맞춰 함께 움직임).
//   위: 종가 + 스윙 국면 배경(초록 = 그 섹터에서 그 뒤 20일 추세 추종이 잘 됐던 쪽, 주황 = 안 됐던 쪽, 시장 국면 분석 2026-12-21)
//       + 추세일(분석 정의: 몸통 ≥ 범위의 60%, 범위 ≥ 전날 ATR의 0.8배. 빨간 ▲ 상승 / 파란 ▼ 하락)
//   아래: 판단에 쓰는 지표의 백분위(그날을 포함한 최근 250거래일 안, 0~1)와 3분위 경계(1/3, 2/3).
//         하루 몸통 막대는 다음 날 방향을 맞히지 못해 기본으로 숨기고, 켜면 아래 패널에 그립니다.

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
import type { RegimeKey } from "@/lib/regime";
import { profileFor, keysFor, swingSide, swingIsRule, ruleKeys, IND_LABEL, type Profile } from "@/lib/regimeRules";
import { PY_NAME } from "@/lib/regime";

const UP = "#ef4444";
const DOWN = "#3b82f6";
const FLAT = "#9ca3af";
const barColor = (v: number | null) => (v === null || v === 0 ? FLAT : v > 0 ? UP : DOWN);
// 지표마다 고정 색(국면 패널)
export const KEY_COLOR: Record<RegimeKey, string> = {
  niti: "#f97316", er: "#0d9488", volRatio: "#a855f7", adx: "#0f172a", trendFrac: "#e11d48", chopFrac: "#64748b",
};
export const keyLabel = (k: RegimeKey) => IND_LABEL[PY_NAME[k]];
const TER = ["하위 1/3", "가운데", "상위 1/3"];

const SIDE_FILL: Record<string, string> = { "1": "#10b981", "-1": "#f59e0b" };
const SIDE_TEXT: Record<string, string> = { "1": "추세 추종에 유리했던 쪽", "-1": "추세 과열 · 추종이 약했던 쪽", "0": "뚜렷한 차이 없음" };

const fmt = (v: number | null | undefined, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : v.toFixed(d));

const DayTooltip = ({ active, payload, label, keys, profile }: any) => {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload as NitiData & { side: -1 | 0 | 1 | null };
  return (
    <div className="p-3 bg-background border border-border rounded-lg shadow-lg text-xs space-y-0.5 min-w-[220px]">
      <p className="font-semibold text-sm">{label}</p>
      <p>종가 <b className="tabular-nums">{d.close?.toLocaleString()}</b></p>
      {d.rg ? (
        (keys as RegimeKey[]).map((k) => (
          <p key={k}>
            <span style={{ color: KEY_COLOR[k] }}>●</span> {keyLabel(k)} <b className="tabular-nums">{fmt(d.rg!.v[k], k === "adx" ? 1 : 2)}</b>
            <span className="text-muted-foreground"> · {d.rg!.t[k] === null ? "판단 전" : TER[d.rg!.t[k]!]}</span>
          </p>
        ))
      ) : (
        <p className="text-muted-foreground">국면 지표 없음(자료 부족이거나 주말 봉)</p>
      )}
      {d.rg?.td ? <p>추세일 {d.rg.td > 0 ? <span className="text-red-500 font-semibold">▲ 상승</span> : <span className="text-blue-500 font-semibold">▼ 하락</span>}</p> : null}
      {d.signed !== null && <p className="text-muted-foreground">하루 몸통 {fmt(d.signed)}</p>}
      {(profile as Profile).swing.length > 0 && (
        <p className="pt-1 border-t mt-1">
          스윙 국면: <b className={d.side === 1 ? "text-emerald-700" : d.side === -1 ? "text-amber-700" : ""}>{d.side === null ? "판단 전" : SIDE_TEXT[String(d.side)]}</b>
        </p>
      )}
    </div>
  );
};

const Tri = ({ cx, cy, up }: { cx?: number; cy?: number; up: boolean }) =>
  cx == null || cy == null ? <g /> : (
    <path d={up ? `M${cx},${cy - 5}L${cx + 4.5},${cy + 3}L${cx - 4.5},${cy + 3}Z` : `M${cx},${cy + 5}L${cx + 4.5},${cy - 3}L${cx - 4.5},${cy - 3}Z`} fill={up ? UP : DOWN} />
  );

const NitiChart: React.FC<{ data: NitiData[]; asset: string; mode?: "signed" | "abs"; showBars?: boolean; syncId?: string }> = ({ data, asset, mode = "signed", showBars = false, syncId }) => {
  const abs = mode === "abs";
  const profile = profileFor(asset);
  // 판정이 있는 지표가 없는 섹터(에너지·농산·통화·금리)는 아래 패널에 선을 그리지 않습니다(의미 있는 것처럼 보이지 않게).
  const keys = keysFor(profile);
  // 규칙으로 쓸 수 있는 판단(지금은 주가지수 스윙)만 진하게, 나머지는 옅게·가늘게 그립니다.
  const rule = swingIsRule(profile);
  const strong = new Set(ruleKeys(profile));
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setHidden((h) => ({ ...h, [k]: !h[k] }));

  const rows = data.map((d) => ({
    ...d,
    side: swingSide(profile, d),
    tdUp: d.rg && d.rg.td > 0 && d.atr ? d.close + d.atr * 0.6 : null,
    tdDown: d.rg && d.rg.td < 0 && d.atr ? d.close - d.atr * 0.6 : null,
    ...Object.fromEntries(keys.map((k) => [`r_${k}`, d.rg?.r[k] ?? null])),
  }));
  // 같은 스윙 국면이 이어진 구간을 묶어 배경을 칠합니다.
  const spans: { x1: string; x2: string; side: 1 | -1 }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const s = rows[i].side;
    if (s !== 1 && s !== -1) continue;
    const st = i;
    while (i + 1 < rows.length && rows[i + 1].side === s) i++;
    spans.push({ x1: rows[st].time, x2: rows[i].time, side: s });
  }
  const barMax = Math.max(0.01, ...data.map((d) => Math.abs((abs ? d.value : d.signed) ?? 0)));

  const chip = (k: string, label: React.ReactNode) => (
    <button type="button" onClick={() => toggle(k)} className={`inline-flex items-center gap-1.5 ${hidden[k] ? "opacity-40 line-through" : ""}`}>
      {label}
    </button>
  );
  const swLine = (c: string, dash = false) => <span className="inline-block w-4" style={{ borderTop: `2px ${dash ? "dashed" : "solid"} ${c}` }} />;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground px-2 mb-1">
        {profile.swing.length > 0 ? (
          <>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: `rgba(16,185,129,${rule ? 0.3 : 0.12})` }} />추세 추종에 유리했던 쪽</span>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: `rgba(245,158,11,${rule ? 0.3 : 0.12})` }} />추세 과열 쪽</span>
            {!rule && <span>(이 섹터는 비중 규칙으로 성과가 나아지지 않아 옅게 칠한 참고용)</span>}
          </>
        ) : (
          <span>이 섹터는 검증을 통과한 스윙 국면 지표가 없어 배경을 칠하지 않습니다</span>
        )}
        {chip("close", <>{swLine("#4f46e5")}종가</>)}
        {chip("td", <><span className="text-red-500">▲</span><span className="text-blue-500">▼</span>추세일</>)}
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={rows} syncId={syncId} margin={{ top: 8, right: 44, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f3" vertical={false} />
          <XAxis dataKey="time" hide />
          <YAxis yAxisId="p" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} domain={["auto", "auto"]} width={56} tickFormatter={(v) => Number(v).toLocaleString()} />
          {spans.map((s) => (
            <ReferenceArea key={s.x1} yAxisId="p" x1={s.x1} x2={s.x2} fill={SIDE_FILL[String(s.side)]} fillOpacity={rule ? 0.14 : 0.05} strokeOpacity={0} ifOverflow="extendDomain" />
          ))}
          <Tooltip content={<DayTooltip keys={keys} profile={profile} />} />
          <Line hide={!!hidden.close} yAxisId="p" type="monotone" dataKey="close" name="종가" stroke="#4f46e5" strokeWidth={1.8} dot={false} isAnimationActive={false} />
          <Scatter hide={!!hidden.td} yAxisId="p" dataKey="tdUp" name="추세일 상승" isAnimationActive={false} shape={(p: any) => <Tri cx={p.cx} cy={p.cy} up />} />
          <Scatter hide={!!hidden.td} yAxisId="p" dataKey="tdDown" name="추세일 하락" isAnimationActive={false} shape={(p: any) => <Tri cx={p.cx} cy={p.cy} up={false} />} />
        </ComposedChart>
      </ResponsiveContainer>

      {!keys.length && (
        <p className="text-[11px] text-muted-foreground px-2 mt-2">
          {profile.sector ? `${profile.sector} 섹터는` : "이 종목은"} 2001년부터의 검증을 통과한 국면 지표가 없어 국면 패널을 그리지 않습니다. 가격과 추세일만 참고하세요.
        </p>
      )}
      {(keys.length > 0 || showBars) && <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground px-2 mt-2 mb-1">
        {keys.length > 0 && <span className="font-medium text-foreground">국면 지표 백분위(최근 250거래일, 점선 = 1/3·2/3 경계)</span>}
        {keys.map((k) => chip(k, <>{swLine(KEY_COLOR[k])}{keyLabel(k)}{strong.has(k) ? <b className="ml-0.5 text-foreground">규칙</b> : <span className="ml-0.5">참고</span>}</>))}
        {showBars && chip("bars", <><span className="inline-block w-2 h-3 rounded-sm" style={{ background: abs ? FLAT : UP }} />하루 몸통</>)}
      </div>
      <ResponsiveContainer width="100%" height={150}>
        <ComposedChart data={rows} syncId={syncId} margin={{ top: 4, right: 44, left: 4, bottom: 0 }}>
          <CartesianGrid stroke="#eef0f3" vertical={false} />
          <XAxis dataKey="time" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} minTickGap={40} />
          <YAxis yAxisId="r" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} domain={[0, 1]} width={56} ticks={[0, 1 / 3, 2 / 3, 1]} tickFormatter={(v) => (v === 0 ? "0" : v === 1 ? "1" : v < 0.5 ? "1/3" : "2/3")} />
          <YAxis yAxisId="bar" hide domain={abs ? [0, barMax] : [-barMax, barMax]} />
          <Tooltip content={() => null} cursor={{ stroke: "#9ca3af", strokeDasharray: "3 3" }} />
          {showBars && !hidden.bars && (
            <Bar yAxisId="bar" dataKey={abs ? "value" : "signed"} fill={FLAT} fillOpacity={0.35} isAnimationActive={false}>
              {rows.map((d) => <Cell key={d.time} fill={abs ? FLAT : barColor(d.signed)} />)}
            </Bar>
          )}
          {keys.length > 0 && <ReferenceLine yAxisId="r" y={1 / 3} stroke="#9ca3af" strokeDasharray="4 3" />}
          {keys.length > 0 && <ReferenceLine yAxisId="r" y={2 / 3} stroke="#9ca3af" strokeDasharray="4 3" />}
          {keys.map((k) => (
            <Line key={k} hide={!!hidden[k]} yAxisId="r" type="monotone" dataKey={`r_${k}`} stroke={KEY_COLOR[k]} strokeWidth={strong.has(k) ? 2.5 : 1.2} strokeOpacity={strong.has(k) ? 1 : 0.6} dot={false} isAnimationActive={false} connectNulls={false} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
      </>}
    </div>
  );
};

export default NitiChart;
