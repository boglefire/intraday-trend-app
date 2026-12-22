"use client";
import { format, sub } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import RangeBar from "../components/RangeBar";
import ChartCard, { SymbolOptions, type Item, type Period } from "./ChartCard";
import { DEFAULT_PRESET, PRESETS, PRESET_GROUPS, type PresetChart } from "@/lib/presets";
import { EARLIEST_YEAR, findSymbol } from "@/lib/symbols";
import { isNitiBasis } from "@/lib/niti";
import { useStored } from "@/lib/clientData";

const SAVED_KEY = "intraday.charts.v1"; // 예전 화면과 같은 이름이라 만들어 둔 목록이 그대로 이어집니다.
const QUICK = [["3M", "3개월", { months: 3 }], ["6M", "6개월", { months: 6 }], ["1Y", "1년", { years: 1 }], ["2Y", "2년", { years: 2 }], ["5Y", "5년", { years: 5 }], ["MAX", "전체", null]] as const;
type QuickId = (typeof QUICK)[number][0];
const day = (d: Date) => format(d, "yyyy-MM-dd");
const START = `${EARLIEST_YEAR}-01-01`;
const quick = (id: QuickId): { from: string; to: string } => {
  const q = QUICK.find((x) => x[0] === id)!;
  return { from: q[2] ? day(sub(new Date(), q[2])) : START, to: day(new Date()) };
};

let nextId = 1;
type Loose = PresetChart & { gap?: boolean };
const toItems = (list: Loose[]): Item[] => list.filter((c) => c && findSymbol(c.asset)).map((c) => ({
  id: nextId++, asset: c.asset, maPeriod: 20, nitiMode: c.nitiMode === "abs" ? "abs" : "signed", basis: isNitiBasis(c.basis) ? c.basis : c.gap ? "gap" : "original",
}));
function saved(): Item[] | null {
  try { const l = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "null"); const x = Array.isArray(l) ? toItems(l) : []; return x.length ? x : null; } catch { return null; }
}
const isFlag = (v: unknown): v is number => v === 0 || v === 1;
const isCols = (v: unknown): v is number => v === 1 || v === 2;

export default function Charts() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [pick, setPick] = useState<QuickId | null>("1Y");
  const [dates, setDates] = useState<{ from: string; to: string } | null>(null);
  const [cols, setCols] = useStored<number>("intraday.cols.v1", 1, isCols);
  const [bars, setBars] = useStored<number>("intraday.showBars.v1", 0, isFlag);
  const [basis, setBasis] = useStored<number>("intraday.showBasis.v1", 0, isFlag);

  useEffect(() => {
    let list = saved() ?? toItems(PRESETS.find((p) => p.name === DEFAULT_PRESET)!.charts);
    // 첫 화면에서 종목을 눌러 왔으면(?asset=) 그 종목을 맨 위에 둡니다.
    const want = new URLSearchParams(window.location.search).get("asset");
    if (want && findSymbol(want)) {
      const have = list.find((c) => c.asset === want);
      list = have ? [have, ...list.filter((c) => c !== have)] : [...toItems([{ asset: want }]), ...list];
      window.history.replaceState(null, "", window.location.pathname);
    }
    setItems(list);
    setDates(quick("1Y"));
  }, []);
  useEffect(() => {
    if (!items) return;
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(items.map(({ asset, maPeriod, nitiMode, basis: b }) => ({ asset, maPeriod, nitiMode, basis: b })))); } catch { /* 기억만 못 함 */ }
  }, [items]);

  const period = useMemo<Period | null>(() => dates && { ...dates, all: dates.from < day(sub(new Date(), { years: 3 })) }, [dates]);
  const custom = (from: string, to: string) => { if (from && to && from < to) { setPick(null); setDates({ from, to }); } };
  const patch = (id: number, x: Partial<Item>) => setItems((l) => l!.map((c) => (c.id === id ? { ...c, ...x } : c)));

  return (
    <main className="mx-auto max-w-[1600px] px-3 py-4 sm:px-6 sm:py-6">
      <h1 className="sr-only">차트</h1>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="seg max-w-full overflow-x-auto" role="group" aria-label="기간">
          {QUICK.map(([id, label]) => <button key={id} type="button" aria-pressed={pick === id} onClick={() => { setPick(id); setDates(quick(id)); }}>{label}</button>)}
        </div>
        <select aria-label="종목 추가" value="" onChange={(e) => { const a = e.target.value; if (a) setItems((l) => [...toItems([{ asset: a }]), ...(l ?? [])]); }} className="field w-36"><option value="">종목 추가…</option><SymbolOptions /></select>
        <select aria-label="차트 세트 불러오기" value="" onChange={(e) => { const p = PRESETS.find((x) => x.name === e.target.value); if (p) setItems(toItems(p.charts)); }} className="field w-44">
          <option value="">세트로 바꾸기…</option>
          {PRESET_GROUPS.map((g) => <optgroup key={g} label={g}>{PRESETS.filter((p) => p.group === g).map((p) => <option key={p.name} value={p.name}>{p.name} ({p.charts.length}종)</option>)}</optgroup>)}
        </select>
        <div className="seg hidden lg:inline-flex" role="group" aria-label="차트 배열">
          {[1, 2].map((n) => <button key={n} type="button" aria-pressed={cols === n} onClick={() => setCols(n)}>{n}열</button>)}
        </div>
        <span className="ml-auto text-[13px] tabular-nums text-ink-2">차트 {items?.length ?? 0}개</span>
      </div>
      <details className="panel mb-4 px-4 py-3 text-[13px]">
        <summary className="w-fit font-medium">날짜 직접 고르기 · 표시 설정 · 읽는 법</summary>
        {dates && (
          <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="space-y-3">
              <RangeBar min={START} max={day(new Date())} start={dates.from} end={dates.to} onCommit={custom} />
              <div className="flex flex-wrap items-center gap-2">
                <label>시작 <input type="date" value={dates.from} min={START} max={dates.to} onChange={(e) => custom(e.target.value, dates.to)} className="field" /></label>
                <label>끝 <input type="date" value={dates.to} min={dates.from} max={day(new Date())} onChange={(e) => custom(dates.from, e.target.value)} className="field" /></label>
              </div>
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!bars} onChange={(e) => setBars(e.target.checked ? 1 : 0)} />하루 몸통 막대 보기 <span className="text-ink-2">(다음 날 방향은 48~50%로 맞히지 못함)</span></label>
              {!!bars && items && (
                <div className="flex flex-wrap items-center gap-3 pl-6">
                  <div className="seg" role="group" aria-label="몸통 막대 보기">{([["signed", "상승·하락"], ["abs", "크기만"]] as const).map(([m, l]) => <button key={m} type="button" aria-pressed={items.every((c) => c.nitiMode === m)} onClick={() => setItems(items.map((c) => ({ ...c, nitiMode: m })))}>{l}</button>)}</div>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={!!basis} onChange={(e) => setBasis(e.target.checked ? 1 : 0)} />차트마다 계산 방식 고르기</label>
                </div>
              )}
            </div>
          </div>
        )}
        <ul className="mt-5 max-w-[90ch] list-disc space-y-1.5 border-t pl-5 pt-4 leading-relaxed text-ink-2">
          <li><b className="text-good">초록 배경</b>은 그 뒤 추세 추종이 나았던 국면, <b className="text-hot">주황 배경</b>은 추세가 과열돼 추종이 약했던 국면입니다. 규칙으로 쓸 수 있는 주가지수 선물은 진하게, 참고인 섹터는 옅게 칠합니다.</li>
          <li><b className="text-ink">가운데 칸</b>은 지표가 최근 250거래일 가운데 몇 번째인지(0~100)입니다. 점선 위가 상위 1/3, 아래가 하위 1/3이고 굵은 선이 규칙에 쓰는 지표입니다.</li>
          <li><b className="text-ink">맨 아래 칸</b>은 변동성에 맞춘 비중입니다. 점선이 평소(1배)이고 아래로 내려가면 계약 수를 줄이는 쪽입니다. 검증에서 낙폭이 줄어든 섹터(주가지수·금속·코인, 농산은 줄일 때만)에만 나옵니다.</li>
          <li><span className="text-up">▲</span><span className="text-down">▼</span>는 추세일입니다. 몸통이 하루 범위의 60% 이상이고 범위가 전날 ATR(20일)의 0.8배 이상인 날입니다. 1년 반보다 길게 보면 뭉쳐 보여 숨깁니다.</li>
          <li><b className="text-ink">지표</b>: 몸통 크기는 20일 평균 |종가−시가|÷ATR, 효율비는 |20일 이동|÷날마다 이동의 합, ADX는 14일, 변동성은 ATR 20일÷250일, 추세일·휩쏘 비율은 최근 20일의 비율입니다.</li>
          <li>차트를 끌면 옆으로 움직이고, ＋−나 두 손가락으로 확대합니다. 판단은 끝난 거래일까지의 자료로만 냅니다. 과거 통계이며 매매 권유가 아닙니다.</li>
        </ul>
      </details>
      {items && period && (items.length ? (
        <div className={`grid gap-4 ${cols === 2 ? "lg:grid-cols-2" : ""}`}>
          {items.map((c, i) => <ChartCard key={c.id} item={c} period={period} bars={!!bars} pickBasis={!!basis} first={i === 0} onChange={(x) => patch(c.id, x)} onRemove={() => setItems(items.filter((x) => x.id !== c.id))} onTop={() => { setItems([c, ...items.filter((x) => x.id !== c.id)]); window.scrollTo({ top: 0 }); }} />)}
        </div>
      ) : <div className="panel p-12 text-center text-sm"><p className="font-semibold">보고 있는 차트가 없습니다</p><p className="mt-1 text-ink-2">위의 &lsquo;종목 추가&rsquo;나 &lsquo;세트로 바꾸기&rsquo;에서 고르세요.</p></div>)}
    </main>
  );
}
