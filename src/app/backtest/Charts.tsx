"use client";
// 검증 페이지 그림. 색: 그대로 = 회색(비교 기준), 줄이기 = 파랑, 기울이기 = 주황(검증한 2색 + 맥락 회색).
// 주황은 밝은 배경 대비가 3:1에 못 미쳐 값 글자와 표를 함께 둡니다.
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, LineChart, Line, ReferenceLine, Legend,
} from "recharts";
import { signed } from "@/lib/labels";
import { RESULTS, IND_LABEL, OUT_LABEL, fmtLevel, type Verdict } from "@/lib/regimeRules";

const tick = (v: number) => String(v).replace("-", "−"); // 눈금도 같은 빼기 기호로
const GRAY = "var(--ink-2)";
const BLUE = "var(--k-niti)";
const ORANGE = "var(--k-chopFrac)";
const GRID = "var(--line)";
const AXIS = { stroke: "var(--ink-2)", fontSize: 11, tickLine: false, axisLine: false } as const;
const SCOPES: [string, string][] = [["스윙", "주가지수"], ["스윙", "축산"], ["스윙", "금속"], ["스윙", "코인"], ["데이", "국내"]];
const label = (k: string, s: string) => `${k} ${s}`;

function Tip({ active, payload, label: l, fmt }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border bg-surface px-2.5 py-1.5 text-xs shadow">
      <div className="font-medium mb-0.5">{l}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-1.5">
          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: p.color }} />
          <span className="text-ink-2">{p.name}</span>
          <b className="tabular-nums ml-auto">{fmt ? fmt(p.value) : p.value}</b>
        </div>
      ))}
    </div>
  );
}

// 1. 범위별 샤프: 그대로 · 줄이기 · 기울이기
export function SharpeBars() {
  const o = RESULTS.stage4?.overlay;
  if (!o?.length) return null;
  const get = (k: string, s: string, m: string) => o.find((x) => x.kind === k && x.scope === s && x.mode === m && x.period === "전체")?.sharpe ?? null;
  const data = SCOPES.filter(([k, s]) => get(k, s, "그대로") !== null && k === "스윙").map(([k, s]) => ({
    name: s, 그대로: get(k, s, "그대로"), 줄이기: get(k, s, "줄이기"), 기울이기: get(k, s, "기울이기"),
  }));
  const f = (v: number) => v.toFixed(2);
  return (
    <figure>
      <figcaption className="text-xs font-medium mb-1">스윙 샤프 비율(2001년부터 전체) — 막대가 회색보다 높으면 규칙이 나았던 것</figcaption>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 18, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="name" {...AXIS} />
          <YAxis {...AXIS} width={36} tickFormatter={tick} />
          <Tooltip content={<Tip fmt={f} />} cursor={{ fill: "var(--raised)" }} />
          <Legend iconType="square" wrapperStyle={{ fontSize: 11 }} />
          {[["그대로", GRAY], ["줄이기", BLUE], ["기울이기", ORANGE]].map(([k, c]) => (
            <Bar key={k} dataKey={k} name={k} fill={c} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey={k} position="top" formatter={(v: number) => f(v)} style={{ fontSize: 11, fill: "var(--ink)" }} />
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
      <p className="text-xs text-ink-2">데이 국내는 샤프 수준이 달라(일봉 흉내 값) 같은 축에 두지 않고 아래 곡선과 표로 봅니다.</p>
    </figure>
  );
}

// 2. 누적 손익 곡선(월말, ATR): 그대로 vs 기울이기, 범위마다 따로
export function EquityGrid() {
  const cv = RESULTS.stage4?.curves;
  if (!cv?.length) return null;
  return (
    <figure>
      <figcaption className="text-xs font-medium mb-1">누적 손익(ATR, 종목 같은 비중) — <span style={{ color: "var(--ink)" }}>회색 = 그대로</span>, <span style={{ color: "var(--ink)" }}>주황 = 기울이기 규칙</span></figcaption>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {SCOPES.map(([k, s]) => {
          const c = cv.find((x) => x.kind === k && x.scope === s);
          if (!c) return null;
          const data = c.ym.map((ym, i) => ({ ym, 그대로: c.base[i], 기울이기: c.tilt[i] }));
          const last = data[data.length - 1];
          return (
            <div key={k + s} className="rounded-lg border p-2">
              <div className="text-xs font-medium">{label(k, s)}</div>
              <div className="text-xs text-ink-2 tabular-nums">끝: 그대로 {last.그대로.toFixed(0)} · 기울이기 {last.기울이기.toFixed(0)} ATR</div>
              <ResponsiveContainer width="100%" height={150}>
                <LineChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="ym" {...AXIS} minTickGap={40} tickFormatter={(v: string) => v.slice(0, 4)} />
                  <YAxis {...AXIS} width={36} tickFormatter={tick} />
                  <Tooltip content={<Tip fmt={(v: number) => `${signed(v, 1, false)} ATR`} />} />
                  <Line dataKey="그대로" name="그대로" stroke={GRAY} strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line dataKey="기울이기" name="기울이기" stroke={ORANGE} strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-ink-2 mt-1">기울이기는 평균 비중이 거의 1이라 같은 축에서 비교할 수 있습니다(차이는 언제 크게·작게 들었느냐에서만 납니다).</p>
    </figure>
  );
}

// 3. 우연 점검: 짝을 끊은 100번에서 통과한 판정 수의 분포와 실제 수
export function ChanceHist() {
  const n = RESULTS.stage4?.null;
  if (!n) return null;
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {(["데이", "스윙"] as const).map((k) => {
        const h = (n[k] as any).hist as number[] | undefined;
        if (!h) return null;
        const data = [...h, 0, 0].map((c, i) => ({ x: i, 횟수: c }));
        return (
          <figure key={k} className="rounded-lg border p-2">
            <figcaption className="text-xs font-medium">{k}: 우연이면 몇 개가 통과하나 ({n[k].n}번)</figcaption>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={data} margin={{ top: 20, right: 8, left: 0, bottom: 0 }} barCategoryGap={2}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="x" {...AXIS} />
                <YAxis {...AXIS} width={28} allowDecimals={false} />
                <Tooltip content={<Tip fmt={(v: number) => `${v}번`} />} labelFormatter={(v: number) => `통과 ${v}개`} />
                <Bar dataKey="횟수" name="무작위 시도" fill={GRAY} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <ReferenceLine x={n[k].actual} stroke={BLUE} strokeWidth={2} label={{ value: `실제 ${n[k].actual}개`, position: "insideTopRight", fontSize: 11, fill: "var(--ink)" }} />
              </BarChart>
            </ResponsiveContainer>
            <p className="text-xs text-ink-2">가로: 통과한 판정 수 · 세로: 그렇게 나온 횟수. 평균 {n[k].mean.toFixed(1)}개, 가장 많을 때 {n[k].max}개.</p>
          </figure>
        );
      })}
    </div>
  );
}

// 4. 5등분 작은 그림: 통과한 판정마다 지표 낮음 → 높음에서 결과 평균
export function QuintileGrid() {
  const r = RESULTS.stage4?.robust;
  if (!r?.length) return null;
  return (
    <figure>
      <figcaption className="text-xs font-medium mb-1">5등분해 본 결과 — 지표가 낮은 날(왼쪽)부터 높은 날(오른쪽)까지, 그 뒤 20일 결과 평균</figcaption>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
        {r.map((x) => {
          const data = x.quint.map((q, i) => ({ q: `${i + 1}`, v: q }));
          const up = x.diff > 0;
          return (
            <div key={x.kind + x.scope + x.ind + x.out} className="rounded-md border p-1.5">
              <div className="text-xs leading-tight font-medium">{x.scope} · {IND_LABEL[x.ind]}</div>
              <div className="text-xs leading-tight text-ink-2">→ {OUT_LABEL[x.out as Verdict["out"]]} {up ? "▲" : "▼"} · {x.quint_steps}/4</div>
              <ResponsiveContainer width="100%" height={60}>
                <LineChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                  <YAxis hide domain={["auto", "auto"]} />
                  <XAxis dataKey="q" hide />
                  <Tooltip content={<Tip fmt={(v: number) => fmtLevel(x.out as Verdict["out"], v)} />} labelFormatter={(v: string) => `${v}번째 5분위`} />
                  <Line dataKey="v" name="결과 평균" stroke={BLUE} strokeWidth={2} dot={{ r: 2.5, fill: BLUE, strokeWidth: 0 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-ink-2 mt-1">▲는 지표가 높을수록 결과가 높아야 맞는 판정, ▼는 낮아야 맞는 판정입니다. n/4는 이웃 칸 네 번 중 그 방향으로 움직인 횟수입니다.</p>
    </figure>
  );
}

// 5. 국면 지속: 20일 뒤에도 같은 3분위일 확률(데이 국내 · 스윙 주가지수), 우연 33%
export function PersistBars() {
  const inds = ["niti_ma", "er", "trend_frac", "chop_frac", "adx", "ac60", "vol_ratio"];
  const get = (k: string, s: string, i: string) => RESULTS.persistence.find((x) => x.kind === k && x.scope === s && x.ind === i)?.persist20 ?? null;
  const data = inds.map((i) => ({ name: IND_LABEL[i], "데이 국내": get("데이", "국내", i), "스윙 주가지수": get("스윙", "주가지수", i) }));
  const f = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <figure>
      <figcaption className="text-xs font-medium mb-1">20일 뒤에도 같은 국면일 확률 — 점선(33%)에 가까우면 우연과 비슷하게 금방 바뀜</figcaption>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, left: 8, bottom: 0 }} barGap={2} barCategoryGap="24%">
          <CartesianGrid stroke={GRID} horizontal={false} />
          <XAxis type="number" domain={[0, 1]} {...AXIS} tickFormatter={f} />
          <YAxis type="category" dataKey="name" {...AXIS} width={130} />
          <Tooltip content={<Tip fmt={f} />} cursor={{ fill: "var(--raised)" }} />
          <Legend iconType="square" wrapperStyle={{ fontSize: 11 }} />
          <ReferenceLine x={1 / 3} stroke={GRAY} strokeDasharray="4 3" />
          <Bar dataKey="데이 국내" name="데이 국내" fill={BLUE} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="데이 국내" position="right" formatter={(v: number) => f(v)} style={{ fontSize: 11, fill: "var(--ink)" }} />
          </Bar>
          <Bar dataKey="스윙 주가지수" name="스윙 주가지수" fill={ORANGE} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="스윙 주가지수" position="right" formatter={(v: number) => f(v)} style={{ fontSize: 11, fill: "var(--ink)" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

// 결론 화면의 큰 곡선 하나
export function EquityCurve({ kind, scope }: { kind: string; scope: string }) {
  const c = RESULTS.stage4?.curves?.find((x) => x.kind === kind && x.scope === scope);
  if (!c) return null;
  const data = c.ym.map((ym, i) => ({ ym, 그대로: c.base[i], 규칙: c.tilt[i] }));
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex flex-wrap items-baseline gap-x-4 text-[13px]">
        <span className="font-semibold">누적 손익 (ATR)</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block w-4 border-t-2" style={{ borderColor: BLUE }} />규칙 적용</span>
        <span className="inline-flex items-center gap-1.5 text-ink-2"><span className="inline-block w-4 border-t-2" style={{ borderColor: GRAY }} />비중 그대로</span>
      </figcaption>
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="ym" {...AXIS} minTickGap={50} tickFormatter={(v: string) => v.slice(0, 4)} />
          <YAxis {...AXIS} width={40} tickFormatter={tick} />
          <Tooltip content={<Tip fmt={(v: number) => `${signed(v, 1, false)} ATR`} />} />
          <Line dataKey="그대로" name="비중 그대로" stroke={GRAY} strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line dataKey="규칙" name="규칙 적용" stroke={BLUE} strokeWidth={2.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}
