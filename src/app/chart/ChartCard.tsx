"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { loadSeries, useOverview } from "@/lib/clientData";
import type { ChartData, Span } from "@/lib/chartData";
import { indexRange, periodCheck, type Group as Avg } from "@/lib/periodCheck";
import { SYMBOLS, findSymbol, type Group } from "@/lib/symbols";
import { futureName } from "@/lib/labels";
import { BASIS_LABEL, type BasisId } from "./options";
import { BalanceChip, DayText, SwingChip } from "../components/Chips";

const RegimeChart = dynamic(() => import("../components/RegimeChart"), { ssr: false, loading: () => <div className="skeleton h-[508px] sm:h-[588px]" /> });
const GROUPS: Group[] = ["국내 선물", "해외 선물", "지수", "코인"];

export function SymbolOptions() {
  return <>{GROUPS.map((g) => <optgroup key={g} label={g}>{SYMBOLS.filter((s) => s.group === g).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</optgroup>)}</>;
}

export type Period = { from: string; to: string; all: boolean };
export type Item = { id: number; asset: string; nitiMode: "signed" | "abs"; basis: BasisId; maPeriod: number };

const TONE = { up: "text-good", down: "text-hot", flat: "text-ink-2", na: "text-ink-2" };
const num = (v: number | null, d = 2) => (v === null ? "–" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`);
const share = (g: Avg) => (g.avg === null ? "–" : `${Math.round(g.avg * 100)}%`);

function Status({ d }: { d: ChartData }) {
  const { data: o } = useOverview();
  const bal = o?.rows.find((r) => r.id === d.asset)?.bal?.["양방향"];
  const ndx = o?.rows.find((r) => r.id === "IDX-NDX")?.day;
  if (!d.now) return <p className="text-sm text-ink-2">국면을 판단할 자료가 아직 모자랍니다. 지표 준비에 약 2년이 필요합니다.</p>;
  const reasons = [["스윙, 그 뒤 20일", d.now.swing], [`데이(${d.dayMarket === "미국" ? "나스닥100 정규장" : "국내 선물"}), 그 뒤 20일`, d.now.dayLines]] as const;
  return (
    <div>
      <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
        <div className="flex items-center gap-2"><dt className="text-ink-2">스윙</dt><dd><SwingChip side={d.now.side} rule={d.rule} wait={d.hasSwing} /></dd></div>
        {d.size && <div className="flex items-center gap-2"><dt className="text-ink-2">변동성 비중</dt><dd className="font-semibold tabular-nums">×{d.size.w.toFixed(2)} <span className="font-normal text-ink-2">{d.size.asOf.slice(5).replace("-", "/")}부터{d.sizeMode === "줄이기만" ? ", 줄일 때만" : ""}</span></dd></div>}
        {bal && <div className="flex items-center gap-2"><dt className="text-ink-2">잔고 반영</dt><dd><BalanceChip b={bal} /></dd></div>}
        {(d.dayMarket || d.dayHint) && <div className="flex items-center gap-2"><dt className="text-ink-2">데이 참고{d.dayHint ? "(나스닥100 지수)" : d.judge ? "(선물 기준)" : ""}</dt><dd>{d.dayHint && !o ? "불러오는 중" : <DayText v={d.dayHint ? ndx : d.now.day} />}</dd></div>}
      </dl>
      <details className="mt-2 text-[13px]">
        <summary className="link w-fit">판단 근거</summary>
        <div className="mt-2 max-w-[90ch] space-y-3 leading-relaxed">
          {d.judge && <p className="text-ink-2">이 선물은 {d.judge}로 판단하고, 차트의 가격도 지수입니다. 월물을 갈아탈 때 생기는 가격 차이를 빼기 위해서입니다.{d.dayMarket && " 데이 판단의 하루 안 지표만 선물에서 계산합니다."}</p>}
          {!d.hasSwing && <p className="text-ink-2">{d.sector ?? "이"} 섹터는 검증을 통과한 스윙 국면 지표가 없습니다. 국면 판단 없이 운용합니다.</p>}
          {d.size && <p><b>변동성 비중</b>: 지난 1년의 보통 변동성을 지금 변동성으로 나눈 값입니다. 지금은 {d.size.w < 0.95 ? "평소보다 크게 흔들려 계약 수를 줄이는 쪽" : d.size.w > 1.05 ? "평소보다 잔잔해 계약 수를 늘려도 되는 쪽" : "평소와 비슷한 수준"}입니다. 이미 ATR로 계약 수를 정한다면 다시 곱하지 마세요.</p>}
          {reasons.map(([t, ls]) => ls.length > 0 && (
            <div key={t}><h4 className="font-semibold">{t}</h4><ul className="mt-0.5 space-y-0.5">{ls.map((l, i) => <li key={i} className={TONE[l.tone]}>{l.text}{l.flags.length > 0 && <span className="text-ink-2"> ({l.flags.join(", ")})</span>}</li>)}</ul></div>
          ))}
          {d.checks.map(({ kind, rc }) => (
            <p key={kind}><b>{kind} 비중 규칙</b>: 샤프 {rc.base.toFixed(2)} → {(rc.best === "기울이기" ? rc.tilt : rc.reduce).toFixed(2)}, 네 시기 중 {rc.periodsBetter}번 좋아짐{rc.oos ? `, 처음 보는 시기 ${Math.round(rc.oos.secBetter * 100)}%에서 나음` : ""}. <span className={rc.helps ? "font-semibold text-good" : "text-ink-2"}>{rc.helps ? "규칙으로 써도 됩니다." : "참고만 하세요."}</span></p>
          ))}
          {d.persist.length > 0 && <p className="text-ink-2">20일 뒤에도 같은 구간일 확률: {d.persist.map((x) => `${x.label} ${Math.round(x.p * 100)}%`).join(", ")}. 33%면 우연 수준입니다.</p>}
        </div>
      </details>
    </div>
  );
}

function Check({ d, seen }: { d: ChartData; seen: [number, number] }) {
  const r = useMemo(() => periodCheck(d, seen[0], seen[1]), [d, seen]);
  if (!r.swing && !r.day) return null;
  const s = r.swing;
  const fit = s && s.good.avg !== null && s.hot.avg !== null && s.good.n >= 10 && s.hot.n >= 10 ? s.good.avg > s.hot.avg : null;
  return (
    <div className="mt-3 border-t pt-3 text-[13px]">
      <h4 className="font-semibold">보이는 기간에서 이 종목에도 맞았나 <span className="font-normal tabular-nums text-ink-2">{d.t[seen[0]]} ~ {d.t[seen[1]]}</span></h4>
      {fit !== null && <p className="mt-1">{fit ? `이 기간에는 ${d.rule ? "규칙" : "참고 판단"}과 같은 방향이었습니다.` : `이 기간에는 ${d.rule ? "규칙" : "참고 판단"}과 반대로 나왔습니다.`} {d.rule ? "한 종목만 보면 흔들림이 커서, 규칙은 지수 10개의 2001년부터 자료로 정했습니다." : "이 섹터의 판단은 처음 보는 시기에서 버티지 못해 비중을 바꾸는 근거로 쓰지 않습니다."}</p>}
      <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
        {r.swing && <span>그 뒤 20일 추세 추종 손익(ATR): 유리 <b className="text-good">{num(r.swing.good.avg)}</b> <span className="text-ink-2">{r.swing.good.n}일</span> · 과열 <b className="text-hot">{num(r.swing.hot.avg)}</b> <span className="text-ink-2">{r.swing.hot.n}일</span> · 보통 {num(r.swing.mid.avg)} <span className="text-ink-2">{r.swing.mid.n}일</span></span>}
        {r.day && <span>그 뒤 20일 추세일 비율: 커질 쪽 <b>{share(r.day.up)}</b> <span className="text-ink-2">{r.day.up.n}일</span> · 나머지 <b>{share(r.day.rest)}</b> <span className="text-ink-2">{r.day.rest.n}일</span></span>}
      </div>
    </div>
  );
}

export default function ChartCard({ item, period, bars, pickBasis, first, onChange, onRemove, onTop }: {
  item: Item; period: Period; bars: boolean; pickBasis: boolean; first: boolean;
  onChange: (x: Partial<Item>) => void; onRemove: () => void; onTop: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [data, setData] = useState<ChartData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [seen, setSeen] = useState<[number, number] | null>(null);
  const span: Span = period.all ? "all" : "3y";

  // 화면 가까이 온 차트만 받아 그립니다(차트를 많이 넣어도 처음이 느려지지 않게).
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: "700px" });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let live = true;
    setError(null);
    loadSeries(item.asset, span, bars ? item.basis : "original").then((d) => { if (live) { setSeen(null); setData(d); } }, (e) => { if (live) { setData(null); setError(e instanceof Error ? e.message : String(e)); } });
    return () => { live = false; };
  }, [near, item.asset, item.basis, bars, span, tries]);

  const mine = data && data.asset === item.asset ? data : null;
  const range = useMemo<[number, number]>(() => (mine ? indexRange(mine.t, period.from, period.to) : [0, 0]), [mine, period.from, period.to]);
  const stale = !!mine && mine.failedYears.includes(new Date().getFullYear()); // 올해 자료가 빠지면 마지막 판단은 옛 판단입니다
  const label = findSymbol(item.asset)?.label ?? item.asset;
  return (
    <section ref={box} className="panel min-w-0 p-4 sm:p-5" aria-label={label}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="sr-only">{label}</h2>
          <select aria-label="종목 바꾸기" value={item.asset} onChange={(e) => onChange({ asset: e.target.value })} className="-ml-1 h-9 max-w-full rounded-md border-0 px-1 text-lg font-bold hover:bg-raised"><SymbolOptions /></select>
          {mine?.judge && <p className="text-[13px]">차트와 판단은 <b>{mine.judge}</b>, 매매 종목은 <b>{futureName(mine.label)}</b></p>}
          {mine?.trade && <p className="text-[13px]">차트와 판단은 <b>원래 크기 선물 {futureName(mine.label)}</b>, 매매 종목은 <b>{mine.trade}</b></p>}
          <p className="text-xs text-ink-2">{mine?.source ?? "\u00a0"}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {bars && pickBasis && <select aria-label="몸통 막대 계산 방식" value={item.basis} onChange={(e) => onChange({ basis: e.target.value as BasisId })} className="field">{Object.entries(BASIS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
          {!first && <button type="button" className="btn" onClick={onTop}>맨 위로</button>}
          <button type="button" className="btn w-9 px-0" onClick={onRemove} aria-label={`${label} 차트 지우기`}>✕</button>
        </div>
      </div>
      {error ? (
        <div role="alert" className="flex h-72 flex-col items-center justify-center gap-3 rounded-lg bg-raised p-4 text-center text-sm"><p>시세를 받지 못했습니다. <span className="text-ink-2">{error}</span></p><button type="button" className="btn" onClick={() => setTries((n) => n + 1)}>다시 받기</button></div>
      ) : !mine ? <div className="space-y-3" role="status" aria-label="불러오는 중"><div className="skeleton h-7 w-64" /><div className="skeleton h-[508px] sm:h-[588px]" /></div>
      : !mine.t.length ? <p className="p-10 text-center text-sm text-ink-2">이 기간에는 자료가 없습니다. 위에서 기간을 늘려 보세요.</p> : (
        <>
          {mine.failedYears.length > 0 && <p role="alert" className="mb-2 rounded-lg bg-hot-soft px-3 py-2 text-[13px] text-hot">{mine.failedYears.join(", ")}년 시세를 {stale ? "다 받지 못했습니다. 지금 판단은 낼 수 없고, 차트는 " + mine.t.at(-1) + "까지입니다. " : "받지 못해 그 기간이 비어 있습니다. "}<button type="button" className="font-semibold underline" onClick={() => setTries((n) => n + 1)}>다시 받기</button></p>}
          {!stale && <Status d={mine} />}
          <div className="mt-3 border-t pt-2"><RegimeChart data={mine} range={range} bars={bars ? item.nitiMode : "off"} onVisible={(a, b) => setSeen([a, b])} /></div>
          <Check d={mine} seen={seen ?? range} />
        </>
      )}
    </section>
  );
}
