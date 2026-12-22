"use client";
// 11단계: 규칙을 정한 뒤에 생긴 자료로만 매기는 성적표
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useOverview } from "@/lib/clientData";
import { RESULTS } from "@/lib/regimeRules";

const S11 = (RESULTS as unknown as { stage11?: { side: Record<string, [number, number]>; power: { years: number; windows: number; hit: number; rule: number }[] } }).stage11;
const NAME = { "-1": "과열", "0": "보통", "1": "추종 유리" } as Record<string, string>;
const f = (x: number | null | undefined, d = 3) => (x === null || x === undefined ? "–" : `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(d)}`);
const pc = (x: number) => `${Math.round(x * 100)}%`;
const AXIS = { stroke: "var(--ink-2)", fontSize: 11, tickLine: false, axisLine: false } as const;

export default function Forward() {
  const { data, error } = useOverview();
  const s = data?.forward;
  if (!s) return error ? <p role="alert" className="panel p-4 text-sm">성적표를 받지 못했습니다: {error}</p> : <div className="skeleton h-96" role="status" aria-label="불러오는 중" />;
  const last = s.curve.at(-1);
  return (
    <div className="space-y-6">
      <section className="panel space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-semibold">주가지수 스윙 규칙의 새 자료 성적 <span className="font-normal tabular-nums text-ink-2">{s.days}거래일째</span></h2>
          <p className="mt-1 max-w-[80ch] text-sm text-ink-2">{s.from} 종가의 판단부터, 그 다음 거래일의 결과만 셉니다. 규칙을 정할 때 없던 자료라 끼워 맞출 수 없습니다. 분석을 다시 해도 여기 쓰는 규칙은 바꾸지 않습니다.</p>
        </div>
        {!s.days ? <p className="rounded-lg bg-raised p-5 text-sm">아직 결과가 나온 날이 없습니다. 다음 거래일이 끝나면 첫 줄이 쌓입니다.</p> : (
          <>
            <p className="text-sm">누적 손익(시장 {s.markets}곳 평균): 규칙 <b className="tabular-nums">{f(last!.rule, 2)} ATR</b>, 비중 그대로 <b className="tabular-nums">{f(last!.base, 2)} ATR</b></p>
            {s.days >= 5 && (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={s.curve} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="d" {...AXIS} minTickGap={48} /><YAxis {...AXIS} width={40} />
                  <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }} formatter={(v: number) => `${f(v, 2)} ATR`} /><Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line dataKey="base" name="비중 그대로" stroke="var(--ink-2)" strokeWidth={2} dot={false} isAnimationActive={false} /><Line dataKey="rule" name="규칙" stroke="var(--k-niti)" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </>
        )}
        <div className="scroll-x rounded-lg border">
          <table className="tbl min-w-[520px]">
            <thead><tr><th scope="col" className="text-left">전날 판단</th><th scope="col">새 자료: 다음 날 평균(ATR)</th><th scope="col">새 자료: 날 수(시장마다)</th><th scope="col">과거 25년 평균</th></tr></thead>
            <tbody>{s.side.map((x) => <tr key={x.side} className="border-t"><th scope="row" className="!bg-transparent text-left !text-ink">{NAME[String(x.side)]}</th><td className="p-2 text-center font-semibold tabular-nums">{f(x.avg)}</td><td className="p-2 text-center tabular-nums">{x.n}</td><td className="p-2 text-center tabular-nums text-ink-2">{f(S11?.side[String(x.side)]?.[0])}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
      {S11 && (
        <section className="panel space-y-3 p-4 sm:p-5">
          <h2 className="text-lg font-semibold">언제쯤 믿을 수 있나</h2>
          <p className="max-w-[80ch] text-sm">과거 25년을 짧게 잘라 보면, 규칙이 맞는 시기에도 1년짜리 성적은 {pc(1 - S11.power[0].hit)}가 반대로 나왔습니다. 1년이 안 된 성적은 좋든 나쁘든 결론으로 삼지 마세요.</p>
          <table className="tbl max-w-[640px]">
            <thead><tr><th scope="col" className="text-left">성적을 본 기간</th><th scope="col">과열이 나머지보다 나빴던 비율</th><th scope="col">규칙이 그대로보다 나았던 비율</th></tr></thead>
            <tbody>{S11.power.map((p) => <tr key={p.years} className="border-t"><th scope="row" className="!bg-transparent text-left !text-ink">{p.years}년</th><td className="p-2 text-center tabular-nums">{pc(p.hit)}</td><td className="p-2 text-center tabular-nums">{pc(p.rule)}</td></tr>)}</tbody>
          </table>
          <p className="max-w-[80ch] text-[13px] text-ink-2">2001년부터 석 달씩 옮기며 자른 {S11.power[0].windows}개 창입니다. 창끼리 겹치고, 규칙을 고를 때 이미 본 자료라 실제로는 이보다 덜 맞을 것으로 보는 편이 안전합니다. 규칙 비율은 평균 비중을 그대로와 같게 맞춰 비교했고, 비중을 바꾸는 비용은 넣지 않았습니다.</p>
        </section>
      )}
    </div>
  );
}
