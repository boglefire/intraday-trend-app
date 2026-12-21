// 시장 국면 분석(2026-12-21) 결과. 숫자는 src/data/regime-results.json(분석 코드가 만든 집계값)에서 읽습니다.
import { RESULTS, IND_LABEL, OUT_LABEL, OUT_NOTE, fmtDiff, fmtLevel, type Verdict } from "@/lib/regimeRules";

const IND_ORDER = ["niti_ma", "er", "vol_ratio", "adx", "ac60", "trend_frac", "chop_frac"];
const SECTORS = ["주가지수", "에너지", "금속", "축산", "농산", "통화", "금리", "코인"];
const AGREE_COLS = ["niti_ma", "er", "vol_ratio", "adx", "ac60", "trend_frac", "chop_frac"];
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${Math.round(v * 100)}%`);

function find(kind: string, scope: string, ind: string, out: string): Verdict | undefined {
  return RESULTS.verdicts.find((v) => v.kind === kind && v.scope === scope && v.ind === ind && v.out === out);
}
function VCell({ v }: { v?: Verdict }) {
  if (!v) return <td className="p-1 text-center text-muted-foreground">–</td>;
  const periods = v.scope === "코인" ? RESULTS.coin_periods : RESULTS.periods;
  const title = [
    `상위−하위 ${fmtDiff(v.out, v.diff)} (99% 구간 ${fmtDiff(v.out, v.ci99[0])} ~ ${fmtDiff(v.out, v.ci99[1])})`,
    ...v.period_diffs.map((d, i) => `${periods[i]}: ${fmtDiff(v.out, d)}`),
    `같은 방향 시기 ${v.same_dir_periods}/4 · 종목 ${v.n_targets}개`,
  ].join("\n");
  const cls = v.useful ? (v.diff > 0 ? "bg-emerald-50 text-emerald-800 font-semibold" : "bg-amber-50 text-amber-800 font-semibold") : "text-muted-foreground";
  return (
    <td className={`p-1 text-center whitespace-nowrap tabular-nums ${cls}`} title={title}>
      {fmtDiff(v.out, v.diff)}
      <span className="ml-1 text-[10px] font-normal opacity-70">{v.same_dir_periods}/4</span>
      {v.useful && v.broad && <sup className="ml-0.5">널리</sup>}
      {v.seen_only && <sup className="ml-0.5">†</sup>}
      {v.small_sample && <sup className="ml-0.5">‡</sup>}
    </td>
  );
}
function VerdictTable({ kind, scopes, outs }: { kind: "데이" | "스윙"; scopes: string[]; outs: Verdict["out"][] }) {
  const inds = IND_ORDER.filter((i) => RESULTS.verdicts.some((v) => v.kind === kind && v.ind === i));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-muted/60 text-muted-foreground">
          <tr>
            <th className="text-left p-2">지표 (상위 1/3 − 하위 1/3)</th>
            <th className="text-left p-2">그 뒤 20일 결과</th>
            {scopes.map((s) => <th key={s} className="p-2">{s}</th>)}
          </tr>
        </thead>
        <tbody>
          {inds.map((ind) =>
            outs.map((out, k) => (
              <tr key={ind + out} className={k === outs.length - 1 ? "border-b" : ""}>
                {k === 0 && <td className="p-2 align-top font-medium" rowSpan={outs.length}>{IND_LABEL[ind]}</td>}
                <td className="p-1 text-muted-foreground whitespace-nowrap" title={OUT_NOTE[out]}>{OUT_LABEL[out]}</td>
                {scopes.map((s) => <VCell key={s} v={find(kind, s, ind, out)} />)}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
function Card({ tone, title, value, sub, children }: { tone: "good" | "bad" | "warn"; title: string; value: string; sub: string; children: React.ReactNode }) {
  const color = tone === "good" ? "border-l-emerald-500" : tone === "bad" ? "border-l-rose-400" : "border-l-amber-400";
  return (
    <div className={`bg-background border border-l-4 ${color} rounded-lg p-4`}>
      <div className="text-xs text-muted-foreground">{title}</div>
      <div className="text-2xl font-bold tabular-nums mt-0.5">{value}</div>
      <div className="text-xs text-muted-foreground">{sub}</div>
      <p className="text-xs mt-2 leading-relaxed">{children}</p>
    </div>
  );
}

export default function RegimeResults() {
  const v = (k: string, s: string, i: string, o: string) => find(k, s, i, o)!;
  const pers = (k: string, s: string, i: string) => RESULTS.persistence.find((x) => x.kind === k && x.scope === s && x.ind === i)?.persist20 ?? null;
  const dayBase = RESULTS.baseline["데이"]?.["국내"];
  const better = RESULTS.walkForward.filter((w) => w.better).length;
  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-sm font-semibold text-muted-foreground mb-2">
          핵심 결론 · 시장 국면 분석 {RESULTS.generated} · 2001년부터(코인 2014년부터) · 네 시기 중 세 시기 이상 같은 방향 + 99% 구간이 0을 넘을 때만 &apos;쓸모 있음&apos;
        </h2>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <Card tone="good" title="데이(국내 선물) · 효율비 상위 1/3 → 그 뒤 20일 추세일" value={fmtDiff("D3", v("데이", "국내", "er", "D3").diff)} sub={`평균 ${fmtLevel("D3", dayBase?.D3)} · 네 시기 ${v("데이", "국내", "er", "D3").same_dir_periods}/4 같은 방향`}>
            효율비·NITI MA·추세일 비율이 높으면 그 뒤 한 달쯤 추세일이 조금 더 많고 장중 돌파 성과도 조금 낫습니다(효율비 {fmtDiff("D1", v("데이", "국내", "er", "D1").diff)}/일). 효과가 작아 비중을 조금 조절하는 정도의 근거입니다.
          </Card>
          <Card tone="warn" title="스윙(주가지수) · ADX 상위 1/3 → 그 뒤 20일 5일 채널 돌파" value={fmtDiff("S1", v("스윙", "주가지수", "adx", "S1").diff)} sub={`평균 ${fmtLevel("S1", RESULTS.baseline["스윙"]?.["주가지수"]?.S1)} · 네 시기 ${v("스윙", "주가지수", "adx", "S1").same_dir_periods}/4 같은 방향`}>
            직관과 반대로, 이미 추세가 강할 때 그 뒤 채널 돌파 성과와 추세 지속도가 낮았습니다. 금속·축산에서도 ADX 상위 → 추세 지속도 낮음이 같은 방향으로 나와 &apos;널리&apos;로 표시됩니다.
          </Card>
          <Card tone="warn" title="스윙(코인) · NITI MA 상위 1/3 → 그 뒤 20일 5일 채널 돌파" value={fmtDiff("S1", v("스윙", "코인", "niti_ma", "S1").diff)} sub="Binance 자료로 다시 재도 같은 방향(−0.93) · 기간 짧음">
            장중 움직임이 큰 날이 이어진 뒤에는 채널 돌파 성과가 크게 낮았습니다. 다만 2020–26만 따로 봐도 뚜렷했던 결과(†)이고 자료가 2014년부터라 다른 섹터보다 덜 믿을 만합니다.
          </Card>
          <Card tone="bad" title="국면이 20일 뒤에도 같은 3분위일 확률" value={`${pct(pers("스윙", "주가지수", "er"))} / ${pct(pers("스윙", "주가지수", "vol_ratio"))}`} sub="효율비 / 변동성 비율 (주가지수) · 우연이면 33%">
            효율비·NITI·추세일 비율로 본 국면은 몇 주 안에 자주 바뀝니다. 변동성 비율과 자기상관은 오래 갑니다. 국면 판단은 수시로 다시 확인해야 합니다.
          </Card>
        </div>
      </section>

      <section className="bg-background border rounded-xl p-4 space-y-3">
        <h2 className="text-lg font-semibold">데이 트레이딩 판정표</h2>
        <p className="text-xs text-muted-foreground">
          국내는 코스피200·코스닥150·미국달러·10년국채 선물, 미국은 나스닥100 지수(정규장)입니다. 칸은 지표가 상위 1/3인 날과 하위 1/3인 날의 그 뒤 20일 결과 차이, 작은 숫자는 네 시기 중 같은 방향인 시기 수입니다.
          색칠한 칸만 &apos;쓸모 있음&apos;(초록 = 상위일 때 높음, 주황 = 상위일 때 낮음). † 2020–26만 따로 봐도 뚜렷(지난 분석에서 이미 본 시기), ‡ 종목이 적음. 칸에 마우스를 올리면 시기별 값과 99% 구간이 보입니다.
        </p>
        <VerdictTable kind="데이" scopes={["국내", "미국", "전체"]} outs={["D1", "D2", "D3"]} />
      </section>

      <section className="bg-background border rounded-xl p-4 space-y-3">
        <h2 className="text-lg font-semibold">스윙 트레이딩 판정표 (섹터별)</h2>
        <p className="text-xs text-muted-foreground">
          섹터마다 따로 판정합니다. &apos;널리&apos;는 두 섹터 이상에서 같은 방향으로 통과한 경우입니다. 해외 선물은 예스트레이더 연결선물(2003년부터, 그 전은 Yahoo 비율 연결)이고 만기 교체 갭을 보정했습니다. 코인의 네 시기는 {RESULTS.coin_periods.join(" · ")}입니다. &apos;전체&apos;는 코인을 뺀 합산이며 참고용입니다.
        </p>
        <VerdictTable kind="스윙" scopes={[...SECTORS, "전체"]} outs={["S1", "S2"]} />
      </section>

      <div className="grid xl:grid-cols-2 gap-6">
        <section className="bg-background border rounded-xl p-4 space-y-2">
          <h2 className="text-lg font-semibold">국면이 얼마나 오래 가나</h2>
          <p className="text-xs text-muted-foreground">오늘 3분위와 20거래일 뒤 3분위가 같을 확률. 아무 관계가 없으면 약 33%입니다.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-muted-foreground">
                <tr><th className="text-left p-2">지표</th><th className="p-2">데이 국내</th><th className="p-2">데이 미국</th>{SECTORS.map((s) => <th key={s} className="p-2">{s}</th>)}</tr>
              </thead>
              <tbody>
                {IND_ORDER.map((ind) => (
                  <tr key={ind} className="border-b">
                    <td className="p-2 font-medium whitespace-nowrap">{IND_LABEL[ind]}</td>
                    {[["데이", "국내"], ["데이", "미국"], ...SECTORS.map((s) => ["스윙", s])].map(([k, s]) => {
                      const x = pers(k, s, ind);
                      return <td key={k + s} className={`p-1 text-center tabular-nums ${x !== null && x >= 0.5 ? "font-semibold" : "text-muted-foreground"}`}>{pct(x)}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-background border rounded-xl p-4 space-y-2">
          <h2 className="text-lg font-semibold">1단계: 선물과 지수의 판정 일치도</h2>
          <p className="text-xs text-muted-foreground">같은 날 같은 지표의 3분위가 선물과 지수에서 같았던 비율(2001년부터). 미국은 24시간 선물과 정규장 지수의 추세일·흔드는 날 판정이 50~60%만 일치해, 미국 데이 판단은 나스닥100 지수로 합니다.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-muted-foreground">
                <tr><th className="text-left p-2">짝</th>{AGREE_COLS.map((c) => <th key={c} className="p-2">{IND_LABEL[c]}</th>)}</tr>
              </thead>
              <tbody>
                {RESULTS.agreement.map((a) => (
                  <tr key={a.pair} className="border-b">
                    <td className="p-2 whitespace-nowrap">{a.pair.replace("IDX-", "지수 ")}</td>
                    {a.rates.map((r, i) => <td key={i} className={`p-1 text-center tabular-nums ${r !== null && r < 65 ? "text-rose-600 font-semibold" : ""}`}>{r === null ? "–" : `${r}%`}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="bg-background border rounded-xl p-4 space-y-2">
        <h2 className="text-lg font-semibold">설정 다듬기(걸어가며 검증): {RESULTS.walkForward.length}개 중 {better}개만 고정 설정보다 나음</h2>
        <p className="text-xs text-muted-foreground">
          통과한 지표마다 해마다 그 전 자료로 설정(기간 10·20·40·60일 × 백분위 창 250·500일)을 고르고 다음 해에 확인했습니다. 시험하는 해에 걸치는 마지막 한 달은 학습에서 뺐습니다.
          &apos;나음&apos;은 전체와 네 시기 중 세 시기 이상에서 고정 설정(20일·250일)보다 차이가 컸을 때입니다. 대부분 고정 설정을 그대로 써도 된다는 뜻입니다.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr><th className="text-left p-2">구분</th><th className="text-left p-2">지표 → 결과</th><th className="p-2">가장 자주 고른 설정</th><th className="p-2">고정 대비</th>{RESULTS.periods.map((p) => <th key={p} className="p-2">{p}</th>)}<th className="p-2">판정</th></tr>
            </thead>
            <tbody>
              {RESULTS.walkForward.map((w) => (
                <tr key={w.kind + w.scope + w.ind + w.out} className="border-b">
                  <td className="p-2 whitespace-nowrap">{w.kind} · {w.scope}</td>
                  <td className="p-2 whitespace-nowrap">{IND_LABEL[w.ind]} → {OUT_LABEL[w.out as Verdict["out"]]}</td>
                  <td className="p-1 text-center">{w.most_chosen.replace("n", "").replace("/w", "일 · ")}일</td>
                  <td className="p-1 text-center tabular-nums">{fmtDiff(w.out as Verdict["out"], w.gain)}</td>
                  {w.period_gain.map((g, i) => <td key={i} className="p-1 text-center tabular-nums text-muted-foreground">{fmtDiff(w.out as Verdict["out"], g)}</td>)}
                  <td className={`p-1 text-center ${w.better ? "text-emerald-700 font-semibold" : "text-muted-foreground"}`}>{w.better ? "나음" : "고정 유지"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <details className="bg-background border rounded-xl p-4 text-sm">
        <summary className="cursor-pointer select-none font-semibold">검증 방법과 한계</summary>
        <ul className="mt-2 list-disc pl-5 space-y-1 text-muted-foreground text-xs leading-relaxed">
          <li><b>목적</b>: 매매 신호가 아니라 &apos;지금 시장이 어떤 국면인가&apos;를 데이 트레이딩과 스윙 트레이딩으로 나눠 읽는 것입니다.</li>
          <li><b>과최적화 방지</b>: 국면 지표 7개와 설정(20일, 백분위 창 250거래일)을 분석 전에 문서로 고정하고, 2001년부터 전체를 한 번만 쟀습니다. 결과를 보고 설정을 바꾸지 않았습니다.</li>
          <li><b>판정</b>: 날짜 60일 묶음 부트스트랩 99% 구간이 0을 넘고, 네 시기(2001–07, 2008–12, 2013–19, 2020–26) 중 세 시기 이상 같은 방향이며, 95% 수준에서 반대로 뚜렷한 시기가 없을 때만 &apos;쓸모 있음&apos;입니다.</li>
          <li><b>미래 자료</b>: 지표와 3분위는 그날까지의 자료로만 계산하고, 결과는 그다음 날부터 20일로 잽니다. 2001년 전 자료는 지표 준비 계산에만 씁니다.</li>
          <li><b>자료</b>: 국내 선물은 2019년까지 예스트레이더 연결선물, 그 뒤 data.go.kr 근월물. 해외 선물은 예스트레이더 연결선물(2003년부터)에 앞부분을 Yahoo(비공식) 원래 크기 선물로 비율 연결. 미니·마이크로는 원래 크기 선물로 분석했습니다. 해외 선물은 전날 ATR의 2배 넘는 시가 갭을 만기 교체로 보고 비율 보정했는데(23종목 1,277일), 진짜 밤사이 갭도 일부 지워졌을 수 있습니다(축산은 보정 전후 부호가 바뀐 칸이 14칸 중 4칸).</li>
          <li><b>흉내 낸 매매</b>: 결과는 일봉으로 흉내 낸 장중 돌파(시가 ± 전날 범위의 절반, 수수료 0.03 ATR)와 5일 채널 돌파입니다. 실제 분봉 시스템의 피라미딩이나 개별 필터가 들어간 손익과는 다를 수 있습니다.</li>
          <li><b>남은 한계</b>: 종목 목록을 지금 정했습니다(살아남은 종목 위주). 금리는 국내 10년국채 하나, 통화는 둘뿐이라 표본이 적습니다. 코인은 주말도 거래해 &apos;20일&apos;이 달력 약 3주입니다.</li>
        </ul>
      </details>
    </div>
  );
}
