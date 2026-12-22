"use client";
import dynamic from "next/dynamic";
import { gates, type Gate } from "@/lib/gates";
import { RESULTS, fmtDiff } from "@/lib/regimeRules";
import Insights from "./Insights";

const EquityCurve = dynamic(() => import("./Charts").then((m) => m.EquityCurve), { ssr: false, loading: () => <div className="skeleton h-60" /> });

function Mark({ v }: { v: boolean | null }) {
  if (v === null) return <span className="text-ink-2" aria-label="해당 없음">–</span>;
  return v ? <span className="chip chip-good">통과</span> : <span className="chip chip-mid">탈락</span>;
}
const sharpe = (g: Gate) => (g.rc ? `${g.rc.base.toFixed(2)} → ${Math.max(g.rc.tilt, g.rc.reduce).toFixed(2)}` : "–");

export default function Conclusion() {
  const all = gates();
  const eq = all.find((g) => g.scope === "주가지수")!;
  const adx = RESULTS.verdicts.find((v) => v.kind === "스윙" && v.scope === "주가지수" && v.ind === "adx" && v.out === "S1");
  const n = RESULTS.stage4?.null;
  return (
    <div className="space-y-8">
      <section className="panel grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:p-7">
        <div className="flex flex-col justify-center">
          <h2 className="text-xl font-bold leading-snug sm:text-2xl">끝까지 버틴 규칙은 하나입니다. 주가지수 스윙은 추세가 과열이면 비중을 줄입니다.</h2>
          <p className="mt-2 text-sm text-ink-2">지수 일봉으로 검증했습니다. 과열은 ADX가 최근 1년의 상위 1/3일 때이고, ADX가 가운데면 효율비로 가릅니다.{eq.rc?.oos && eq.rc.oos.secBetter < 0.6 ? " 처음 보는 시기에서는 절반을 조금 넘겼을 뿐이라 비중을 크게 바꿀 근거는 아닙니다." : ""}</p>
          <dl className="mt-5 space-y-3 text-sm">
            <div><dt className="text-ink-2">샤프 비율 (비중 그대로 → 규칙)</dt><dd className="text-3xl font-bold tabular-nums">{eq.rc?.base.toFixed(2)} <span className="text-ink-2">→</span> <span className="text-good">{eq.rc?.tilt.toFixed(2)}</span></dd></div>
            <div className="grid grid-cols-2 gap-4">
              <div><dt className="text-ink-2">좋아진 시기</dt><dd className="font-semibold tabular-nums">네 시기 중 {eq.rc?.periodsBetter}번</dd></div>
              <div><dt className="text-ink-2">처음 보는 시기에서 나은 비율</dt><dd className="font-semibold tabular-nums">{eq.rc?.oos ? `${Math.round(eq.rc.oos.secBetter * 100)}% (샤프 평균 +${eq.rc.oos.secMinusBase.toFixed(2)})` : "–"}</dd></div>
              <div className="col-span-2"><dt className="text-ink-2">ADX가 높을 때와 낮을 때의 차이, 그 뒤 20일 손익</dt><dd className="font-semibold tabular-nums">{adx ? fmtDiff("S1", adx.diff) : "–"}</dd></div>
            </div>
          </dl>
        </div>
        <EquityCurve kind="스윙" scope="주가지수" />
      </section>

      <section>
        <h2 className="text-lg font-semibold">어디까지 통과했나</h2>
        <p className="mt-1 max-w-[80ch] text-[13px] text-ink-2">세 관문을 모두 지나야 앱에서 &lsquo;규칙&rsquo;으로 진하게 보여 줍니다. 첫 관문만 지난 섹터는 &lsquo;참고&rsquo;입니다.</p>
        <div className="panel scroll-x mt-3">
          <table className="tbl min-w-[720px]">
            <thead><tr><th scope="col" className="!pl-4 text-left">범위</th><th scope="col" className="text-left">1. 지표에 따라 결과가 갈렸나</th><th scope="col" className="text-left">2. 비중 규칙으로 나아졌나</th><th scope="col" className="text-left">3. 처음 보는 시기에서도 나았나</th><th scope="col" className="text-right">샤프</th><th scope="col" className="!pr-4 text-left">쓰는 법</th></tr></thead>
            <tbody>
              {all.map((g) => (
                <tr key={g.kind + g.scope} className="border-t">
                  <th scope="row" className="whitespace-nowrap !bg-transparent !pl-4 text-left !font-semibold !text-ink">{g.kind} · {g.scope}</th>
                  <td className="p-2"><Mark v={g.pass[0]} />{g.found > 0 && <span className="ml-2 text-ink-2">판정 {g.found}개</span>}</td>
                  <td className="p-2"><Mark v={g.pass[1]} />{g.rc && <span className="ml-2 text-ink-2">네 시기 중 {g.rc.periodsBetter}번</span>}</td>
                  <td className="p-2"><Mark v={g.pass[2]} />{g.rc?.oos && <span className="ml-2 tabular-nums text-ink-2">{Math.round(g.rc.oos.secBetter * 100)}%</span>}</td>
                  <td className="whitespace-nowrap p-2 text-right tabular-nums">{sharpe(g)}</td>
                  <td className="whitespace-nowrap p-2 !pr-4 font-medium">{g.pass.every(Boolean) ? <span className="text-good">규칙으로 사용</span> : g.pass[0] ? "참고만" : <span className="text-ink-2">국면 판단 없이 운용</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {n && <p className="mt-3 max-w-[90ch] text-[13px] leading-relaxed text-ink-2">첫 관문을 우연으로 지날 수도 있습니다. 지표와 날짜의 짝을 무작위로 {n["스윙"].n}번 끊어 다시 재 보니 우연으로는 스윙 평균 {n["스윙"].mean.toFixed(1)}개, 데이 평균 {n["데이"].mean.toFixed(1)}개가 통과했고, 실제로는 {n["스윙"].actual}개와 {n["데이"].actual}개가 통과했습니다. 그중 한두 개는 운일 수 있습니다. 이 점검은 주가지수를 연결선물로 볼 때 한 것입니다.</p>}
      </section>
      <Insights />
    </div>
  );
}
