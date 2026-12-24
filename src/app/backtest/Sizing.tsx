"use client";
// 9단계(변동성에 맞춘 비중)와 10단계(함께 잃는 위험)
import { useEffect } from "react";
import { signed } from "@/lib/labels";
import { S10, US3 } from "@/lib/stages";
import { SIZE_ROWS, sizeMode } from "@/lib/volsize";

const f2 = (x: number) => signed(x, 2, false);
const pc = (x: number) => `${Math.round(x * 100)}%`;

export default function Sizing() {
  // 결론의 '함께 잃는 위험' 카드에서 오면 그 표로 바로 갑니다.
  useEffect(() => { if (location.hash === "#sizing-joint") document.getElementById("joint")?.scrollIntoView(); }, []);
  const groups = Array.from(new Set(SIZE_ROWS.map((r) => `${r.kind}|${r.group}`))).map((k) => {
    const [kind, group] = k.split("|"), mode = sizeMode(kind, group);
    return { kind, group, mode, r: SIZE_ROWS.find((x) => x.kind === kind && x.group === group && x.mode === (mode ?? "주마다"))! };
  }).sort((a, b) => Number(!!b.mode) - Number(!!a.mode));
  const eq = groups.find((g) => g.kind === "스윙" && g.group === "주가지수")?.r;
  const us = US3;
  return (
    <div className="space-y-6">
      <section className="panel space-y-3 p-4 sm:p-5">
        <h2 className="text-lg font-semibold">변동성이 커지면 계약 수를 줄이는 것이 도움이 됐나</h2>
        {eq && <p className="max-w-[80ch] text-sm">주가지수 스윙에서는 도움이 됐습니다. 같은 흔들림으로 맞춰 비교하면 최대 낙폭이 {f2(eq.dd0)} → <b>{f2(eq.dd)}</b>, 가장 나쁜 20일 손실이 {f2(eq.worst0)} → <b>{f2(eq.worst)}</b>로 줄고 샤프는 {f2(eq.sharpe0)} → {f2(eq.sharpe)}였습니다.</p>}
        <div className="scroll-x rounded-lg border">
          <table className="tbl min-w-[760px]">
            <thead><tr><th scope="col" className="text-left">범위</th><th scope="col" className="text-left">통과한 방식</th><th scope="col">최대 낙폭</th><th scope="col">나쁜 20일</th><th scope="col">샤프</th><th scope="col">낙폭이 준 시기</th><th scope="col">낙폭이 준 종목</th></tr></thead>
            <tbody>
              {groups.map(({ kind, group, mode, r }) => (
                <tr key={kind + group} className={`border-t ${mode ? "" : "text-ink-2"}`}>
                  <th scope="row" className="whitespace-nowrap !bg-transparent text-left !text-ink">{kind} · {group}</th>
                  <td className="p-2">{mode ? <span className="chip chip-good">{mode === "주마다" ? "매주 늘리고 줄이기" : "줄이기만"}</span> : "탈락"}</td>
                  <td className="whitespace-nowrap p-2 text-center tabular-nums">{f2(r.dd0)} → {f2(r.dd)}</td><td className="whitespace-nowrap p-2 text-center tabular-nums">{f2(r.worst0)} → {f2(r.worst)}</td>
                  <td className="whitespace-nowrap p-2 text-center tabular-nums">{f2(r.sharpe0)} → {f2(r.sharpe)}</td><td className="p-2 text-center tabular-nums">{r.periods}/4</td><td className="p-2 text-center tabular-nums">{pc(r.symBetter)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="max-w-[90ch] list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-ink-2">
          <li><b className="text-ink">비중</b> = 최근 250거래일 변동성(ATR 20일 ÷ 종가)의 가운데 값 ÷ 지금 변동성. 0.25~2배로 자르고 매주 마지막 거래일에 바꿉니다. 비교 대상은 금액 비중을 늘 똑같이 두는 것입니다. 결론 탭의 샤프(주가지수 0.67)는 처음부터 ATR로 맞춘 손익이라 여기 값과 다릅니다.</li>
          <li>낙폭과 나쁜 20일은 1년 흔들림으로 나눈 값이라 비중 크기와 상관없이 비교됩니다. 탈락한 범위는 &apos;매주 늘리고 줄이기&apos;의 값을 보여 줍니다.</li>
          <li>기준(결과를 보기 전에 고정): 낙폭이 전체와 네 시기 중 셋 이상에서 줄고, 샤프가 0.05 넘게 나빠지지 않고, 종목 60% 이상에서 줄 것. 국내 데이는 묶음으로는 나았지만 종목 넷 중 하나에서만 줄어 탈락했습니다.</li>
          <li><b className="text-ink">국면 비중까지 함께 곱하면</b> 주가지수 스윙의 샤프는 변동성 비중만 쓸 때의 0.47에서 0.74로 올랐지만, 최대 낙폭도 1.68에서 1.90으로 커져 미리 정한 기준(5% 넘게 나빠지지 않을 것)에서 탈락했습니다. 이미 ATR로 정한 계약 수에 국면 비중을 곱할 때도 모양이 같았습니다(샤프 0.66 → 0.87, 낙폭 1.87 → 2.12). 국면 규칙은 이 자료에서 고른 것이라 실제 효과는 이보다 작다고 보는 것이 맞습니다. 그래서 첫 화면은 두 배수를 곱하지 않습니다.</li>
          <li>데이의 샤프는 일봉으로 흉내 낸 값이라 실제보다 훨씬 높게 나옵니다. 전과 후의 차이만 보세요.</li>
        </ul>
      </section>

      {S10 && (
        <section id="joint" className="panel space-y-3 p-4 sm:p-5">
          <h2 className="text-lg font-semibold">여러 종목을 같이 하면 실제로 몇 종목에 나눈 것과 같은가</h2>
          {us && <p className="max-w-[80ch] text-sm">S&amp;P500·나스닥100·다우 세 종목을 같은 위험으로 하면 실제로는 <b>{us.eff.toFixed(1)}종목</b>에 나눈 정도입니다. 셋의 합이 나빴던 주에는 평균 {pc(us.loseBad)}가 함께 잃었습니다(서로 무관했다면 {pc(us.loseNull)}).</p>}
          <div className="scroll-x rounded-lg border">
            <table className="tbl min-w-[720px]">
              <thead><tr><th scope="col" className="text-left">묶음</th><th scope="col">종목 수</th><th scope="col" className="text-left">실질 종목 수</th><th scope="col">평균 상관</th><th scope="col">나쁜 주에 함께 잃은 비율</th><th scope="col">서로 무관했다면</th></tr></thead>
              <tbody>
                {S10.sets.map((s) => (
                  <tr key={s.name} className="border-t">
                    <th scope="row" className="whitespace-nowrap !bg-transparent text-left !text-ink">{s.name}</th><td className="p-2 text-center tabular-nums">{s.n}</td>
                    <td className="p-2"><span className="flex items-center gap-2"><span className="relative block h-2 w-32 rounded-full bg-line" aria-hidden><span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${(s.eff / s.n) * 100}%` }} /></span><b className="tabular-nums">{s.eff.toFixed(1)}</b></span></td>
                    <td className="p-2 text-center tabular-nums">{f2(s.rho)}</td><td className="p-2 text-center tabular-nums">{pc(s.loseBad)}</td><td className="p-2 text-center tabular-nums text-ink-2">{pc(s.loseNull)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="max-w-[90ch] list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-ink-2">
            <li>종목마다 같은 위험으로 5일 채널 돌파를 했을 때의 한 주 손익으로 쟀습니다. &apos;나쁜 주&apos;는 묶음 평균이 하위 10%인 주입니다.</li>
            <li>가격이 아니라 스윙 손익의 상관이라, 가격 상관보다 낮게 나옵니다.</li>
            <li>종목 짝마다의 상관은 앞 절반과 뒤 절반의 순위 상관이 {f2(S10.rho)}로, 미리 정한 기준 0.5에 못 미쳤습니다. 그래서 내 종목 조합을 계산해 주는 기능은 넣지 않았고, 묶음 값만 대략의 크기로 보세요.</li>
          </ul>
        </section>
      )}
    </div>
  );
}
