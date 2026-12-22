"use client";
import dynamic from "next/dynamic";
import { gates, type Gate } from "@/lib/gates";
import { RESULTS, fmtDiff } from "@/lib/regimeRules";
import { SIZE_ROWS, sizeMode } from "@/lib/volsize";
import { signed } from "@/lib/labels";
import { S11, US3 } from "@/lib/stages";
import { FROZEN_FROM } from "@/lib/scorecard";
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
  const vs = SIZE_ROWS.find((r) => r.kind === "스윙" && r.group === "주가지수" && r.mode === "주마다");
  const cards = [
    vs && { href: "#sizing", t: "변동성에 맞춘 비중", big: `낙폭 ${vs.dd0.toFixed(2)} → ${vs.dd.toFixed(2)}`, body: "주가지수 스윙에서 변동성이 커질 때 계약 수를 줄인 결과입니다(1년 흔들림의 배수). 금속·코인 스윙에서도 통과했고, 농산 스윙과 나스닥100 데이는 줄일 때만 통과했습니다." },
    US3 && { href: "#sizing-joint", t: "함께 잃는 위험", big: `3종목 = 실제 ${US3.eff.toFixed(1)}종목`, body: `S&P500·나스닥100·다우를 같은 위험으로 함께 하면 이 정도로만 나뉩니다. 셋의 합이 나빴던 주에는 평균 ${Math.round(US3.loseBad * 100)}%가 함께 잃었습니다(서로 무관했다면 ${Math.round(US3.loseNull * 100)}%).` },
    S11 && { href: "#forward", t: "새 자료 성적표", big: `${FROZEN_FROM.slice(5).replace("-", "/")}부터 쌓는 중`, body: `규칙을 고정하고 그 뒤 결과만 셉니다. 과거를 1년씩 잘라 보면 ${Math.round((1 - S11.power[0].hit) * 100)}%는 규칙과 반대로 나왔으니, 1년은 지나야 참고가 됩니다.` },
  ].filter((c) => !!c);
  return (
    <div className="space-y-8">
      <section className="panel grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:p-7">
        <div className="flex flex-col justify-center">
          <h2 className="text-xl font-bold leading-snug sm:text-2xl">국면 규칙 가운데 끝까지 버틴 것은 하나입니다. 주가지수 스윙은 추세가 과열이면 비중을 줄입니다.</h2>
          <p className="mt-2 text-sm text-ink-2">지수 일봉으로 검증했습니다. 과열은 ADX가 최근 1년의 상위 1/3일 때이고, ADX가 가운데면 효율비로 가릅니다.{eq.rc?.oos && eq.rc.oos.secBetter < 0.6 ? " 처음 보는 시기에서는 절반을 조금 넘겼을 뿐이라 비중을 크게 바꿀 근거는 아닙니다." : ""}</p>
          <dl className="mt-5 space-y-3 text-sm">
            <div><dt className="text-ink-2">샤프 비율 (비중 그대로 → 규칙)</dt><dd className="text-3xl font-bold tabular-nums">{eq.rc?.base.toFixed(2)} <span className="text-ink-2">→</span> <span className="text-good">{eq.rc?.tilt.toFixed(2)}</span></dd></div>
            <div className="grid grid-cols-2 gap-4">
              <div><dt className="text-ink-2">좋아진 시기</dt><dd className="font-semibold tabular-nums">네 시기 중 {eq.rc?.periodsBetter}번</dd></div>
              <div><dt className="text-ink-2">처음 보는 시기에서 나은 비율</dt><dd className="font-semibold tabular-nums">{eq.rc?.oos ? `${Math.round(eq.rc.oos.secBetter * 100)}% (샤프 평균 ${signed(eq.rc.oos.secMinusBase, 2)})` : "–"}</dd></div>
              <div className="col-span-2"><dt className="text-ink-2">ADX가 높을 때와 낮을 때의 차이, 그 뒤 20일 손익</dt><dd className="font-semibold tabular-nums">{adx ? fmtDiff("S1", adx.diff) : "–"}</dd></div>
            </div>
          </dl>
        </div>
        <EquityCurve kind="스윙" scope="주가지수" />
      </section>

      <section aria-label="함께 볼 결과" className="grid gap-4 lg:grid-cols-3">
        {cards.map((c) => (
          <a key={c.t} href={c.href} className="panel group block p-5 transition-colors hover:border-accent">
            <h2 className="text-sm font-semibold">{c.t}</h2>
            <p className="mt-2 text-2xl font-bold tabular-nums">{c.big}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{c.body}</p>
            <span className="link mt-3 inline-block text-[13px]">자세히 보기</span>
          </a>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-semibold">어디까지 통과했나</h2>
        <p className="mt-1 max-w-[80ch] text-[13px] text-ink-2">세 관문을 모두 지나야 앱에서 &lsquo;규칙&rsquo;으로 진하게 보여 줍니다. 첫 관문만 지난 섹터는 &lsquo;참고&rsquo;입니다. 변동성 비중은 국면 규칙과 따로 검증했습니다.</p>
        <div className="panel scroll-x mt-3">
          <table className="tbl min-w-[840px]">
            <thead><tr><th scope="col" className="!pl-4 text-left">범위</th><th scope="col" className="text-left">1. 지표에 따라 결과가 갈렸나</th><th scope="col" className="text-left">2. 비중 규칙으로 나아졌나</th><th scope="col" className="text-left">3. 처음 보는 시기에서도 나았나</th><th scope="col" className="text-right">샤프</th><th scope="col" className="text-left">변동성 비중</th><th scope="col" className="!pr-4 text-left">쓰는 법</th></tr></thead>
            <tbody>
              {all.map((g) => (
                <tr key={g.kind + g.scope} className="border-t">
                  <th scope="row" className="whitespace-nowrap !bg-transparent !pl-4 text-left !font-semibold !text-ink">{g.kind} · {g.scope}</th>
                  <td className="p-2"><Mark v={g.pass[0]} />{g.found > 0 && <span className="ml-2 text-ink-2">판정 {g.found}개</span>}</td>
                  <td className="p-2"><Mark v={g.pass[1]} />{g.rc && <span className="ml-2 text-ink-2">네 시기 중 {g.rc.periodsBetter}번</span>}</td>
                  <td className="p-2"><Mark v={g.pass[2]} />{g.rc?.oos && <span className="ml-2 tabular-nums text-ink-2">{Math.round(g.rc.oos.secBetter * 100)}%</span>}</td>
                  <td className="whitespace-nowrap p-2 text-right tabular-nums">{sharpe(g)}</td>
                  <td className="whitespace-nowrap p-2">{sizeMode(g.kind, g.scope) ? <span className="chip chip-good">{sizeMode(g.kind, g.scope) === "주마다" ? "통과" : "줄이기만"}</span> : <span className="chip chip-mid">탈락</span>}</td>
                  <td className="whitespace-nowrap p-2 !pr-4 font-medium">{g.pass.every(Boolean) ? <span className="text-good">규칙으로 사용</span> : g.pass[0] ? "참고만" : <span className="text-ink-2">국면 판단 없이 운용</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {n && <p className="mt-3 max-w-[90ch] text-[13px] leading-relaxed text-ink-2">첫 관문을 우연으로 지날 수도 있습니다. 지표와 날짜의 짝을 무작위로 {n["스윙"].n}번 끊어 다시 재 보니 우연으로는 스윙 평균 {n["스윙"].mean.toFixed(1)}개, 데이 평균 {n["데이"].mean.toFixed(1)}개가 통과했고, 실제로는 {n["스윙"].actual}개와 {n["데이"].actual}개가 통과했습니다(위 표의 판정에 섹터를 합친 '전체' 판정까지 센 수). 그중 한두 개는 운일 수 있습니다.</p>}
      </section>
      <Insights />
    </div>
  );
}
