"use client";

import { cellT, combine, type Analysis, type Cell } from "@/lib/analysis";

// 백테스트 페이지의 '추가 분석' 칸. 종목마다 받은 칸(cell)을 합쳐 평균·t값과, 종목별로 뚜렷한(|t|≥2) 개수를 보여 줍니다.
type Item = { analysis: Analysis };

function pooled(items: Item[], key: string) {
  const cells = items.map((x) => x.analysis.cells[key]).filter((c): c is Cell => !!c && c.n > 0);
  const all = combine(cells);
  const ts = cells.map(cellT);
  return {
    n: all.n,
    mean: all.n ? all.s / all.n : NaN,
    t: cellT(all),
    pos: ts.filter((t) => t >= 2).length,
    neg: ts.filter((t) => t <= -2).length,
  };
}

const COLS5 = ["높은 시기 5일", "낮은 시기 5일", "높은 시기 20일", "낮은 시기 20일", "높은 20일 · 2020 전(표본 밖)", "높은 20일 · 2020~", "높은 + 효율비 상위 20일"];
const basisRows = (list: [string, string][]): [string, string[]][] =>
  list.map(([label, b]) => [label, [`mom_${b}_hi_h5`, `mom_${b}_lo_h5`, `mom_${b}_hi_h20`, `mom_${b}_lo_h20`, `mom_${b}_hi_h20_a`, `mom_${b}_hi_h20_b`, `mom_${b}_hi_erhi_h20`]]);

const f3 = (v: number) => (Number.isFinite(v) ? (v >= 0 ? "+" : "") + v.toFixed(3) : "-");
function Tv({ t }: { t: number }) {
  if (!Number.isFinite(t)) return <span>-</span>;
  const cls = t >= 2 ? "bg-emerald-50 text-emerald-700" : t <= -2 ? "bg-rose-50 text-rose-700" : "bg-muted text-muted-foreground";
  return <span className={`inline-block rounded px-1.5 py-px text-[11px] font-medium tabular-nums ${cls}`}>t {(t >= 0 ? "+" : "") + t.toFixed(1)}</span>;
}
function Cellv({ items, k }: { items: Item[]; k: string }) {
  const p = pooled(items, k);
  const strong = Number.isFinite(p.t) && Math.abs(p.t) >= 2;
  return (
    <td className="px-3 py-2 text-right align-top whitespace-nowrap">
      <div className="flex items-center justify-end gap-1.5">
        <span className={`tabular-nums ${strong ? "font-semibold" : "text-muted-foreground"}`}>{f3(p.mean)}</span>
        <Tv t={p.t} />
      </div>
      <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5" title="표본 수 · 종목 하나만 봐도 t≥2 / t≤−2인 종목 수">
        n {p.n.toLocaleString()} · 종목 +{p.pos}/−{p.neg}
      </div>
    </td>
  );
}

function Table({ title, note, cols, rows, items }: { title: string; note?: string; cols: string[]; rows: [string, string[]][]; items: Item[] }) {
  return (
    <div className="bg-background border rounded-xl p-4 text-sm">
      <h3 className="font-semibold">{title}</h3>
      {note && <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{note}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-muted-foreground border-b">
              <th className="px-3 py-1.5 text-left font-medium"></th>
              {cols.map((c) => <th key={c} className="px-3 py-1.5 text-right font-medium whitespace-nowrap">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, keys]) => (
              <tr key={label} className="border-b last:border-0 hover:bg-muted/40">
                <td className="px-3 py-2 whitespace-nowrap font-medium align-top">{label}</td>
                {keys.map((k) => <Cellv key={k} items={items} k={k} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AnalysisSection({ items, maPeriod, extraLoaded, onNeedExtra }: { items: Item[]; maPeriod: number; extraLoaded: boolean; onNeedExtra: () => void }) {
  if (!items.length) return null;
  const vol = (k: string) => {
    const cs = items.map((x) => x.analysis.corr[k]).filter((v): v is number => v !== null && v !== undefined);
    return cs.length ? { mean: cs.reduce((a, b) => a + b, 0) / cs.length, pos: cs.filter((c) => c > 0).length, n: cs.length } : null;
  };
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-lg font-semibold">추가 분석 · 종목 {items.length}개</h2>
          <p className="text-xs text-muted-foreground">일부 기간이 빠진 종목은 뺐습니다. 값은 정한 방향으로 그 기간 뒤까지 간 거리에서 그 종목의 평균 이동(기울기)을 뺀 초과 이동, ATR 단위입니다.</p>
        </div>
        <details className="text-xs max-w-xl">
          <summary className="cursor-pointer select-none text-primary">숫자 읽는 법</summary>
          <p className="mt-1 text-muted-foreground leading-relaxed">
            굵은 숫자가 평균, 옆의 t가 종목을 합친 t값입니다(초록 t≥2, 빨강 t≤−2). n은 표본 수, '종목 +a/−b'는 종목 하나만 봐도
            t≥2 / t≤−2인 종목 수입니다. 같은 칸 안에서는 기간이 겹치지 않게 뽑았고, 기울기는 종목마다·2020년 전과 후마다 따로 뺐습니다.
            종목을 합친 t값은 같은 날 종목끼리 함께 움직이는 만큼 크게 나올 수 있고, 여러 가지를 함께 시험했으므로 t 2~3은 우연일 수 있습니다.
            수수료·슬리피지는 넣지 않았고 매매 권유가 아닙니다.
          </p>
        </details>
      </div>
      <div className="grid xl:grid-cols-2 gap-4 items-start">

        <Table
          title="2. 추세일 뒤에는 그 방향으로 이어지나"
          note="추세일: 시가가 하루 범위 하위 20%·종가가 상위 20%(하락은 반대)."
          cols={["1일 뒤", "5일 뒤", "20일 뒤"]}
          rows={[["추세일", ["td_yes_h1", "td_yes_h5", "td_yes_h20"]]]}
          items={items}
        />
        <Table
          title="3. 추세 추종(20일 모멘텀)이 언제 더 잘 맞나"
          note={`20일 종가 변화의 방향으로 앞으로 5·20일. NITI 시기는 NITI MA(${maPeriod}일)가 그 전 250일 중앙값 이상이면 추세 시기. 효율비 = |20일 종가 변화| ÷ 20일 일간 변화 절댓값 합(높을수록 매끈한 추세, 종목 안에서 삼분위).`}
          cols={["5일 뒤", "20일 뒤"]}
          rows={[
            ["모든 날", ["mom_all_h5", "mom_all_h20"]],
            ["NITI 추세 시기", ["mom_reg_h5", "mom_reg_h20"]],
            ["NITI 횡보 시기", ["mom_flat_h5", "mom_flat_h20"]],
            ["효율비 상위 1/3", ["mom_erhi_h5", "mom_erhi_h20"]],
            ["효율비 하위 1/3", ["mom_erlo_h5", "mom_erlo_h20"]],
          ]}
          items={items}
        />
        <Table
          title="4. 이번 분석에 쓰지 않은 기간(2020년 전)에서도 같은가"
          cols={["2020년 전 (표본 밖)", "2020년~ (분석 기간)"]}
          rows={[
            ["추세일 20일", ["td_yes_h20_a", "td_yes_h20_b"]],
            ["깔끔(4·5단계) 5일", ["clean_top_h5_a", "clean_top_h5_b"]],
            ["모멘텀 20일", ["mom_all_h20_a", "mom_all_h20_b"]],
            ["모멘텀 × NITI 추세 시기 20일", ["mom_reg_h20_a", "mom_reg_h20_b"]],
          ]}
          items={items}
        />
      </div>
      <Table
        title="5. 계산 방식마다: 그 방식의 MA가 높은 시기에만 20일 모멘텀을 따랐다면"
        note="각 방식의 NITI MA가 그 전 250일 중앙값 이상이면 '높은 시기'. 높은 시기와 낮은 시기의 차이가 클수록 추세 추종 필터로 쓸모 있습니다. 마지막 칸은 효율비 상위 1/3과 겹친 날만."
        cols={COLS5}
        rows={basisRows([["NITI", "original"], ["추세일 NITI", "trendday"], ["갭 포함 NITI", "gap"]])}
        items={items}
      />
      <details className="bg-background border rounded-xl" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && onNeedExtra()}>
        <summary className="cursor-pointer p-4 text-sm font-semibold">더 보기: 의미가 적은 분석 (계산 방식 4가지, 깔끔한 날 5단계, 그 밖의 변동성 예측)</summary>
        <div className="p-4 pt-0 space-y-4">
          <Table
            title={`5-2. 나머지 계산 방식 (장중 NITI·깔끔 NITI·몸통비 NITI·꼬리 차감 NITI)${extraLoaded ? "" : " — 계산 중…"}`}
            note="장중 NITI·깔끔 NITI는 NITI와 거의 같은 정보, 몸통비 NITI·꼬리 차감 NITI는 높은/낮은 시기 차이가 작아 필터로 쓸모가 적었습니다."
            cols={COLS5}
            rows={basisRows([["장중 NITI", "intraday"], ["깔끔 NITI", "clean"], ["몸통비 NITI", "body"], ["꼬리 차감 NITI", "wick"]])}
            items={items}
          />
        <Table
            title="1. 깔끔한 날(몸통 비율)은 며칠 뒤 방향과 관련이 있나"
            note="오늘 몸통 비율((종가−시가)÷(고가−저가))을 종목 안에서 5단계로 나누고, 오늘 방향으로 5일 뒤 결과."
            cols={["5일 뒤"]}
            rows={[["1단계 (휩쏘)", ["clean_q1_h5"]], ["2단계", ["clean_q2_h5"]], ["3단계", ["clean_q3_h5"]], ["4단계", ["clean_q4_h5"]], ["5단계 (깔끔)", ["clean_q5_h5"]]]}
            items={items}
          />
          <ul className="text-xs space-y-1">
            {[["깔끔 NITI", "vol_clean"], ["몸통비 NITI", "vol_body"]].map(([label, k]) => {
              const v = vol(k);
              return <li key={k}>변동성 예측 · {label}: {v ? <>평균 상관 <b>{f3(v.mean)}</b> · 양수 {v.pos}/{v.n}종목</> : "-"}</li>;
            })}
          </ul>
        </div>
      </details>
      <div className="bg-background border rounded-xl p-4 text-sm">
        <h3 className="font-semibold">6. 변동성 예측: 20일 평균값과 다음 5일 변동폭(고가−저가 ÷ ATR)의 상관</h3>
        <ul className="mt-2 text-xs space-y-1">
          {[["NITI", "vol_niti"], ["(비교) 변동폭÷ATR 20일 평균", "vol_range"]].map(([label, k]) => {
            const v = vol(k);
            return <li key={k}>{label}: {v ? <>평균 상관 <b>{f3(v.mean)}</b> · 양수 {v.pos}/{v.n}종목</> : "-"}</li>;
          })}
        </ul>
      </div>
      <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4 text-sm space-y-1">
        <h3 className="font-semibold">7. 이 페이지 밖에서 한 분석 (2026-12-21, MA 20)</h3>
        <ul className="list-disc pl-5 text-xs space-y-1">
          <li><b>코인 시간봉으로 잰 장중 경로 효율</b>(|종가−시가| ÷ 시간봉 종가 변화 절댓값 합, Binance 현물 BTC·ETH·SOL·BNB 2020~): 몸통 비율과의 상관이 0.91이라 일봉 몸통 비율이 좋은 대용치입니다. 상위 20% 날은 오늘 방향으로 1일 +0.04(t 2.2), 5일 +0.17(t 3.0), 20일 +0.64(t 3.0) ATR로, 몸통 비율 상위 20%(5일 +0.16, 20일 +0.58)보다 조금 강했습니다. 변동성 예측력은 없었습니다(상관 0.00).</li>
          <li><b>NITI를 상승·하락으로 나눠 본 결과</b>(기울기를 뺀 값): 강한 상승일과 강한 하락일 모두 그 뒤 방향 정보가 없었습니다(20일 +0.04, +0.07, t 0.5~0.8). 기울기를 빼기 전에는 강한 하락일 뒤에도 값이 올라(+0.42 ATR) 되돌림처럼 보였지만, 기간 전체의 상승 기울기 때문이었습니다. 추세 시기의 상승 모멘텀과 하락 모멘텀은 5일 기준 비슷하게 맞았고(둘 다 +0.06), 20일은 기간에 따라 엇갈렸습니다.</li>
          <li><b>계산 방식별 정리</b>(아래 수치는 기울기를 빼기 전 값): 추세 추종 필터로는 NITI(높은 시기 5일 +0.089 대 낮은 시기 +0.021)가 가장 잘 갈랐고, 깔끔 NITI·갭 포함 NITI가 비슷했습니다. 몸통비 NITI·꼬리 차감 NITI·추세일 NITI는 MA로 시기를 나누면 거의 차이가 없었습니다(추세일 NITI 20일 +0.38 대 +0.36). 대신 추세일 NITI는 '그날' 신호로 쓸 때 두 기간 모두 5일 +0.06(t 2.0)·+0.09(t 2.9)로 가장 안정적이었습니다. 효율비 상위와 NITI·갭 포함 NITI·깔끔 NITI의 높은 시기가 겹칠 때 모멘텀 20일이 +0.50~0.56으로 가장 좋았고, 효율비만 쓸 때(+0.43)보다 나았습니다.</li>
          <li>
            <details>
              <summary className="cursor-pointer">더 보기: 뚜렷한 결과가 없던 분석 (자기상관·갭·종목 고르기)</summary>
              <ul className="list-disc pl-5 mt-1 space-y-1">
                <li><b>일간 수익률 자기상관</b>: 추세 시기 −0.01, 횡보 시기 +0.02로 거의 0입니다. NITI 시기가 '내일도 같은 방향'을 뜻하지는 않습니다.</li>
                <li><b>갭</b>(코인 제외, 갭 0.3 ATR 이상): 장중에 갭 방향으로 더 간 날 50.7%, 그날 갭을 다 메운 날 16.6%, 다음 날 갭 방향 +0.02 ATR(t 2.6).</li>
                <li><b>종목 고르기</b>: 매월 NITI MA 상위 1/3 종목의 모멘텀 20일 성과(+0.23, t 2.1)가 하위 1/3(+0.49, t 3.8)보다 낮았습니다. 같은 종목 안에서는 추세 시기에 모멘텀이 잘 맞았지만, 종목끼리 고를 때는 반대로 나와 결론을 내리기 어렵습니다.</li>
              </ul>
            </details>
          </li>
          <li><b>2001년부터의 장기 검증</b>(36종목, 2001~2019는 규칙을 고를 때 보지 않은 기간): 위 20일 신호들은 2020년 뒤에만 강했고 2001~2019에는 0 근처이거나 음수였습니다(추세 시기 + 효율비 상위 −0.12, 2020~ +0.49). 두 기간 모두 남은 것은 추세 시기 뒤 5일 모멘텀(+0.05 / +0.09)뿐입니다.</li>
          <li>자세한 수치와 재현 방법: 저장소 <code>docs/analysis/2026-12-21-niti-alternatives.md</code></li>
        </ul>
      </div>
    </section>
  );
}
