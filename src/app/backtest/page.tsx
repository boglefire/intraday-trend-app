"use client";
// 지표 검증: 결론을 먼저, 근거는 주제별 탭으로 나눠 보여 줍니다. 탭은 주소(#)에 남아 링크로 바로 열 수 있습니다.
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Conclusion from "./Conclusion";

const Wait = () => <div className="skeleton h-96" role="status" aria-label="불러오는 중" />;
const tab = (name: "RulesTab" | "VerdictTab" | "RobustTab" | "SymbolTab" | "BalanceTab" | "MethodTab") => dynamic(() => import("./RegimeResults").then((m) => m[name]), { ssr: false, loading: Wait });
const Sizing = dynamic(() => import("./Sizing"), { ssr: false, loading: Wait });
const Forward = dynamic(() => import("./Forward"), { ssr: false, loading: Wait });
const Old = dynamic(() => import("./OldAnalysis"), { ssr: false, loading: Wait });
const MAIN = [
  { id: "summary", label: "결론", C: Conclusion },
  { id: "sizing", label: "계약 수", C: Sizing },
  { id: "rules", label: "추세 국면", C: tab("RulesTab") },
  { id: "balance", label: "잔고에 더하기", C: tab("BalanceTab") },
  { id: "forward", label: "새 자료 성적", C: Forward },
] as const;
const MORE = [
  { id: "verdicts", label: "지표별 판정", C: tab("VerdictTab") },
  { id: "robust", label: "우연과 지속 점검", C: tab("RobustTab") },
  { id: "symbols", label: "종목별", C: tab("SymbolTab") },
  { id: "method", label: "방법과 한계", C: tab("MethodTab") },
  { id: "old", label: "이전 분석", C: Old },
] as const;
const ALL = [...MAIN, ...MORE];
const TABS = [...MAIN, { id: "more", label: "세부 근거" }] as const;

export default function BacktestPage() {
  const [on, setOn] = useState<string>("summary");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const read = () => { const h = location.hash.slice(1).split("-")[0] || "summary"; if (ALL.some((t) => t.id === h)) setOn(h); };
    const move = () => { read(); scrollTo({ top: 0 }); }; // 결론 카드에서 다른 탭으로 갈 때
    read();
    addEventListener("hashchange", move);
    return () => removeEventListener("hashchange", move);
  }, []);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [on]);
  const select = (id: string) => { setOn(id); history.replaceState(null, "", id === "summary" ? location.pathname : `#${id}`); };
  // 탭을 열면 큰 표와 그림을 그리므로, 화살표는 초점만 옮기고 Enter·Space로 엽니다.
  const onKey = (e: React.KeyboardEvent) => {
    const bs = [...(list.current?.querySelectorAll<HTMLButtonElement>("[role=tab]") ?? [])];
    const i = bs.indexOf(document.activeElement as HTMLButtonElement);
    const n = e.key === "ArrowRight" ? (i + 1) % bs.length : e.key === "ArrowLeft" ? (i - 1 + bs.length) % bs.length : e.key === "Home" ? 0 : e.key === "End" ? bs.length - 1 : -1;
    if (i < 0 || n < 0) return;
    e.preventDefault();
    bs[n].focus();
  };
  const cur = ALL.find((t) => t.id === on)!, more = MORE.some((t) => t.id === on), top = more ? "more" : on;
  return (
    <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">지표 검증</h1>
      <p className="mt-1 text-ink-2">오늘 판단에 나오는 기준이 과거에 실제로 도움이 됐는지, 2001년부터(코인은 2014년부터) 확인한 결과입니다.</p>
      <div ref={list} role="tablist" aria-label="검증 주제" onKeyDown={onKey} className="tabs-scroll mb-5 mt-4 flex border-b">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={top === t.id} tabIndex={top === t.id ? 0 : -1} onClick={() => select(t.id === "more" ? MORE[0].id : t.id)}
            className={`relative flex-none px-3.5 py-2.5 text-sm font-medium ${top === t.id ? "text-ink after:absolute after:inset-x-1 after:bottom-0 after:border-b-[3px] after:border-accent" : "text-ink-2 hover:text-ink"}`}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" aria-labelledby={`tab-${top}`} tabIndex={0} className="outline-none">
        {more && (
          <div className="tabs-scroll mb-5"><div className="seg" role="group" aria-label="세부 근거">
            {MORE.map((t) => <button key={t.id} type="button" aria-pressed={on === t.id} onClick={() => select(t.id)}>{t.label}</button>)}
          </div></div>
        )}
        <cur.C />
      </div>
    </main>
  );
}
