"use client";
// 시장 국면 분석(2026-12-21) 결과. 숫자는 src/data/regime-results.json(분석 코드가 만든 집계값)에서 읽습니다.
import { useState } from "react";
import { STAGE7 } from "@/lib/scaleup";
import { SharpeBars, EquityGrid, ChanceHist, QuintileGrid, PersistBars } from "./Charts";
import { RESULTS, IND_LABEL, OUT_LABEL, OUT_NOTE, fmtDiff, fmtLevel, ruleCheck, type Verdict } from "@/lib/regimeRules";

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
      {v.useful && (
        <div className="text-[10px] font-normal tracking-wider" aria-label="시기별 방향">
          {v.period_diffs.map((d, i) => (
            <span key={i} className={d === null ? "opacity-40" : Math.sign(d) === Math.sign(v.diff) ? "" : "text-rose-600"}>{d === null ? "·" : d > 0 ? "▲" : "▼"}</span>
          ))}
        </div>
      )}
    </td>
  );
}
function VerdictTable({ kind, scopes, outs }: { kind: "데이" | "스윙"; scopes: string[]; outs: Verdict["out"][] }) {
  const [all, setAll] = useState(false);
  const hit = (ind: string, out: string) => scopes.some((s) => find(kind, s, ind, out)?.useful);
  const inds = IND_ORDER.filter((i) => RESULTS.verdicts.some((v) => v.kind === kind && v.ind === i) && (all || outs.some((o) => hit(i, o))));
  const outsFor = (ind: string) => (all ? outs : outs.filter((o) => hit(ind, o)));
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
            outsFor(ind).map((out, k, arr) => (
              <tr key={ind + out} className={k === arr.length - 1 ? "border-b" : ""}>
                {k === 0 && <td className="p-2 align-top font-medium" rowSpan={arr.length}>{IND_LABEL[ind]}</td>}
                <td className="p-1 text-muted-foreground whitespace-nowrap" title={OUT_NOTE[out]}>{OUT_LABEL[out]}</td>
                {scopes.map((s) => <VCell key={s} v={find(kind, s, ind, out)} />)}
              </tr>
            ))
          )}
          {outs.map((out) => (
            <tr key={"base" + out} className="bg-muted/30 text-muted-foreground">
              <td className="p-2 whitespace-nowrap">평균(비교 기준)</td>
              <td className="p-1 whitespace-nowrap">{OUT_LABEL[out]}</td>
              {scopes.map((s) => <td key={s} className="p-1 text-center tabular-nums">{fmtLevel(out, RESULTS.baseline[kind]?.[s]?.[out])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={() => setAll(!all)} className="mt-2 text-xs text-primary underline underline-offset-2">
        {all ? "통과한 줄만 보기" : "통과하지 못한 지표까지 전부 보기"}
      </button>
    </div>
  );
}
// 카드 색: 초록 = 운용 규칙으로 바꿔도 성과가 좋아짐, 주황 = 차이는 있으나 규칙으로 바꾸면 나아지지 않음, 회색 = 주의점
function Card({ tone, title, value, sub, children }: { tone: "good" | "warn" | "note"; title: string; value: string; sub: string; children: React.ReactNode }) {
  const color = tone === "good" ? "border-l-emerald-500" : tone === "warn" ? "border-l-amber-400" : "border-l-slate-400";
  return (
    <div className={`bg-background border border-l-4 ${color} rounded-lg p-4`}>
      <div className="text-xs text-muted-foreground">{title}</div>
      <div className="text-2xl font-bold tabular-nums mt-0.5">{value}</div>
      <div className="text-xs text-muted-foreground">{sub}</div>
      <p className="text-xs mt-2 leading-relaxed">{children}</p>
    </div>
  );
}

const SCOPE_ORDER: [string, string][] = [["데이", "국내"], ["스윙", "주가지수"], ["스윙", "금속"], ["스윙", "축산"], ["스윙", "코인"]];
function RuleBacktest() {
  const o = RESULTS.stage4?.overlay;
  if (!o?.length) return null;
  const get = (k: string, s: string, m: string, p: string) => o.find((x) => x.kind === k && x.scope === s && x.mode === m && x.period === p);
  const per = ["시기1", "시기2", "시기3", "시기4"];
  return (
    <section className="bg-background border rounded-xl p-4 space-y-2">
      <h2 className="text-lg font-semibold">운용 규칙으로 바꿨을 때 (비중 조절 백테스트)</h2>
      <p className="text-xs text-muted-foreground">
        차트의 판단과 같은 점수로 그날 종가에 다음 날 비중을 정했습니다. &apos;줄이기&apos;는 불리한 쪽이면 0.5, &apos;기울이기&apos;는 불리 0.5 · 유리 1.5, 나머지는 1입니다. 비중을 바꾼 만큼 0.03 ATR을 비용으로 뺐습니다.
        손익은 데이는 장중 돌파, 스윙은 5일 채널 돌파의 날마다 값이고 종목마다 같은 비중으로 섞었습니다. 샤프는 비중 크기와 상관없는 비교입니다. 데이 미국은 쓸 판정(추세일·돌파)이 없어 뺐습니다.
      </p>
      <SharpeBars />
      <EquityGrid />
      <details className="text-xs">
        <summary className="cursor-pointer select-none text-primary">숫자 표 보기 (시기별 샤프·연 손익·낙폭)</summary>
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="text-left p-2">범위</th><th className="text-left p-2">규칙</th><th className="p-2">샤프(전체)</th>
              {RESULTS.periods.map((p) => <th key={p} className="p-2">{p}</th>)}
              <th className="p-2">연 손익(ATR)</th><th className="p-2">최대 낙폭(ATR)</th><th className="p-2">비중 0.5인 날</th>
            </tr>
          </thead>
          <tbody>
            {SCOPE_ORDER.map(([k, s]) =>
              (["그대로", "줄이기", "기울이기"] as const).map((m, i) => {
                const all = get(k, s, m, "전체");
                const base = (p: string) => get(k, s, "그대로", p)?.sharpe ?? NaN;
                if (!all) return null;
                return (
                  <tr key={k + s + m} className={i === 2 ? "border-b" : ""}>
                    {i === 0 && <td className="p-2 align-top font-medium whitespace-nowrap" rowSpan={3}>{k} · {s}</td>}
                    <td className="p-1 whitespace-nowrap">{m}</td>
                    <td className={`p-1 text-center tabular-nums ${m !== "그대로" && all.sharpe > base("전체") ? "text-emerald-700 font-semibold" : m !== "그대로" ? "text-rose-600" : ""}`}>{all.sharpe.toFixed(2)}</td>
                    {per.map((p) => {
                      const x = get(k, s, m, p)?.sharpe ?? NaN;
                      return <td key={p} className={`p-1 text-center tabular-nums ${m === "그대로" ? "text-muted-foreground" : x > base(p) ? "text-emerald-700" : "text-rose-600"}`}>{Number.isFinite(x) ? x.toFixed(2) : "–"}</td>;
                    })}
                    <td className="p-1 text-center tabular-nums">{all.per_year.toFixed(1)}</td>
                    <td className="p-1 text-center tabular-nums">{all.maxdd.toFixed(1)}</td>
                    <td className="p-1 text-center tabular-nums text-muted-foreground">{m === "그대로" ? "–" : pct(all.low_share)}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      </details>
      <p className="text-xs text-muted-foreground">
        표의 초록은 그대로보다 샤프가 높은 칸, 빨강은 낮은 칸입니다. 코인은 주말도 거래해 연 손익을 252일로 환산한 값이 실제보다 작게 나옵니다(비교에는 영향 없음). 일봉으로 흉내 낸 장중 돌파는 장중 순서를 모르는 탓에 실제보다 좋게 나오는 경향이 있어, 데이의 절대 수준은 믿지 말고 규칙 간 비교만 보세요.
      </p>
    </section>
  );
}
// 5단계: 종목별 판정. 섹터를 종목별로 나눌 가치가 있는지 처음 보는 시기에서 확인합니다.
function PerSymbol() {
  const s = RESULTS.stage5;
  if (!s?.lopo?.length) return null;
  const pc = (x: number) => `${Math.round(x * 100)}%`;
  const sg = (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(2)}`;
  const all = s.persist?.["전체"];
  const nul = s.null?.["전체"];
  return (
    <section className="bg-background border rounded-xl p-4 space-y-2">
      <h2 className="text-lg font-semibold">종목별로 나눠 보면</h2>
      <p className="text-xs text-muted-foreground">
        같은 기준(99% 구간, 네 시기 중 세 시기 같은 방향)을 종목 하나하나에 적용했습니다. 섹터를 종목별로 나눌지는 결과를 보기 전에 정한 기준(처음 보는 시기에서 종목 규칙이 섹터 규칙보다 나은 비율 60% 이상, 그리고 종목 성격이 앞뒤 절반에서 이어질 것)으로 정했습니다.
      </p>
      <ul className="list-disc pl-5 text-xs space-y-1 leading-relaxed">
        <li>종목 하나로 통과한 판정은 {nul ? `${nul.actual}개로, 우연이면 평균 ${nul.mean.toFixed(0)}개` : "–"}보다 많았습니다. 종목 단위 차이도 실제로 있다는 뜻이지만, 그중 {nul ? nul.mean.toFixed(0) : "–"}개 안팎은 운일 수 있습니다.</li>
        <li>종목이 섹터 평균과 다른 정도는 앞 절반(2001–2012)과 뒤 절반(2013–2026)에서 이어지지 않았습니다(순위 상관 {all ? sg(all.rho) : "–"}, p {all ? all.p.toFixed(2) : "–"}). 예: 금이 ADX 과열 뒤 주가지수처럼 약해지는 성질은 뒤 절반에만 있었고, S&amp;P500·나스닥·다우는 ADX 효과의 방향이 두 절반에서 뒤집혔습니다. 돈육(HE)은 두 절반 모두 같았습니다.</li>
        <li>그래서 섹터 판정을 유지합니다. 같은 검사로 섹터 규칙도 처음 보는 시기에서 쟀더니 주가지수만 버텼고, 축산은 나아지지 않아 참고로 내렸습니다.</li>
      </ul>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr><th className="text-left p-2">범위</th><th className="p-2">종목·시기 수</th><th className="p-2">섹터 규칙이 그대로보다 나음</th><th className="p-2">섹터 규칙 − 그대로 (샤프)</th><th className="p-2">종목 규칙이 섹터 규칙보다 나음</th><th className="p-2">종목 − 섹터 (샤프)</th></tr>
          </thead>
          <tbody>
            {s.lopo.map((r) => {
              const ok = r.kind === "스윙" && r.secMinusBase > 0 && r.secBetter >= 0.5;
              return (
                <tr key={r.kind + r.group} className="border-t">
                  <td className="p-2 whitespace-nowrap">{r.kind} {r.group}{ok && <b className="ml-1 text-emerald-700">규칙</b>}</td>
                  <td className="p-2 text-center tabular-nums">{r.n}</td>
                  <td className="p-2 text-center tabular-nums">{pc(r.secBetter)}</td>
                  <td className={`p-2 text-center tabular-nums ${r.secMinusBase > 0 ? "text-emerald-700" : ""}`}>{sg(r.secMinusBase)}</td>
                  <td className="p-2 text-center tabular-nums">{pc(r.symBetter)}</td>
                  <td className="p-2 text-center tabular-nums">{sg(r.symMinusSec)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">시기 하나를 빼고 나머지 세 시기로 판정을 다시 내서(99% 구간 + 세 시기 모두 같은 방향) 기울이기 규칙을 만들고, 빼 둔 시기에서 샤프를 잽니다. 판정이 하나도 안 나오면 규칙은 &apos;그대로&apos;와 같습니다. 데이 국내는 종목 규칙이 덜 나빴을 뿐, 두 규칙 모두 그대로보다 나빴습니다.</p>
      {!!s.symbolPasses?.length && (
        <details className="text-xs">
          <summary className="cursor-pointer select-none text-primary">종목 하나로도 통과한 판정 {s.symbolPasses.length}개 보기</summary>
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 text-muted-foreground"><tr><th className="text-left p-2">범위</th><th className="text-left p-2">종목</th><th className="text-left p-2">지표 → 결과</th><th className="p-2">차이</th><th className="p-2">네 시기 같은 방향</th><th className="p-2">섹터도 통과</th></tr></thead>
              <tbody>
                {s.symbolPasses.map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-2 whitespace-nowrap">{r.kind} {r.group}</td><td className="p-2 whitespace-nowrap">{r.target}</td>
                    <td className="p-2 whitespace-nowrap">{IND_LABEL[r.ind]} → {OUT_LABEL[r.out]}</td>
                    <td className="p-2 text-center tabular-nums">{fmtDiff(r.out, r.diff)}</td><td className="p-2 text-center">{r.same}/4</td>
                    <td className="p-2 text-center">{r.sector_useful ? "○" : "×"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

// 6단계: 잔고를 늘려(줄여) 반영하기 좋은 때(계좌 단위).
function ScaleUp() {
  const s = (RESULTS as unknown as { stage6?: { verdicts?: { unit: string; state: string; out: string; diff: number; same: number; useful: boolean; low: number | null; mid: number | null; high: number | null }[];
    policy?: { account: string; pnl: string; mode: string; better: number; n: number; dcagr: number; dmdd: number }[]; null?: { actual: number; mean: number; p95: number; n: number; p: number } } }).stage6;
  if (!s?.verdicts?.length) return null;
  const SL: Record<string, string> = { ret20: "최근 20일 손익", ret60: "최근 60일 손익", dd: "고점 대비 위치(위 = 고점 근처)", ma_gap: "손익 곡선 − 100일 평균", m_vol: "시장 변동성 수준", m_adx: "시장 ADX", m_er: "시장 효율비" };
  const OL: Record<string, string> = { F20: "그 뒤 20일 손익", F60: "그 뒤 60일 손익", DD60: "그 뒤 60일 최대 낙폭" };
  const acc = s.verdicts.filter((v) => v.useful && v.unit.endsWith("계좌"));
  const f = (x: number | null) => (x === null ? "–" : `${x >= 0 ? "+" : ""}${x.toFixed(2)}`);
  const ML: Record<string, string> = { b: "늘 때 좋은 상태만", c: "줄 때 나쁜 상태만", d: "둘 다" };
  return (
    <section className="bg-background border rounded-xl p-4 space-y-2">
      <h2 className="text-lg font-semibold">잔고를 늘려(줄여) 반영하기 좋은 때</h2>
      <p className="text-xs text-muted-foreground">
        계좌(국내 선물·해외 선물·코인)마다 일봉으로 흉내 낸 매매(장중 돌파·5일 채널 돌파)의 손익 곡선을 만들고, 그날까지의 상태가 그 뒤 20·60일 손익과 낙폭을 가른 적이 있는지 봤습니다. 그 뒤가 좋았던 상태는 &apos;늘려 반영하기 좋고 줄이기는 서두르지 않을 때&apos;, 덜 좋았던 상태는 그 반대로 읽습니다. 계좌 손익 자료가 아니라 흉내 낸 손익이라 실제 시스템과 다를 수 있습니다.
      </p>
      <ul className="list-disc pl-5 text-xs space-y-1 leading-relaxed">
        <li><b>코인 계좌만 뚜렷했습니다.</b> 최근에 많이 벌었거나 손익 곡선이 고점 근처·100일 평균보다 많이 위일 때 그 뒤 손익이 낮았고, 많이 잃어 고점에서 멀어졌을 때 그 뒤 손익이 높았습니다(네 시기 모두 같은 방향). 그 뒤 손익은 모든 상태에서 플러스여서 &apos;덜 좋았다&apos;는 뜻입니다.</li>
        <li><b>국내 선물·해외 선물 계좌는 근거가 없습니다.</b> 계좌 단위로 처음 보는 시기까지 버틴 판정이 없었습니다.</li>
        {s.null && <li>우연 점검: 통과 {s.null.actual}개, 우연이면 평균 {s.null.mean.toFixed(1)}개({s.null.n}번 중 실제만큼 나온 비율 {Math.round(s.null.p * 100)}%).</li>}
      </ul>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/60 text-muted-foreground"><tr><th className="text-left p-2">계좌</th><th className="text-left p-2">상태</th><th className="text-left p-2">결과</th><th className="p-2">하위 1/3</th><th className="p-2">가운데</th><th className="p-2">상위 1/3</th><th className="p-2">네 시기</th></tr></thead>
          <tbody>
            {acc.map((v, i) => (
              <tr key={i} className="border-t">
                <td className="p-2 whitespace-nowrap">{v.unit}</td><td className="p-2 whitespace-nowrap">{SL[v.state] ?? v.state}</td><td className="p-2 whitespace-nowrap">{OL[v.out] ?? v.out}</td>
                <td className="p-2 text-center tabular-nums">{f(v.low)}</td><td className="p-2 text-center tabular-nums">{f(v.mid)}</td><td className="p-2 text-center tabular-nums">{f(v.high)}</td><td className="p-2 text-center">{v.same}/4</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">손익 단위: 종목 평균 ATR을 계좌 안 시스템마다 흔들림 1로 맞춰 더한 값.</p>
      {!!s.policy?.length && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/60 text-muted-foreground"><tr><th className="text-left p-2">계좌 (샤프 0.5로 맞춘 손익)</th>{["b", "c", "d"].map((m) => <th key={m} className="p-2">{ML[m]}</th>)}</tr></thead>
            <tbody>
              {["국내 계좌", "해외 계좌", "코인 계좌"].map((a) => (
                <tr key={a} className="border-t">
                  <td className="p-2 whitespace-nowrap">{a}</td>
                  {["b", "c", "d"].map((m) => {
                    const x = s.policy!.find((p) => p.account === a && p.mode === m && p.pnl === "샤프 0.5로 맞춤");
                    return <td key={m} className="p-2 text-center tabular-nums">{x ? `${x.better}/${x.n} · 연 ${(x.dcagr * 100).toFixed(1)}%p · 낙폭 ${(x.dmdd * 100).toFixed(1)}%p` : "–"}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-muted-foreground">처음 보는 시기(시기 하나를 빼고 고른 판정으로 그 시기를 잼)에서 매월 그대로 반영할 때보다 수익/낙폭 비율이 나았던 시기 수, 평균 연 수익률·최대 낙폭 차이. 판정이 하나도 남지 않은 시기는 매월 그대로와 같게 둡니다.</p>
        </div>
      )}
    </section>
  );
}

// 7단계: 종목별 잔고 반영 판단(규칙은 섹터 묶음에서 검증).
function ScaleUpSymbols() {
  const s = STAGE7;
  if (!s.verdicts?.length) return null;
  const SL: Record<string, string> = { ret20: "최근 20일 손익", ret60: "최근 60일 손익", dd: "고점 대비 위치", ma_gap: "손익 곡선 − 100일 평균", m_vol: "변동성 수준", m_adx: "ADX", m_er: "효율비" };
  const OL: Record<string, string> = { F20: "그 뒤 20일 손익", F60: "그 뒤 60일 손익", DD60: "그 뒤 60일 최대 낙폭" };
  const f = (x: number | null) => (x === null ? "–" : `${x >= 0 ? "+" : ""}${x.toFixed(2)}`);
  const usable = (g: string, d: string) => !!s.usable?.some((u) => u.group === g && u.dir === d);
  const keys = Array.from(new Set((s.policy ?? []).map((p) => `${p.kind}|${p.group}|${p.dir}`)));
  const vs = [...s.verdicts].sort((a, b) => Number(usable(b.group, b.dir)) - Number(usable(a.group, a.dir)) || a.group.localeCompare(b.group) || a.dir.localeCompare(b.dir));
  return (
    <section className="bg-background border rounded-xl p-4 space-y-2">
      <h2 className="text-lg font-semibold">종목별로 나눠 보면 (잔고 반영)</h2>
      <p className="text-xs text-muted-foreground">
        계좌로 묶으면 데이와 스윙, 여러 시장, 매수와 매도가 섞입니다. 그래서 종목마다 자기 손익 곡선(스윙은 매수·매도·양방향으로 나눔, 데이는 장중 돌파)으로 상태를 재고, 규칙은 같은 섹터 종목들을 모아 검증했습니다. 판단은 전체 현황에서 종목마다, 비중을 넣으면 계좌로도 볼 수 있습니다.
      </p>
      <ul className="list-disc pl-5 text-xs space-y-1 leading-relaxed">
        <li><b>처음 보는 시기까지 버틴 곳:</b> {(s.usable ?? []).map((u) => `${u.group}(${u.dir})`).join(", ")}. 효과는 작습니다(수익/낙폭 비율 차이 +0.001~+0.03).</li>
        <li><b>주가지수(양방향):</b> 최근에 많이 벌었거나 손익 곡선이 평균보다 많이 위, ADX·효율비가 높을 때 그 뒤 20일 손익이 낮았습니다 — 늘려 반영은 미루는 쪽.</li>
        <li><b>데이·코인:</b> 종목 하나씩으로는 처음 보는 시기에서 버틴 규칙이 없습니다. 위 &apos;코인 계좌&apos; 결과는 네 코인을 묶은 곡선에서만 나왔습니다.</li>
        {s.null && <li>우연 점검: 통과 {s.null.actual}개, 우연이면 평균 {s.null.mean.toFixed(1)}개(100번 중 95번은 {Math.round(s.null.p95)}개 이하). 우연보다 많지만, 통과한 것 가운데 상당수(약 40%)는 운일 수 있습니다.</li>}
      </ul>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/60 text-muted-foreground"><tr><th className="text-left p-2">묶음 · 방향</th><th className="text-left p-2">상태</th><th className="text-left p-2">결과</th><th className="p-2">하위 1/3</th><th className="p-2">가운데</th><th className="p-2">상위 1/3</th><th className="p-2">네 시기</th></tr></thead>
          <tbody>
            {vs.map((v, i) => (
              <tr key={i} className={`border-t ${usable(v.group, v.dir) ? "" : "text-muted-foreground"}`}>
                <td className="p-2 whitespace-nowrap">{v.kind} {v.group} · {v.dir}{usable(v.group, v.dir) ? "" : " (참고)"}</td><td className="p-2 whitespace-nowrap">{SL[v.state]}</td><td className="p-2 whitespace-nowrap">{OL[v.out]}</td>
                <td className="p-2 text-center tabular-nums">{f(v.low)}</td><td className="p-2 text-center tabular-nums">{f(v.mid)}</td><td className="p-2 text-center tabular-nums">{f(v.high)}</td><td className="p-2 text-center">{v.same}/4</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary className="cursor-pointer text-xs text-muted-foreground">처음 보는 시기 비교 표 보기</summary>
        <table className="mt-2 w-full text-xs">
          <thead className="bg-muted/60 text-muted-foreground"><tr><th className="text-left p-2">묶음 · 방향</th><th className="p-2">늘 때 좋은 상태만</th><th className="p-2">줄 때 나쁜 상태만</th><th className="p-2">둘 다</th><th className="p-2">판단</th></tr></thead>
          <tbody>
            {keys.map((k) => {
              const [kind, g, d] = k.split("|");
              return (
                <tr key={k} className="border-t">
                  <td className="p-2 whitespace-nowrap">{kind} {g} · {d}</td>
                  {["b", "c", "d"].map((m) => {
                    const x = s.policy!.find((p) => `${p.kind}|${p.group}|${p.dir}` === k && p.mode === m);
                    return <td key={m} className="p-2 text-center tabular-nums">{x ? `${Math.round(x.better * 100)}% · ${x.dmar >= 0 ? "+" : ""}${x.dmar.toFixed(3)}` : "–"}</td>;
                  })}
                  <td className="p-2 text-center">{usable(g, d) ? "쓸 만함" : "참고"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-1 text-[11px] text-muted-foreground">종목 × 빼 둔 시기 가운데 매월 그대로 반영할 때보다 수익/낙폭 비율이 높았던 비율 · 평균 차이(샤프 0.5로 맞춘 손익). &apos;쓸 만함&apos; = 셋 중 하나라도 50% 이상이고 평균이 플러스.</p>
      </details>
    </section>
  );
}

function Robustness() {
  const r = RESULTS.stage4?.robust;
  if (!r?.length) return null;
  const corr = (RESULTS.stage4?.corr ?? []).filter((c) => Math.abs(c.rho) >= 0.4);
  const pairs = Array.from(new Set(corr.map((c) => `${IND_LABEL[c.a]}–${IND_LABEL[c.b]}`)));
  return (
    <section className="bg-background border rounded-xl p-4 space-y-2">
      <h2 className="text-lg font-semibold">결론이 버티는지 (통과한 판정마다)</h2>
      <p className="text-xs text-muted-foreground">
        우연 점검, 변동성이 같은 날끼리만 비교해도 차이가 남는지, 5등분해도 위로 갈수록 꾸준히 움직이는지, 그 뒤 5·10·20·40일 어디서 보든 같은 방향인지, 스윙 손익을 매수·매도로 나눠도 같은지 봅니다. 숫자는 상위 1/3 − 하위 1/3 차이입니다.
      </p>
      <ChanceHist />
      <QuintileGrid />
      <details className="text-xs">
        <summary className="cursor-pointer select-none text-primary">숫자 표 보기 (변동성 통제·5등분·기간·매수/매도)</summary>
      <div className="overflow-x-auto mt-2">
        <table className="w-full text-xs">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="text-left p-2">범위</th><th className="text-left p-2">지표 → 결과</th><th className="p-2">차이</th><th className="p-2">변동성 같을 때</th>
              <th className="p-2">5등분 (낮음 → 높음)</th><th className="p-2">5일</th><th className="p-2">10일</th><th className="p-2">20일</th><th className="p-2">40일</th><th className="p-2">매수 쪽</th><th className="p-2">매도 쪽</th>
            </tr>
          </thead>
          <tbody>
            {r.map((x) => {
              const same = (d: number | null | undefined) => (d === null || d === undefined || !Number.isFinite(d) ? "text-muted-foreground" : Math.sign(d) === Math.sign(x.diff) ? "" : "text-rose-600 font-semibold");
              return (
                <tr key={x.kind + x.scope + x.ind + x.out} className="border-b">
                  <td className="p-2 whitespace-nowrap">{x.kind} · {x.scope}</td>
                  <td className="p-2 whitespace-nowrap">{IND_LABEL[x.ind]} → {OUT_LABEL[x.out]}</td>
                  <td className="p-1 text-center tabular-nums font-semibold">{fmtDiff(x.out, x.diff)}</td>
                  <td className={`p-1 text-center tabular-nums ${same(x.vol_ctrl)}`}>{x.vol_ctrl === null ? "(자신)" : fmtDiff(x.out, x.vol_ctrl)}</td>
                  <td className="p-1 text-center tabular-nums whitespace-nowrap" title={x.quint.map((q) => fmtLevel(x.out, q)).join(" → ")}>
                    {x.quint.map((q) => fmtLevel(x.out, q)).join(" · ")} <span className={x.quint_steps >= 3 ? "text-emerald-700" : "text-rose-600"}>({x.quint_steps}/4)</span>
                  </td>
                  {[x.h5, x.h10, x.h20, x.h40].map((d, i) => <td key={i} className={`p-1 text-center tabular-nums ${same(d)}`}>{fmtDiff(x.out, d)}</td>)}
                  <td className={`p-1 text-center tabular-nums ${same(x.long)}`}>{x.long === null ? "–" : fmtDiff("S1", x.long)}</td>
                  <td className={`p-1 text-center tabular-nums ${same(x.short)}`}>{x.short === null ? "–" : fmtDiff("S1", x.short)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </details>
      <p className="text-xs text-muted-foreground">
        변동성을 같게 맞춰도, 5·10·20·40일 어디서 봐도 방향이 모두 그대로였습니다. 코인 추세일 비율만 변동성을 맞추면 크기가 절반 아래로 줄었고, 축산 휩쏘 날 비율은 5등분에서 꾸준하지 않았습니다. 주가지수 ADX의 차이는 대부분 매도 쪽(강한 추세 뒤 매도로 뒤집는 신호)에서 나왔습니다. 빨강은 원래 차이와 방향이 반대인 칸입니다. 5등분의 (n/4)는 이웃한 칸 네 번 중 판정 방향으로 움직인 횟수입니다. 매수·매도 쪽은 5일 채널 돌파 손익을 전날 포지션 방향으로 나눈 값입니다.
        {pairs.length > 0 && <> 지표 겹침: 순위 상관이 0.4 넘는 짝은 {pairs.join(", ")}입니다. 특히 몸통 크기와 추세일 비율은 0.7 안팎으로 거의 같은 정보이고, 효율비와 ADX도 0.4~0.5로 꽤 겹칩니다.</>}
      </p>
    </section>
  );
}

// 인사이트 요약: 분석 전체에서 나온 결론을 쓰임새별로 묶습니다(숫자는 결과 파일에서 읽음).
function Insights() {
  const rob = (s: string, i: string, o: string) => RESULTS.stage4?.robust?.find((x) => x.scope === s && x.ind === i && x.out === o);
  const er = rob("국내", "er", "D3"), adx = rob("주가지수", "adx", "S1");
  const pers = (k: string, s: string, i: string) => RESULTS.persistence.find((x) => x.kind === k && x.scope === s && x.ind === i)?.persist20 ?? null;
  const base = RESULTS.baseline["스윙"] ?? {};
  const order = Object.entries(base).sort((a, b) => (b[1].S1 ?? 0) - (a[1].S1 ?? 0));
  const eq = ruleCheck("스윙", "주가지수"), lv = ruleCheck("스윙", "축산");
  const Group = ({ tone, title, items }: { tone: string; title: string; items: React.ReactNode[] }) => (
    <div className={`rounded-lg border border-l-4 ${tone} bg-background p-3`}>
      <div className="text-sm font-semibold mb-1">{title}</div>
      <ul className="list-disc pl-4 space-y-1 text-xs leading-relaxed">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">인사이트 요약</h2>
      <p className="text-xs text-muted-foreground">아래 표와 그림에서 나온 결론을 어디에 쓰는지로 묶었습니다. 일봉으로 흉내 낸 매매(장중 돌파, 5일 채널 돌파) 기준이며 매매 권유가 아닙니다.</p>
      <div className="grid md:grid-cols-2 gap-3">
        <Group tone="border-l-emerald-500" title="바로 운용에 쓸 것" items={[
          <>스윙 <b>주가지수</b>는 ADX가 상위 1/3(추세 과열)이면 비중을 줄입니다. 규칙으로 바꾸면 샤프가 {eq?.base.toFixed(2)} → {eq?.tilt.toFixed(2)}로 네 시기 모두 좋아졌고, 시기 하나를 빼고 고른 규칙도 빼 둔 시기에서 {eq?.oos ? `${Math.round(eq.oos.secBetter * 100)}%(평균 +${eq.oos.secMinusBase.toFixed(2)})` : "–"} 나았습니다. 처음 보는 시기까지 버틴 유일한 규칙입니다.</>,
          <>과열의 손해는 대부분 <b>매도로 뒤집는 진입</b>에서 났습니다(주가지수 매도 {adx?.short?.toFixed(2)}, 매수 {adx?.long?.toFixed(2)} ATR). 강한 추세 끝에서 반대로 타는 신호를 특히 조심합니다.</>,
          <>스윙 판단은 효과가 오래 갑니다(ADX 과열의 영향 5일 {adx?.h5.toFixed(2)} → 20일 {adx?.h20.toFixed(2)} → 40일 {adx?.h40.toFixed(2)} ATR). 매일보다 주 단위로 확인하면 됩니다.</>,
        ]} />
        <Group tone="border-l-sky-500" title="위험 관리에 쓸 것" items={[
          <><b>변동성 수준</b>은 20일 뒤에도 같은 국면일 확률이 {pct(pers("스윙", "주가지수", "vol_ratio"))}로 가장 오래 갑니다(추세 지표는 33% 안팎). 계약 수와 손절 폭을 변동성에 맞추는 근거가 됩니다.</>,
          <>데이: 효율비가 높으면 다음 1주일에 추세일이 많아집니다(5일 {er ? `+${(er.h5 * 100).toFixed(1)}%p` : "–"}, 20일 {er ? `+${(er.h20 * 100).toFixed(1)}%p` : "–"}). 휩쏘 날도 함께 늘어나 &apos;판을 키울 때&apos;가 아니라 &apos;움직임이 커질 것을 대비할 때&apos;입니다(비중 규칙은 샤프를 낮춤).</>,
          <>금속은 변동성 수준이 높아지면 그 뒤 추세 지속도가 낮았습니다.</>,
        ]} />
        <Group tone="border-l-amber-400" title="시스템 배분에 참고할 것" items={[
          <>5일 채널 돌파의 섹터별 20일 평균 손익(ATR): {order.map(([s, v]) => `${s} ${fmtLevel("S1", v.S1)}`).join(" · ")}. 코인이 가장 좋고, 에너지만 손실입니다.</>,
          <>에너지·농산·통화·금리는 국면 지표가 걸러 주지 못했습니다. 이 섹터의 추세 시스템은 국면 판단 없이 그대로 운용합니다.</>,
          <>코인은 큰 몸통이 이어진 뒤 추세 추종이 약했지만(−1.18 ATR) 2020년 뒤에는 규칙으로 도움이 안 됐습니다. 효과가 약해지는 중일 수 있습니다(추정).</>,
          <>축산은 ADX 과열 뒤 추세 지속도가 낮았고 4단계 규칙도 좋아 보였지만, 처음 보는 시기에서는 나아지지 않았습니다({lv?.oos ? `${Math.round(lv.oos.secBetter * 100)}%, 평균 ${lv.oos.secMinusBase.toFixed(2)}` : "–"}). 휩쏘가 많았던 뒤 추세 추종이 나았던 결과도 5등분에서 꾸준하지 않았습니다. 참고로만 봅니다.</>,
        ]} />
        <Group tone="border-l-rose-400" title="하지 말 것" items={[
          <>다음 날 방향 예측: 어떤 계산으로도 48~50%였습니다.</>,
          <>최근 몇 년만 보고 고른 규칙: 예전 결론(추세 시기 + 효율비 → 20일 모멘텀)은 2020년 뒤에만 맞았고 2001~2019년에는 통하지 않았습니다.</>,
          <>같은 정보를 겹쳐 확신하기: 몸통 크기와 추세일 비율은 상관 0.7 이상, 효율비와 ADX는 0.4~0.5입니다. 대표 지표 하나만 봅니다.</>,
          <>미국 데이를 24시간 선물 일봉으로 판단하기: 정규장 지수와 판정이 50~60%만 일치합니다. 나스닥100 지수로 봅니다.</>,
          <>설정 다듬기: 해마다 다시 골라도 16개 중 2개만 나아졌습니다. 20일·250일 고정으로 충분합니다.</>,
          <>종목마다 성격을 골라 쓰기: 금이 최근 주가지수와 비슷한 것처럼 종목 단위 차이는 있지만, 종목만의 성격은 앞 절반과 뒤 절반에서 이어지지 않았고(상관 {RESULTS.stage5?.persist?.["전체"] ? RESULTS.stage5.persist["전체"].rho.toFixed(2) : "–"}) 종목 규칙은 처음 보는 시기에서 섹터 규칙보다 낫지 않았습니다.</>,
        ]} />
      </div>
    </section>
  );
}

export default function RegimeResults() {
  const v = (k: string, s: string, i: string, o: string) => find(k, s, i, o)!;
  const pers = (k: string, s: string, i: string) => RESULTS.persistence.find((x) => x.kind === k && x.scope === s && x.ind === i)?.persist20 ?? null;
  const dayBase = RESULTS.baseline["데이"]?.["국내"];
  const better = RESULTS.walkForward.filter((w) => w.better).length;
  return (
    <div className="space-y-6">
      <Insights />
      <section>
        <h2 className="text-sm font-semibold text-muted-foreground mb-1">
          핵심 결론 · 시장 국면 분석 {RESULTS.generated} · 2001년부터(코인 2014년부터) · 네 시기 중 세 시기 이상 같은 방향 + 99% 구간이 0을 넘을 때만 &apos;쓸모 있음&apos;
        </h2>
        <p className="text-xs text-muted-foreground mb-2 flex flex-wrap gap-x-4">
          <span>카드 색:</span>
          <span><span className="inline-block w-2 h-3 align-middle bg-emerald-500 mr-1" />비중 조절 규칙으로 바꿔도 성과가 좋아짐(써도 됨)</span>
          <span><span className="inline-block w-2 h-3 align-middle bg-amber-400 mr-1" />차이는 있었지만 규칙으로 바꾸면 나아지지 않음(참고만)</span>
          <span><span className="inline-block w-2 h-3 align-middle bg-slate-400 mr-1" />주의점</span>
        </p>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {(() => {
            const rc = ruleCheck("스윙", "주가지수");
            const vv = v("스윙", "주가지수", "adx", "S1");
            return (
              <Card tone={rc?.helps ? "good" : "warn"} title="스윙(주가지수) · ADX 상위 1/3이면 비중 줄이기" value={rc ? `샤프 ${rc.base.toFixed(2)} → ${rc.tilt.toFixed(2)}` : fmtDiff("S1", vv.diff)} sub={rc ? `기울이기 규칙 · 네 시기 중 ${rc.periodsBetter}번 좋아짐${rc.oos ? ` · 처음 보는 시기 ${Math.round(rc.oos.secBetter * 100)}% 나음` : ""} · 그 뒤 20일 채널 돌파 차이 ${fmtDiff("S1", vv.diff)}` : ""}>
                이미 추세가 강할 때(ADX 상위) 그 뒤 5일 채널 돌파 손익이 낮았고, 이 차이로 비중을 조절하면(상위 0.5 · 하위 1.5) 수익 대비 변동이 네 시기 모두 나아졌습니다. 가장 쓸 만한 결과입니다.
              </Card>
            );
          })()}
          {(() => {
            const a = ruleCheck("스윙", "축산"), m = ruleCheck("스윙", "금속");
            return (
              <Card tone={a?.helps ? "good" : "warn"} title="스윙(축산·금속) · ADX 상위면 추세 지속도 낮음" value={a ? `축산 샤프 ${a.base.toFixed(2)} → ${Math.max(a.tilt, a.reduce).toFixed(2)}` : "–"} sub={a?.oos ? `처음 보는 시기: 규칙이 나은 비율 ${Math.round(a.oos.secBetter * 100)}% · 평균 ${a.oos.secMinusBase >= 0 ? "+" : ""}${a.oos.secMinusBase.toFixed(2)}` : ""}>
                두 섹터 모두 ADX가 높으면 그 뒤 추세 지속도가 낮았습니다(주가지수와 같은 방향, &apos;널리&apos;). 같은 자료로 고르고 잰 4단계에서는 축산 규칙이 네 시기 중 {a?.periodsBetter}번 좋아졌지만, 시기 하나를 빼고 고른 규칙은 빼 둔 시기에서 나아지지 않아 참고로 내렸습니다. 금속은 두 검사 모두 차이가 거의 없었습니다.
              </Card>
            );
          })()}
          {(() => {
            const rc = ruleCheck("데이", "국내");
            return (
              <Card tone={rc?.helps ? "good" : "warn"} title="데이(국내 선물) · 효율비 상위 1/3 → 그 뒤 20일 추세일" value={fmtDiff("D3", v("데이", "국내", "er", "D3").diff)} sub={`평균 ${fmtLevel("D3", dayBase?.D3)} · 비중 규칙 샤프 ${rc ? `${rc.base.toFixed(2)} → ${Math.max(rc.tilt, rc.reduce).toFixed(2)}` : "–"}`}>
                효율비·몸통 크기가 높은 시기에는 추세일과 장중 돌파 손익이 조금 늘었지만, 손익의 흔들림도 함께 커져서 비중을 늘리고 줄이는 규칙으로 바꾸면 샤프가 오히려 낮아졌습니다. 시장 성격을 아는 참고로만 쓰세요.
              </Card>
            );
          })()}
          {(() => {
            const rc = ruleCheck("스윙", "코인");
            return (
              <Card tone={rc?.helps ? "good" : "warn"} title="스윙(코인) · 몸통 크기 상위 1/3 → 그 뒤 20일 채널 돌파" value={fmtDiff("S1", v("스윙", "코인", "niti_ma", "S1").diff)} sub={`비중 규칙 샤프 ${rc ? `${rc.base.toFixed(2)} → ${Math.max(rc.tilt, rc.reduce).toFixed(2)}, 네 시기 중 ${rc.periodsBetter}번` : "–"} · 기간 짧음`}>
                차이는 컸지만(Binance 자료로도 같은 방향), 규칙으로 바꾸면 앞 두 시기만 조금 나아지고 2020년 뒤 두 시기는 오히려 나빠졌습니다. 낙폭 대비 수익도 낮아졌습니다. 참고로만 쓰세요.
              </Card>
            );
          })()}
        </div>
        <div className="mt-3 rounded-lg border border-l-4 border-l-slate-400 bg-background p-3 text-xs leading-relaxed">
          <b>주의점</b>: 효율비·몸통 크기·추세일 비율로 본 국면이 20일 뒤에도 같은 3분위일 확률은 {pct(pers("스윙", "주가지수", "er"))}(효율비, 주가지수)로 우연(33%)과 비슷합니다. 국면 판단은 며칠마다 다시 확인해야 합니다(변동성 수준은 {pct(pers("스윙", "주가지수", "vol_ratio"))}로 오래 갑니다).
          {RESULTS.stage4?.null && (
            <>
              {" "}우연 점검: 지표와 날짜의 짝을 무작위로 끊고 같은 판정을 {RESULTS.stage4.null["스윙"].n}번 다시 내 보니, 통과하는 판정이 데이 평균 {RESULTS.stage4.null["데이"].mean.toFixed(1)}개(실제 {RESULTS.stage4.null["데이"].actual}개),
              스윙 평균 {RESULTS.stage4.null["스윙"].mean.toFixed(1)}개(실제 {RESULTS.stage4.null["스윙"].actual}개)였습니다. 실제 통과 수만큼 나온 적은 데이 {pct(RESULTS.stage4.null["데이"].p)}, 스윙 {pct(RESULTS.stage4.null["스윙"].p)}로, 통과한 결과는 대체로 우연이 아닙니다. 다만 우연으로도 1~2개는 통과하므로 그중 한두 개는 운일 수 있습니다.
            </>
          )}
        </div>
      </section>

      <RuleBacktest />
      <Robustness />
      <PerSymbol />
      <ScaleUp />
      <ScaleUpSymbols />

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
          <PersistBars />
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
          <p className="text-xs text-muted-foreground">같은 날 같은 지표의 3분위가 선물과 지수에서 같았던 비율(2001년부터). 미국은 24시간 선물과 정규장 지수의 추세일·휩쏘 날 판정이 50~60%만 일치해, 미국 데이 판단은 나스닥100 지수로 합니다.</p>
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
          <li><b>지표 이름</b>: 몸통 크기(예전 이름 NITI, 20일 평균 |종가−시가|÷ATR), 효율비(20일), 변동성 수준(ATR 20일÷250일), ADX(14일), 수익률 자기상관(60일), 추세일 비율·휩쏘 날 비율(최근 20일). 결과는 장중 돌파 손익, 휩쏘 날 비율, 추세일 비율, 5일 채널 돌파 손익, 추세 지속도(그 뒤 20일 효율비)입니다.</li>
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
