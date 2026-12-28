// 첫 화면의 첫 질문 '이번 주 계약 수': 줄일 종목, 늘려도 되는 종목, 평소대로인 종목을 나눠 보여 줍니다.
import Link from "next/link";
import { useState } from "react";
import type { Overview } from "@/lib/overview";
import { SECTOR_ORDER } from "@/lib/labels";
import { type Act, type Mode, type PlanItem, adjustText, contracts, isMine, whyOf } from "@/lib/plan";

const sectorAt = (p: PlanItem) => SECTOR_ORDER.indexOf(p.row.sector ?? "");
const TONE: Record<Act, string> = { cut: "text-hot", add: "text-good", keep: "text-ink-2" };
const fmt = (n: number, d = 3) => n.toLocaleString("ko-KR", { maximumFractionDigits: d });
const href = (p: PlanItem) => `/chart?asset=${encodeURIComponent(p.day ? "IDX-NDX" : p.row.id)}`;

function Amount({ base, p, d }: { base: number; p: PlanItem; d?: number }) {
  const c = contracts(base, p.mult, p.coin), unit = p.coin ? "개" : "계약";
  if (p.act === "keep") return <span className="whitespace-nowrap tabular-nums">{fmt(base)}{unit}</span>;
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className="text-ink-2">{fmt(base)} → </span>
      <b className="font-semibold">{c.n > 0 ? `${fmt(c.n, d)}${unit}` : "1계약 미만"}</b>
    </span>
  );
}

function Row({ p, base, setBase, edit, own }: { p: PlanItem; base: Record<string, number>; setBase: (id: string, v: number) => void; edit: boolean; own: boolean }) {
  const mine = p.futures.filter((f) => base[f.id] > 0);
  const named = p.futures.length > 1;
  return (
    <li className="relative border-t first:border-t-0 hover:bg-raised">
      <div className="flex min-h-11 items-center gap-3 px-4 py-1.5 sm:px-5">
        <Link href={href(p)} title={`${p.name}: ${whyOf(p)}`} className="min-w-0 flex-1 font-medium after:absolute after:inset-0">{p.code || p.name}</Link>
        <span className="flex shrink-0 flex-col items-end sm:flex-row sm:items-center sm:gap-3">
        {p.act !== "keep" && <span className={`w-[5.75rem] shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums ${TONE[p.act]}`}>{adjustText(p.mult)}</span>}
        {!edit && (own ? mine.length > 0 : p.act !== "keep") && (
          <span className="shrink-0 text-right text-sm sm:w-[7.5rem]">
            {own ? mine.map((f) => <span key={f.id} className="block" >{named && <span className="mr-2 text-xs text-ink-2">{f.name.replace(/ 선물$/, "").replace(/^미니.*/, "미니")}</span>}<Amount base={base[f.id]} p={p} /></span>) : <Amount base={10} p={p} d={1} />}
          </span>
        )}
        {!edit && own && !mine.length && p.act !== "keep" && <span className="hidden w-[7.5rem] shrink-0 sm:block" />}
        </span>
        {edit && (
          <span className="relative z-10 flex shrink-0 flex-col items-end gap-1.5">
            {p.futures.map((f) => (
              <label key={f.id} className="flex items-center gap-2 text-xs text-ink-2">
                {named && f.name.replace(/ 선물$/, "")}
                <input type="number" min={0} step={p.coin ? "any" : 1} inputMode="decimal" placeholder="0" value={base[f.id] ?? ""} aria-label={`${p.name} ${f.name} 평소 ${p.coin ? "개수" : "계약 수"}`}
                  className="field w-20 text-right tabular-nums text-ink" onChange={(e) => setBase(f.id, parseFloat(e.target.value))} />
              </label>
            ))}
          </span>
        )}
      </div>
    </li>
  );
}

export default function Sizing({ plan, mode, setMode, base, setBase, mineOnly, setMineOnly, us3, asOf, children }: {
  plan: PlanItem[]; mode: Mode; setMode: (m: Mode) => void; base: Record<string, number>; setBase: (id: string, v: number) => void;
  mineOnly: boolean; setMineOnly: (v: boolean) => void; us3: Overview["us3"]; asOf: string | null;
  children: React.ReactNode; // 국면 지도. 짧은 쪽 칸 아래에 두어 한 화면에 들어오게 합니다.
}) {
  const [edit, setEdit] = useState(false);
  const mine = plan.filter((p) => isMine(p, base)), own = mine.length > 0;
  const shown = own && mineOnly && !edit ? mine : plan;
  const by = (act: Act) => shown.filter((p) => p.act === act).sort((a, b) => (act === "add" ? b.mult - a.mult : act === "cut" ? a.mult - b.mult : sectorAt(a) - sectorAt(b)));
  const cut = by("cut"), add = by("add"), keep = by("keep");
  const tiny = mine.filter((p) => p.act === "cut" && p.futures.some((f) => base[f.id] > 0 && contracts(base[f.id], p.mult, p.coin).n === 0));
  const usBoth = ["S&P500", "나스닥100", "다우"].filter((n) => mine.some((p) => p.name === n)).length >= 2;
  const last = edit ? "평소 계약 수" : own ? "내 계약 수" : "평소 10계약이면";
  const group = (t: string, act: Act, xs: PlanItem[]) => xs.length > 0 && (
    <section className="panel overflow-hidden" aria-label={t}>
      <div className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-3.5 sm:px-5">
        <h2 className={`font-semibold ${act === "keep" ? "" : TONE[act]}`}>{t} <span className="tabular-nums">{xs.length}</span></h2>
        {(act !== "keep" || edit) && <span className="text-xs text-ink-2">{last}</span>}
      </div>
      <ul className={act === "keep" && !edit && !own ? "grid grid-cols-2 pb-1 [&>li:nth-child(2)]:border-t-0" : ""}>{xs.map((p) => <Row key={p.key} p={p} base={base} setBase={setBase} edit={edit} own={own} />)}</ul>
    </section>
  );
  const left = cut.length ? group("줄이기", "cut", cut) : null;
  const rightRows = add.length + (edit || own ? keep.length : Math.ceil(keep.length / 2));
  const at = !left ? "right" : Math.max(cut.length, rightRows) <= 5 ? "below" : cut.length < rightRows ? "left" : "right";
  return (
    <section aria-label="이번 주 계약 수">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p id="how" className="mb-1.5 text-sm font-medium">평소 계약 수를 어떻게 정하나요?</p>
          <div className="seg" role="group" aria-labelledby="how">
            <button type="button" aria-pressed={mode === "fixed"} onClick={() => setMode("fixed")}>늘 같은 수로</button>
            <button type="button" aria-pressed={mode === "atr"} onClick={() => setMode("atr")}>ATR이나 손절폭에 맞춰</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {own && !edit && (
            <div className="seg" role="group" aria-label="보여 줄 종목">
              <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly(true)}>내 종목</button>
              <button type="button" aria-pressed={!mineOnly} onClick={() => setMineOnly(false)}>전체</button>
            </div>
          )}
          <button type="button" className="btn btn-main" onClick={() => setEdit(!edit)}>{edit ? "입력 마치기" : own ? "내 계약 수 고치기" : "내 계약 수 넣기"}</button>
        </div>
      </div>
      <div className={`grid items-start gap-4 ${left ? "md:grid-cols-2" : ""}`}>
        <div className="grid min-w-0 gap-4">{left}{at === "left" && children}</div>
        <div className="grid min-w-0 gap-4">{group("늘려도 됨", "add", add)}{group("평소대로", "keep", keep)}{at === "right" && children}</div>
      </div>
      {at === "below" && <div className="mt-4">{children}</div>}
      {tiny.length > 0 && <p className="mt-3 text-sm text-hot"><b>{tiny.map((p) => p.code || p.name).join(", ")}</b>: 1계약보다 적게 줄일 수 없습니다. 1계약을 그대로 두면 흔들리는 금액이 평소의 {tiny.map((p) => `${(1 / p.mult).toFixed(1)}배`).join(", ")}입니다.</p>}
      {usBoth && us3 && <p className="mt-3 text-sm text-hot">S&amp;P500, 나스닥100, 다우는 거의 함께 움직입니다. 셋을 같은 위험으로 하면 실제로는 {us3.eff.toFixed(1)}종목에 나눈 정도입니다.</p>}
      <p className="mt-3 text-[13px] text-ink-2">
        {mode === "fixed" ? `${asOf ? `${Number(asOf.slice(5, 7))}월 ${Number(asOf.slice(8))}일 종가 기준이고 ` : ""}매주 한 번 바뀝니다.` : "꼭 따라야 하는 조절은 아닙니다. 과거에 수익 대비 흔들림은 나아졌지만 최대 낙폭은 줄지 않았습니다."}
        {" "}여기 없는 종목은 효과가 확인되지 않아 평소대로 합니다.{edit && " 넣은 숫자는 이 브라우저에만 저장됩니다."} <Link href="/backtest#sizing" className="link">검증 결과</Link>
      </p>
    </section>
  );
}
