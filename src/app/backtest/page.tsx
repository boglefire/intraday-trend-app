"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { NitiBasis } from "@/lib/niti";
import type { Analysis } from "@/lib/analysis";
import AnalysisSection from "./Analysis";
import RegimeResults from "./RegimeResults";
import { SYMBOLS, type Group } from "@/lib/symbols";

type Stats = { n: number; nextNiti: number; follow: number; followT: number; followHit: number; move5: number };
type Result = {
  from: string | null;
  to: string | null;
  n: number;
  all: Stats;
  high: Stats;
  low: Stats;
  nextNitiDiffT: number;
  followDiffT: number;
  move5DiffT: number;
  persistence: number;
};
// 기본 응답에는 NITI·추세일 NITI·갭 포함 NITI만 있고, extra=1로 받으면 나머지 4가지도 들어 있습니다.
type Both = Partial<Record<NitiBasis, Result>> & { analysis: Analysis; bases?: NitiBasis[]; source: string; failedYears: number[] };
type Cell = { status: "wait" | "ok" | "err"; r?: Both; err?: string };

const GROUPS: Group[] = ["국내 선물", "해외 선물", "지수", "코인"];
// 기본은 NITI만 보여 줍니다. 장중 NITI·갭 포함 NITI는 추가 옵션(같은 요청에서 함께 계산되므로 켜도 다시 받지 않음).
// 2020-01~2026-12 36종목 결과: 장중 NITI는 NITI와 거의 같고, 갭 포함 NITI는 추세 지속 신호가 더 약했습니다.
const ALL_VARIANTS = [
  { key: "original", label: "NITI" },
  { key: "trendday", label: "추세일 NITI" },
  { key: "gap", label: "갭 포함 NITI" },
  { key: "intraday", label: "장중 NITI" },
  { key: "clean", label: "깔끔 NITI" },
  { key: "body", label: "몸통비 NITI" },
  { key: "wick", label: "꼬리 차감 NITI" },
] as const;

const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : "-");
const pct = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(0)}%` : "-");
// |t| ≥ 2: 우연으로 보기 어려운 차이(대략 95% 수준)
function T({ t }: { t: number }) {
  if (!Number.isFinite(t)) return <span className="text-muted-foreground">-</span>;
  const cls = t >= 2 ? "text-green-700 font-semibold" : t <= -2 ? "text-red-600 font-semibold" : "text-muted-foreground";
  return <span className={cls}>{t.toFixed(1)}</span>;
}

async function pool<T>(items: T[], size: number, fn: (x: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) await fn(queue.shift()!);
  }));
}

function Finding({ tone, title, value, sub, children }: { tone: "good" | "bad" | "warn"; title: string; value: string; sub: string; children: React.ReactNode }) {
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

// 이전 분석: 종목마다 /api/backtest로 실시간 계산합니다. 무거워서 접어 두고, 열 때만 계산합니다.
function OldAnalysis() {
  const [maPeriod, setMaPeriod] = useState(20);
  const [run, setRun] = useState(0);
  const [cells, setCells] = useState<Record<string, Cell>>({});
  const [showAll, setShowAll] = useState(false);
  // '더 보기'를 열거나 다른 계산 방식을 볼 때만 나머지 4가지를 계산해 받아 옵니다.
  const [extra, setExtra] = useState(false);
  const lastRun = useRef(-1);
  const VARIANTS = showAll ? ALL_VARIANTS : ALL_VARIANTS.slice(0, 1);

  useEffect(() => {
    const jobs = SYMBOLS.map((s) => s.id);
    // 다시 계산할 때만 표를 비웁니다. extra를 켤 때는 있던 결과를 두고 받는 대로 바꿉니다.
    if (lastRun.current !== run) setCells(Object.fromEntries(jobs.map((id) => [id, { status: "wait" as const }])));
    lastRun.current = run;
    let alive = true;
    // 처음(저장 전)에는 한 종목이 수십~수백 번 시세를 부르므로 4종목씩만 동시에 계산합니다.
    pool(jobs, 4, async (id) => {
      const key = id;
      try {
        const q = new URLSearchParams({ asset: id, maPeriod: String(maPeriod), ...(extra ? { extra: "1" } : {}) });
        const res = await fetch(`/api/backtest?${q}`);
        const body = await res.json();
        if (!res.ok) throw new Error(body.details || body.error || `HTTP ${res.status}`);
        if (alive) setCells((c) => ({ ...c, [key]: { status: "ok", r: body } }));
      } catch (e) {
        if (alive) setCells((c) => ({ ...c, [key]: { status: "err", err: e instanceof Error ? e.message : String(e) } }));
      }
    });
    return () => {
      alive = false;
    };
  }, [run, extra]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = Object.values(cells).filter((c) => c.status !== "wait").length;
  const total = Object.keys(cells).length;

  const summary = useMemo(
    () =>
      VARIANTS.map((v) => {
        const both = SYMBOLS.map((s) => cells[s.id]?.r).filter((r): r is Both => !!r);
        // 빠진 해가 있는 종목은 요약에서 뺍니다(표에는 표시).
        const rs = both.filter((b) => b.failedYears.length === 0).map((b) => b[v.key]).filter((r): r is Result => !!r && r.n > 0);
        const count = (f: (r: Result) => boolean) => rs.filter(f).length;
        return {
          ...v,
          n: rs.length,
          partial: both.filter((b) => b.failedYears.length > 0).length,
          persistence: rs.length ? rs.reduce((s, r) => s + r.persistence, 0) / rs.length : NaN,
          nextNiti: count((r) => r.nextNitiDiffT >= 2),
          move5: count((r) => r.move5DiffT >= 2),
          followHigh: count((r) => r.high.followT >= 2),
          revertLow: count((r) => r.low.followT <= -2),
          followAll: count((r) => r.all.followT >= 2),
          revertAll: count((r) => r.all.followT <= -2),
        };
      }),
    [cells, showAll] // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
      <div className="space-y-6">
        <header className="bg-secondary/40 border rounded-xl p-4 md:p-5 space-y-3">
          <div>
            <p className="text-sm text-muted-foreground">NITI 추세 시기·효율비·20일 모멘텀 규칙을 앱 종목으로 실시간 계산합니다. 새 분석 전의 규칙이라 위 결과와 다를 수 있습니다(특히 20일 모멘텀은 2020년 뒤에만 강했습니다).</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="inline-flex items-center gap-2">
              <span className="text-muted-foreground">MA 주기</span>
              <input type="number" min={1} max={250} value={maPeriod} onChange={(e) => setMaPeriod(Math.min(250, Math.max(1, parseInt(e.target.value, 10) || 1)))} className="h-8 w-20 text-center" />
            </label>
            <button onClick={() => setRun((r) => r + 1)} className="bg-primary text-primary-foreground px-3 h-8 rounded-md">다시 계산</button>
            <div className="flex items-center gap-2 min-w-[180px]">
              <div className="h-1.5 w-28 rounded bg-muted overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${total ? (100 * done) / total : 0}%` }} /></div>
              <span className="text-xs text-muted-foreground tabular-nums">{done}/{total} 종목</span>
            </div>
            <label className="text-xs flex items-center gap-1.5 cursor-pointer select-none ml-auto">
              <input type="checkbox" checked={showAll} onChange={(e) => { setShowAll(e.target.checked); if (e.target.checked) setExtra(true); }} />
              다른 계산 방식도 보기
            </label>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer select-none text-primary">검증 방법과 읽는 법</summary>
            <div className="mt-2 space-y-2">
          <p>
                2001년(자료가 늦게 시작하는 종목은 그 해)부터 오늘까지, 종목마다 날짜별로 <b>추세 시기</b>와 <b>횡보 시기</b>를 나누고
                그 뒤에 무슨 일이 있었는지 비교합니다. 추세 시기는 그날 NITI MA가 <b>그 전 250거래일</b> NITI MA의 중앙값 이상인
                날입니다. 그날까지의 자료만 쓰므로 미래를 미리 보지 않습니다.
              </p>
              <ul className="list-disc pl-5 text-muted-foreground space-y-1">
                <li><b>지속성</b>: 오늘 NITI와 내일 NITI의 상관. 클수록 강한 날 다음에 강한 날이 옵니다.</li>
                <li><b>다음 날 NITI</b>: 추세 시기와 횡보 시기 각각의 다음 날 평균 NITI, 차이의 t값.</li>
                <li><b>따라감</b>: 오늘 방향대로 다음 날도 움직인 크기(ATR 단위, +면 이어짐 · -면 되돌림)와 이어진 날의 비율.</li>
                <li><b>5일 이동</b>: 5거래일 뒤까지 종가가 움직인 거리(ATR 단위).</li>
                <li>t값이 <span className="text-green-700 font-semibold">2 이상</span>이거나 <span className="text-red-600 font-semibold">-2 이하</span>면 우연으로 보기 어려운 차이입니다. 수수료·슬리피지는 넣지 않았고, 매매 권유가 아닙니다.</li>
                <li>계산 방식: 기본은 <b>NITI</b> (종가−시가)÷ATR입니다. 추가 옵션: <b>장중 NITI</b> (종가−시가)÷평균(고가−저가), 갭을 분자·분모 모두에서 뺌 · <b>갭 포함 NITI</b> (종가−전날 종가)÷ATR · 꼬리(휩쏘)를 반영하는 대안 <b>몸통 비율</b> (종가−시가)÷(고가−저가) · <b>깔끔 NITI</b> NITI × 몸통 비율 · <b>꼬리 차감 NITI</b> (몸통−윗꼬리−아랫꼬리)÷ATR, 0 아래는 0 · <b>추세일 NITI</b> 시가가 범위 하위 20%·종가가 상위 20%(하락은 반대)인 날만 NITI 값, 나머지 0. 다음 날 움직임은 갭 포함 NITI만 종가→종가, 나머지는 시가→종가로 잽니다. 단위(ATR)는 몸통비 NITI·꼬리 반영 대안 모두 NITI의 ATR입니다.</li>
              </ul>
            </div>
          </details>
        </header>

        <section>
          <h2 className="text-sm font-semibold text-muted-foreground mb-2">이전 결론 · 2001-03~2026-12, 36종목, MA 20, 기간별 기울기를 뺀 초과 이동(ATR 단위)</h2>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <Finding tone="warn" title="추세 시기 + 효율비 상위 (20일)" value="+0.18 ATR" sub="2020~ +0.49 (t 4.5) · 2001~2019 −0.12 (t −1.3)">
              20일 모멘텀이 가장 잘 맞던 조합이지만 2020년 뒤에만 강했고, 그 전 19년에는 통하지 않았습니다. 이 규칙은 2020년 뒤 자료를 보며 골랐습니다.
            </Finding>
            <Finding tone="good" title="추세 시기 뒤 5일" value="+0.07 ATR" sub="두 기간 모두 플러스 · +0.05 (t 2.8) / +0.09 (t 4.0)">
              NITI MA가 높은 '추세 시기'에 5일 모멘텀이 맞는 경향만 두 기간 모두 남았습니다. 크기는 ATR의 5~9%로 작습니다.
            </Finding>
            <Finding tone="bad" title="다음 날 방향" value="48~50%" sub="어떤 계산 방식이든 동전 던지기 수준">
              그래서 다음 날 지표는 맨 아래에 접어 두었습니다.
            </Finding>
            <Finding tone="warn" title="기간 전체의 상승 기울기" value="+0.41 ATR" sub="아무 날이나 20일 · 2001~2019 +0.33 / 2020~ +0.50">
              대부분 올라 '오른다' 쪽 신호가 좋아 보이므로, 위아래 값은 기간마다 이 기울기를 뺐습니다.
            </Finding>
          </div>
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
            <b className="text-foreground">장기 검증(2026-12-21)</b>: 2001~2019년은 규칙을 고를 때 보지 않은 기간입니다. 이 기간에는 효율비 상위·추세일·두 조건의 조합 모두 20일 초과 이동이 0 근처이거나 음수였고(조합 −0.12, 추세일 −0.03), 2010~2019만 보면 20일 모멘텀 자체가 −0.15(t −2.2)로 되돌림 쪽이었습니다.
            그래서 20일 신호는 '2020년 뒤 시장에서 강했던 현상'으로 보고, 다른 시기에도 맞는다고 기대하지 않는 것이 맞습니다. 백테스트는 2001년부터의 자료만 씁니다(그 전 국내 시장은 거래 구조가 많이 달라서).
            <br />
            <b className="text-foreground">미래 자료 점검</b>: 추세 시기·효율비 높음·몸통 비율 단계의 기준값은 모두 그날까지의 250거래일로만 정합니다. 신호 다음 날 종가에 들어가도 결과가 비슷했습니다(조합 +0.20, 추세 시기 5일 +0.05). 빼는 '기울기'는 평가 기준이라 기간별 평균을 씁니다(빼지 않으면 조합 +0.25).
            남은 한계: 종목 목록을 지금 정했고(살아남은 종목 위주), 해외 선물은 Yahoo 연속물(비공식)이라 2014년 전 일부 날의 고가·저가가 시가·종가와 맞지 않습니다(48일).
          </p>
        </section>

        <AnalysisSection
          items={SYMBOLS.map((s) => cells[s.id]?.r).filter((r): r is Both => !!r && r.failedYears.length === 0 && !!r.analysis)}
          maPeriod={maPeriod}
          extraLoaded={SYMBOLS.every((s) => { const c = cells[s.id]; return c?.status !== "ok" || (c.r?.bases ?? []).includes("body"); })}
          onNeedExtra={() => setExtra(true)}
        />

        <details className="bg-background border rounded-xl">
          <summary className="cursor-pointer p-4 text-sm font-semibold">다음 날 지표 (종목별 표·요약) — 방향 예측력이 없어 접어 둠</summary>
          <div className="p-4 pt-0 space-y-4">
        <section className={`grid gap-4 ${showAll ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-1 max-w-xl"}`}>
          {summary.map((s) => (
            <div key={s.label} className="bg-background border rounded-lg p-4 text-sm">
              <h2 className="font-semibold mb-2">
                {s.label} · 종목 {s.n}개 요약
                {s.partial > 0 && <span className="ml-2 text-xs font-normal text-red-600">(일부 기간이 빠진 {s.partial}개 제외)</span>}
              </h2>
              <ul className="space-y-1">
                <li>평균 지속성(오늘·내일 NITI 상관): <b>{f2(s.persistence)}</b></li>
                <li>추세 시기 다음 날 NITI가 더 큼(t≥2): <b>{s.nextNiti}</b>개</li>
                <li>추세 시기 5일 이동이 더 큼(t≥2): <b>{s.move5}</b>개</li>
                <li>추세 시기에 다음 날도 같은 방향(t≥2): <b>{s.followHigh}</b>개</li>
                <li>횡보 시기에 다음 날 되돌림(t≤-2): <b>{s.revertLow}</b>개</li>
                <li>전체 기간 다음 날 이어짐 / 되돌림(|t|≥2): <b>{s.followAll}</b> / <b>{s.revertAll}</b>개</li>
              </ul>
            </div>
          ))}
        </section>

        <section className="bg-background border rounded-lg overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="text-left p-2" rowSpan={2}>종목</th>
                <th className="text-left p-2" rowSpan={2}>보기</th>
                <th className="p-2" rowSpan={2}>기간 / 일수</th>
                <th className="p-2" rowSpan={2}>지속성</th>
                <th className="p-2 border-l" colSpan={3}>다음 날 NITI</th>
                <th className="p-2 border-l" colSpan={3}>따라감 (ATR, 이어진 비율, t)</th>
                <th className="p-2 border-l" colSpan={3}>5일 이동 (ATR)</th>
              </tr>
              <tr>
                <th className="p-1 border-l">추세</th><th className="p-1">횡보</th><th className="p-1">t</th>
                <th className="p-1 border-l">추세</th><th className="p-1">횡보</th><th className="p-1">t</th>
                <th className="p-1 border-l">추세</th><th className="p-1">횡보</th><th className="p-1">t</th>
              </tr>
            </thead>
            {GROUPS.map((g) => (
              <tbody key={g}>
                <tr><td colSpan={13} className="bg-muted/30 p-2 font-semibold">{g}</td></tr>
                {SYMBOLS.filter((s) => s.group === g).flatMap((s) =>
                  VARIANTS.map((v, k) => {
                    const c = cells[s.id];
                    const r = c?.r?.[v.key];
                    const missing = c?.r?.failedYears ?? [];
                    return (
                      <tr key={`${s.id}${v.key}`} className={k === VARIANTS.length - 1 ? "border-b" : ""}>
                        {k === 0 && (
                          <td className="p-2 align-top" rowSpan={VARIANTS.length}>
                            {s.label}
                            {missing.length > 0 && <div className="text-red-600">일부 기간 빠짐: {missing.join(", ")}년</div>}
                          </td>
                        )}
                        <td className="p-1 text-muted-foreground">{v.label}</td>
                        {!c || c.status === "wait" ? (
                          <td colSpan={11} className="p-1 text-muted-foreground">계산 중…</td>
                        ) : c.status === "err" ? (
                          <td colSpan={11} className="p-1 text-red-600">{c.err}</td>
                        ) : !r ? (
                          <td colSpan={11} className="p-1 text-muted-foreground">계산 중… (다른 계산 방식은 켤 때 계산합니다)</td>
                        ) : r.n > 0 ? (
                          <>
                            <td className="p-1 text-center whitespace-nowrap">{r.from?.slice(0, 7)}~ / {r.n}</td>
                            <td className="p-1 text-center">{f2(r.persistence)}</td>
                            <td className="p-1 text-center border-l">{f2(r.high.nextNiti)}</td>
                            <td className="p-1 text-center">{f2(r.low.nextNiti)}</td>
                            <td className="p-1 text-center"><T t={r.nextNitiDiffT} /></td>
                            <td className="p-1 text-center border-l whitespace-nowrap">{f2(r.high.follow)} · {pct(r.high.followHit)} · <T t={r.high.followT} /></td>
                            <td className="p-1 text-center whitespace-nowrap">{f2(r.low.follow)} · {pct(r.low.followHit)} · <T t={r.low.followT} /></td>
                            <td className="p-1 text-center"><T t={r.followDiffT} /></td>
                            <td className="p-1 text-center border-l">{f2(r.high.move5)}</td>
                            <td className="p-1 text-center">{f2(r.low.move5)}</td>
                            <td className="p-1 text-center"><T t={r.move5DiffT} /></td>
                          </>
                        ) : (
                          <td colSpan={11} className="p-1 text-muted-foreground">자료가 짧아 계산할 날이 없습니다.</td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            ))}
          </table>
        </section>
          </div>
        </details>

      </div>
  );
}

export default function BacktestPage() {
  const [old, setOld] = useState(false);
  return (
    <div className="min-h-screen bg-secondary p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="bg-background border rounded-xl p-4 md:p-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">지표 검증</h1>
              <p className="text-sm text-muted-foreground">
                시장 국면 지표가 그 뒤 20일의 데이 트레이딩(장중 돌파·추세일·흔드는 날)과 스윙 트레이딩(5일 채널 돌파·추세 지속)을 가른 적이 있는지, 2001년부터 섹터별로 확인한 결과입니다.
              </p>
            </div>
            <a href="/" className="text-sm text-primary hover:underline underline-offset-2">← 차트로</a>
          </div>
        </header>
        <RegimeResults />
        <details className="bg-background border rounded-xl" onToggle={(e) => setOld((e.target as HTMLDetailsElement).open)}>
          <summary className="cursor-pointer p-4 text-sm font-semibold">이전 분석 (새 분석 전 규칙: NITI 추세 시기·효율비·20일 모멘텀, 37종목 실시간 계산) — 열면 계산을 시작합니다</summary>
          <div className="p-4 pt-0">{old && <OldAnalysis />}</div>
        </details>
      </div>
    </div>
  );
}
