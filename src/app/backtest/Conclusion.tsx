"use client";
import dynamic from "next/dynamic";
import { gates, type Gate } from "@/lib/gates";
import { RESULTS, fmtDiff } from "@/lib/regimeRules";
import { SIZE_ROWS, sizeMode } from "@/lib/volsize";
import { US3 } from "@/lib/stages";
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
  const use = [
    vs && { href: "#sizing", t: "변동성에 맞춰 계약 수 조절", v: "쓰세요", c: "text-good", big: `최대 낙폭 ${vs.dd0.toFixed(2)} → ${vs.dd.toFixed(2)}`, body: "주가지수 스윙 결과이고, 단위는 1년 흔들림의 배수입니다. 금속과 코인 스윙에서도 낙폭이 줄었습니다. 농산 스윙과 나스닥100 데이는 줄일 때만 효과가 있었습니다." },
    { href: "#rules", t: "주가지수 추세 국면", v: "참고하세요", c: "text-ink", big: `샤프 ${eq.rc?.base.toFixed(2) ?? "–"} → ${eq.rc?.tilt.toFixed(2) ?? "–"}`, body: `과열일 때 줄이고 유리할 때 늘린 결과입니다. 네 시기 중 ${eq.rc?.periodsBetter ?? "–"}번 나았지만${eq.rc?.oos ? `, 처음 보는 시기에서는 ${Math.round(eq.rc.oos.secBetter * 100)}%에서만 나아` : ""} 크게 바꿀 근거는 아닙니다.` },
    { href: "#verdicts", t: "다른 섹터의 추세 국면과 데이 지표", v: "쓰지 마세요", c: "text-hot", big: "규칙으로 바꿔도 나아지지 않음", body: "금속, 축산, 코인, 국내 데이는 차이가 있었지만 비중을 조절하는 규칙으로 바꾸면 끝까지 나아지지 않았습니다. 에너지, 농산, 통화, 금리는 차이도 없었습니다." },
  ].filter((c) => !!c);
  return (
    <div className="space-y-10">
      <section aria-labelledby="use">
        <h2 id="use" className="sr-only">무엇을 써도 되나</h2>
        <ul className="panel overflow-hidden">
          {use.map((c) => (
            <li key={c.t} className="border-t first:border-t-0">
              <a href={c.href} className="grid gap-x-6 gap-y-1 p-4 hover:bg-raised sm:p-5 md:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1.5fr)_1rem] md:items-center">
                <span className={`text-lg font-bold ${c.c}`}>{c.v}</span>
                <span><span className="block font-semibold">{c.t}</span><span className="block text-sm tabular-nums">{c.big}</span></span>
                <span className="text-sm leading-relaxed text-ink-2">{c.body}</span>
                <svg width="16" height="16" viewBox="0 0 16 16" className="hidden text-ink-2 md:block" aria-hidden><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
              </a>
            </li>
          ))}
        </ul>
        {US3 && <p className="mt-4 text-sm">S&amp;P500, 나스닥100, 다우를 같은 위험으로 함께 하면 실제로는 {US3.eff.toFixed(1)}종목에 나눈 정도입니다. <a href="#sizing-joint" className="link">함께 잃는 위험</a></p>}
      </section>

      <section aria-labelledby="curve" className="panel p-4 sm:p-5">
        <h2 id="curve" className="text-lg font-semibold">주가지수 추세 국면을 따랐다면</h2>
        <p className="mb-3 mt-1 text-sm text-ink-2">ADX가 높을 때와 낮을 때의 그 뒤 20일 손익 차이는 {adx ? fmtDiff("S1", adx.diff) : "–"}였습니다.</p>
        <EquityCurve kind="스윙" scope="주가지수" />
      </section>

      <section>
        <h2 className="text-lg font-semibold">섹터마다 어디까지 확인됐나</h2>
        <p className="mt-1 max-w-[80ch] text-[13px] text-ink-2">추세 국면은 세 단계를 모두 지나야 오늘 판단에 색으로 보여 줍니다. 계약 수 조절은 따로 확인했습니다.</p>
        <div className="panel scroll-x mt-3">
          <table className="tbl min-w-[840px]">
            <thead><tr><th scope="col" className="!pl-4 text-left">범위</th><th scope="col" className="text-left">1. 지표에 따라 결과가 갈렸나</th><th scope="col" className="text-left">2. 비중 규칙으로 나아졌나</th><th scope="col" className="text-left">3. 처음 보는 시기에서도 나았나</th><th scope="col" className="text-right">샤프</th><th scope="col" className="text-left">계약 수 조절</th><th scope="col" className="!pr-4 text-left">추세 국면</th></tr></thead>
            <tbody>
              {all.map((g) => (
                <tr key={g.kind + g.scope} className="border-t">
                  <th scope="row" className="whitespace-nowrap !bg-transparent !pl-4 text-left !font-semibold !text-ink">{g.scope} {g.kind}</th>
                  <td className="p-2"><Mark v={g.pass[0]} />{g.found > 0 && <span className="ml-2 text-ink-2">판정 {g.found}개</span>}</td>
                  <td className="p-2"><Mark v={g.pass[1]} />{g.rc && <span className="ml-2 text-ink-2">네 시기 중 {g.rc.periodsBetter}번</span>}</td>
                  <td className="p-2"><Mark v={g.pass[2]} />{g.rc?.oos && <span className="ml-2 tabular-nums text-ink-2">{Math.round(g.rc.oos.secBetter * 100)}%</span>}</td>
                  <td className="whitespace-nowrap p-2 text-right tabular-nums">{sharpe(g)}</td>
                  <td className="whitespace-nowrap p-2">{sizeMode(g.kind, g.scope) ? <span className="chip chip-good">{sizeMode(g.kind, g.scope) === "주마다" ? "통과" : "줄이기만"}</span> : <span className="chip chip-mid">탈락</span>}</td>
                  <td className="whitespace-nowrap p-2 !pr-4 font-medium">{g.pass.every(Boolean) ? <span className="text-good">참고할 만함</span> : g.pass[0] ? "쓰지 않음" : <span className="text-ink-2">판단 없음</span>}</td>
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
