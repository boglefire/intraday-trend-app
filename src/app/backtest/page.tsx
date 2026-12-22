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
const TABS = [
  { id: "summary", label: "결론", C: Conclusion },
  { id: "rules", label: "비중 규칙", C: tab("RulesTab") },
  { id: "sizing", label: "변동성 비중·분산", C: Sizing },
  { id: "balance", label: "잔고 반영", C: tab("BalanceTab") },
  { id: "forward", label: "새 자료 성적표", C: Forward },
  { id: "verdicts", label: "지표별 판정", C: tab("VerdictTab") },
  { id: "robust", label: "우연·지속 점검", C: tab("RobustTab") },
  { id: "symbols", label: "종목별", C: tab("SymbolTab") },
  { id: "method", label: "방법과 한계", C: tab("MethodTab") },
  { id: "old", label: "이전 분석", C: Old },
] as const;

export default function BacktestPage() {
  const [on, setOn] = useState<string>("summary");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const read = () => { const h = location.hash.slice(1).split("-")[0] || "summary"; if (TABS.some((t) => t.id === h)) setOn(h); };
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
  const cur = TABS.find((t) => t.id === on)!;
  return (
    <main className="mx-auto max-w-[1400px] px-3 py-5 sm:px-6 sm:py-7">
      <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">지표 검증</h1>
      <p className="mt-1 max-w-[56rem] text-sm text-ink-2">국면 지표가 그 뒤 20일의 스윙·데이 결과를 가른 적이 있는지, 2001년부터(코인은 2014년부터) 섹터별로 확인했습니다.</p>
      <div ref={list} role="tablist" aria-label="검증 주제" onKeyDown={onKey} className="tabs-scroll mb-5 mt-4 flex border-b">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={on === t.id} tabIndex={on === t.id ? 0 : -1} onClick={() => select(t.id)}
            className={`relative flex-none px-3.5 py-2.5 text-sm font-medium ${on === t.id ? "text-ink after:absolute after:inset-x-1 after:bottom-0 after:border-b-[3px] after:border-accent" : "text-ink-2 hover:text-ink"}`}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" aria-labelledby={`tab-${cur.id}`} tabIndex={0} className="outline-none"><cur.C /></div>
    </main>
  );
}
