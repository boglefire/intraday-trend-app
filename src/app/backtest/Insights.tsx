// 검증 결과를 어디에 쓰는지로 묶은 요약
import { RESULTS, fmtLevel, ruleCheck } from "@/lib/regimeRules";
import { signed } from "@/lib/labels";
import { S10, US3 } from "@/lib/stages";

const pct = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${Math.round(v * 100)}%`);

export default function Insights() {
  const rob = (s: string, i: string, o: string) => RESULTS.stage4?.robust?.find((x) => x.scope === s && x.ind === i && x.out === o);
  const er = rob("국내", "er", "D3"), adx = rob("주가지수", "adx", "S1");
  const pers = (k: string, s: string, i: string) => RESULTS.persistence.find((x) => x.kind === k && x.scope === s && x.ind === i)?.persist20 ?? null;
  const base = RESULTS.baseline["스윙"] ?? {};
  const order = Object.entries(base).sort((a, b) => (b[1].S1 ?? 0) - (a[1].S1 ?? 0));
  const eq = ruleCheck("스윙", "주가지수"), lv = ruleCheck("스윙", "축산");
  const Group = ({ title, items }: { title: string; items: React.ReactNode[] }) => (
    <div className="panel p-4">
      <div className="text-sm font-semibold mb-1">{title}</div>
      <ul className="list-disc pl-4 space-y-1 text-[13px] leading-relaxed">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">어디에 쓰나</h2>
      <p className="text-xs text-ink-2">다른 탭의 표와 그림에서 나온 결론을 어디에 쓰는지로 묶었습니다. 일봉으로 흉내 낸 매매(장중 돌파, 5일 채널 돌파) 기준이며 매매 권유가 아닙니다.</p>
      <div className="grid md:grid-cols-2 gap-3">
        <Group title="바로 운용에 쓸 것" items={[
          <>스윙 <b>주가지수</b>는 ADX가 상위 1/3(추세 과열)이면 비중을 줄입니다. 선물을 매매해도 판단은 지수로 합니다. 규칙으로 바꾸면 샤프가 {eq?.base.toFixed(2)} → {eq?.tilt.toFixed(2)}로 좋아졌고(네 시기 중 {eq?.periodsBetter}번), 시기 하나를 빼고 고른 규칙도 빼 둔 시기에서 {eq?.oos ? `${Math.round(eq.oos.secBetter * 100)}%(평균 ${signed(eq.oos.secMinusBase, 2)})` : "–"} 나았습니다. 처음 보는 시기까지 버틴 유일한 규칙입니다.</>,
          <>과열의 손해는 대부분 <b>매도로 뒤집는 진입</b>에서 났습니다(주가지수 매도 {signed(adx?.short, 2)}, 매수 {signed(adx?.long, 2)} ATR). 강한 추세 끝에서 반대로 타는 신호를 특히 조심합니다.</>,
          <>스윙 판단은 효과가 오래 갑니다(ADX 과열의 영향 5일 {signed(adx?.h5, 2)} → 20일 {signed(adx?.h20, 2)} → 40일 {signed(adx?.h40, 2)} ATR). 매일 볼 필요 없이 1주일에 한 번쯤 확인하면 됩니다.</>,
        ]} />
        <Group title="위험 관리에 쓸 것" items={[
          <><b>변동성 수준</b>은 20일 뒤에도 같은 국면일 확률이 {pct(pers("스윙", "주가지수", "vol_ratio"))}로 가장 오래 갑니다(ADX {pct(pers("스윙", "주가지수", "adx"))}, 효율비 {pct(pers("스윙", "주가지수", "er"))}, 우연이면 33%). 그래서 변동성이 커지면 계약 수를 줄이는 방식이 주가지수·금속·코인 스윙의 낙폭을 줄였습니다. 에너지·축산·통화·금리에서는 통과하지 못했습니다.</>,
          <>비슷한 지수를 여러 개 하는 것은 나눈 것이 아닙니다. 미국 지수 세 종목은 실제로 {US3?.eff.toFixed(1)}종목, 코인 네 종목은 {S10?.sets.find((s) => s.name === "코인")?.eff.toFixed(1)}종목에 나눈 정도였습니다.</>,
          <>데이: 효율비가 높으면 다음 1주일에 추세일이 많아집니다(5일 {er ? `${signed(er.h5 * 100, 1)}%p` : "–"}, 20일 {er ? `${signed(er.h20 * 100, 1)}%p` : "–"}). 휩쏘 날도 함께 늘어나 &apos;판을 키울 때&apos;가 아니라 &apos;움직임이 커질 것을 대비할 때&apos;입니다(비중 규칙은 샤프를 낮춤).</>,
          <>금속은 변동성 수준이 높아지면 그 뒤 추세 지속도가 낮았습니다.</>,
        ]} />
        <Group title="시스템 배분에 참고할 것" items={[
          <>5일 채널 돌파의 섹터별 20일 평균 손익(ATR): {order.map(([s, v]) => `${s} ${fmtLevel("S1", v.S1)}`).join(" · ")}. 코인이 가장 좋고, 에너지만 손실입니다.</>,
          <>에너지·농산·통화·금리는 국면 지표가 걸러 주지 못했습니다. 이 섹터의 추세 시스템은 국면 판단 없이 그대로 운용합니다.</>,
          <>코인은 큰 몸통이 이어진 뒤 추세 추종이 약했지만(−1.18 ATR) 2020년 뒤에는 규칙으로 도움이 안 됐습니다. 효과가 약해지는 중일 수 있습니다(추정).</>,
          <>축산은 ADX 과열 뒤 추세 지속도가 낮았고 비중 규칙도 좋아 보였지만, 처음 보는 시기에서는 나아지지 않았습니다({lv?.oos ? `${Math.round(lv.oos.secBetter * 100)}%, 평균 ${signed(lv.oos.secMinusBase, 2)}` : "–"}). 휩쏘가 많았던 뒤 추세 추종이 나았던 결과도 5등분에서 꾸준하지 않았습니다. 참고로만 봅니다.</>,
        ]} />
        <Group title="하지 말 것" items={[
          <>다음 날 방향 예측: 어떤 계산으로도 48~50%였습니다.</>,
          <>최근 몇 년만 보고 고른 규칙: 예전 결론(추세 시기 + 효율비 → 20일 모멘텀)은 2020년 뒤에만 맞았고 2001~2019년에는 통하지 않았습니다.</>,
          <>같은 정보를 겹쳐 확신하기: 몸통 크기와 추세일 비율은 상관 0.7~0.8, 효율비와 ADX는 0.4~0.5입니다. 대표 지표 하나만 봅니다.</>,
          <>미국 데이를 24시간 선물 일봉으로 판단하기: 정규장 지수와 판정이 50~60%만 일치합니다. 나스닥100 지수로 봅니다.</>,
          <>설정 다듬기: 해마다 다시 골라도 {RESULTS.walkForward.length}개 중 {RESULTS.walkForward.filter((w) => w.better).length}개만 나아졌습니다. 20일·250일 고정으로 충분합니다.</>,
          <>종목마다 성격을 골라 쓰기: 금이 최근 주가지수와 비슷한 것처럼 종목 단위 차이는 있지만, 종목만의 성격은 앞 절반과 뒤 절반에서 이어지지 않았고(상관 {RESULTS.stage5?.persist?.["전체"] ? signed(RESULTS.stage5.persist["전체"].rho, 2) : "–"}) 종목 규칙은 처음 보는 시기에서 섹터 규칙보다 낫지 않았습니다.</>,
        ]} />
      </div>
    </section>
  );
}

