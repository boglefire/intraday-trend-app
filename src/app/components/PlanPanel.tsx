// '이번 주 계약 수': 종목마다 배수 하나와 이유, 평소 계약 수를 넣으면 이번 주 계약 수까지.
import Link from "next/link";
import type { Overview } from "@/lib/overview";
import { type Act, type Mode, type PlanItem, contracts, isMine, whyOf } from "@/lib/plan";
import { SIDE_WORD } from "./Chips";
import MiniRegime from "./MiniRegime";

const pos = (w: number) => ((Math.log2(Math.min(2, Math.max(0.25, w))) + 2) / 3) * 100; // 0.25~2배를 로그 눈금으로
const ONE = pos(1);
const TONE: Record<Act, { text: string; bar: string }> = { cut: { text: "text-hot", bar: "bg-hot" }, add: { text: "text-good", bar: "bg-good" }, keep: { text: "text-ink", bar: "bg-ink-2" } };
const GROUPS: { act: Act; t: string; note: string }[] = [
  { act: "cut", t: "줄이기", note: "평소 계약 수 × 배수" },
  { act: "add", t: "늘릴 여지", note: "꼭 늘리라는 뜻은 아닙니다" },
  { act: "keep", t: "평소대로", note: "배수가 0.9~1.1 사이" },
];
const GRID = "lg:grid lg:grid-cols-[minmax(130px,1.1fr)_120px_minmax(190px,1.5fr)_128px_minmax(230px,1.3fr)] lg:items-center lg:gap-x-6";
const fmt = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 3 });

function Contracts({ p, base, setBase }: { p: PlanItem; base: Record<string, number>; setBase: (id: string, v: number) => void }) {
  return (
    <div className="space-y-1.5">
      {p.futures.map((f) => {
        const b = base[f.id], c = b > 0 ? contracts(b, p.mult, p.coin) : null, unit = p.coin ? "개" : "계약";
        return (
          <div key={f.id} className="flex items-center gap-2 text-[13px]">
            {p.futures.length > 1 && <span className="w-[86px] shrink-0 truncate text-xs text-ink-2" title={f.name}>{f.name.replace(/ 선물$/, "")}</span>}
            <label className="relative z-10 flex items-center gap-1.5">
              <span className="text-xs text-ink-2">평소</span>
              <input type="number" min={0} step={p.coin ? "any" : 1} inputMode="decimal" placeholder="0" value={b ?? ""} aria-label={`${p.name} ${f.name} 평소 ${unit} 수`}
                className="field w-[68px] text-right tabular-nums" onChange={(e) => setBase(f.id, parseFloat(e.target.value))} />
            </label>
            {c && (
              <output className="whitespace-nowrap">
                <span className="text-ink-2">→ </span>
                {p.act === "keep" ? <b className="text-base">그대로</b> : c.n > 0 ? <b className={`text-base tabular-nums ${TONE[p.act].text}`}>{fmt(c.n)}{unit}</b> : <b className="text-hot">1계약 미만</b>}
                {!p.coin && Math.abs(c.raw - c.n) > 0.05 && <span className="ml-1 text-xs tabular-nums text-ink-2">({c.raw.toFixed(1)})</span>}
              </output>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Item({ p, mode, base, setBase }: { p: PlanItem; mode: Mode; base: Record<string, number>; setBase: (id: string, v: number) => void }) {
  const t = TONE[p.act], x = pos(p.mult), r = p.row;
  const code = p.futures.map((f) => f.name).filter(Boolean).join(", ");
  const moved = p.prev !== null && Math.abs(p.prev - p.mult) >= 0.05;
  return (
    <li className={`relative border-t px-4 py-3 first:border-t-0 hover:bg-raised sm:px-5 ${GRID}`}>
      <div className="flex items-baseline justify-between gap-3 lg:block">
        <Link href={`/chart?asset=${encodeURIComponent(p.day ? "IDX-NDX" : r.id)}`} className="font-semibold after:absolute after:inset-0">{p.name}</Link>
        {code && <span className="truncate text-xs text-ink-2 lg:block">{code}</span>}
      </div>
      <div className="hidden lg:block"><MiniRegime spark={r.spark} ribbon={r.ribbon} rule={r.rule} width={120} height={34} /></div>
      <div className="mt-1.5 lg:mt-0">
        <div className="flex items-center gap-3">
          <b className={`w-[72px] shrink-0 text-xl tabular-nums ${t.text}`}>×{p.mult.toFixed(2)}</b>
          <span className="relative block h-2 flex-1 rounded-full bg-line" aria-hidden>
            <span className={`absolute inset-y-0 rounded-full ${t.bar}`} style={{ left: `${Math.min(x, ONE)}%`, width: `${Math.max(1.5, Math.abs(x - ONE))}%` }} />
            <span className="absolute -inset-y-1 w-0.5 bg-ink-2" style={{ left: `${ONE}%` }} />
          </span>
        </div>
        <p className="mt-0.5 text-xs text-ink-2">{whyOf(p, mode)}{moved && <> · 지난주 <span className="tabular-nums">×{p.prev!.toFixed(2)}</span></>}</p>
      </div>
      <div className="mt-2 text-xs lg:mt-0">
        {p.day ? <span className="text-ink-2">데이는 줄일 때만</span>
          : mode === "atr" ? <span className="tabular-nums text-ink-2">{r.since}일째 이 판단</span>
          : r.rule && r.side !== null ? <><span className={`chip ${r.side === 1 ? "chip-good" : r.side === -1 ? "chip-hot" : "chip-mid"}`}>국면 {SIDE_WORD[String(r.side)]}</span><span className="ml-1.5 tabular-nums text-ink-2 lg:ml-0 lg:mt-0.5 lg:block">{r.since}일째</span></>
          : <span className="hidden text-ink-2 lg:inline">국면 규칙 없음</span>}
      </div>
      <div className="mt-2 lg:mt-0"><Contracts p={p} base={base} setBase={setBase} /></div>
    </li>
  );
}

export default function PlanPanel({ plan, mode, setMode, base, setBase, mineOnly, setMineOnly, us3, asOf }: {
  plan: PlanItem[]; mode: Mode; setMode: (m: Mode) => void; base: Record<string, number>; setBase: (id: string, v: number) => void;
  mineOnly: boolean; setMineOnly: (v: boolean) => void; us3: Overview["us3"]; asOf: string | null;
}) {
  const mine = plan.filter((p) => isMine(p, base));
  const shown = mineOnly && mine.length ? mine : plan;
  const tiny = mine.filter((p) => p.act === "cut" && p.futures.some((f) => base[f.id] > 0 && contracts(base[f.id], p.mult, p.coin).n === 0));
  const usBoth = ["S&P500", "나스닥100", "다우"].filter((n) => mine.some((p) => p.name === n)).length >= 2;
  return (
    <section className="panel overflow-hidden" aria-labelledby="plan">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 id="plan" className="text-[15px] font-semibold">평소 계약 수를 어떻게 정하나요?</h2>
          <div className="seg" role="group" aria-label="계약 수를 정하는 방식">
            <button type="button" aria-pressed={mode === "fixed"} onClick={() => setMode("fixed")}>늘 같은 계약 수</button>
            <button type="button" aria-pressed={mode === "atr"} onClick={() => setMode("atr")}>ATR·손절폭으로 계산</button>
          </div>
        </div>
        {mine.length > 0 && (
          <div className="seg" role="group" aria-label="보여 줄 종목">
            <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly(true)}>내 종목 {mine.length}</button>
            <button type="button" aria-pressed={!mineOnly} onClick={() => setMineOnly(false)}>전체 {plan.length}</button>
          </div>
        )}
        <p className="w-full max-w-[92ch] text-[13px] leading-relaxed text-ink-2">
          {mode === "fixed" ? <>많이 흔들리는 만큼 계약 수를 줄여, 하루에 흔들리는 금액을 평소와 비슷하게 맞춥니다.{asOf && ` ${asOf.slice(5).replace("-", "/")} 종가 기준이고, 한 주가 끝나면 바뀝니다.`} 국면은 곱하지 말고 참고만 하세요.</>
            : <>변동성은 이미 계약 수에 들어 있어 다시 곱하지 않습니다. 남는 것은 주가지수 스윙의 국면 비중뿐이고, 꼭 써야 하는 것은 아닙니다. 과거에 수익 대비 흔들림은 나아졌지만 최대 낙폭은 줄지 않았고, 규칙을 고를 때 쓰지 않은 시기에서는 효과가 작았습니다.</>}
          {!mine.length && <b className="font-medium text-ink"> 평소 계약 수를 넣으면 이번 주 계약 수가 나오고, 내 종목만 모아 볼 수 있습니다(이 브라우저에만 저장).</b>}
        </p>
      </div>
      {GROUPS.map(({ act, t, note }) => {
        const xs = shown.filter((p) => p.act === act);
        if (!xs.length) return null;
        const list = <ul>{xs.map((p) => <Item key={p.key} p={p} mode={mode} base={base} setBase={setBase} />)}</ul>;
        const head = <><span className={`text-sm font-bold ${TONE[act].text}`}>{t} <span className="tabular-nums">{xs.length}</span></span><span className="text-xs text-ink-2">{act === "keep" && !(mineOnly && mine.length) ? xs.map((p) => p.name).join(", ") : note}</span></>;
        // 평소대로인 종목은 할 일이 없으므로 전체 보기에서는 접어 둡니다.
        return act === "keep" && !(mineOnly && mine.length) && xs.length < shown.length ? (
          <details key={act} className="border-t"><summary className="bg-raised px-4 py-2.5 sm:px-5"><span className="inline-flex flex-wrap items-baseline gap-x-3">{head}</span></summary>{list}</details>
        ) : (
          <section key={act} aria-label={t} className="border-t"><h3 className="flex flex-wrap items-baseline gap-x-3 bg-raised px-4 py-2 sm:px-5">{head}</h3>{list}</section>
        );
      })}
      {(tiny.length > 0 || usBoth) && (
        <div className="space-y-1 border-t bg-hot-soft px-4 py-3 text-[13px] text-hot sm:px-5">
          {tiny.length > 0 && <p><b>{tiny.map((p) => p.name).join(", ")}</b>: 1계약보다 적게는 줄일 수 없습니다. 그대로 1계약을 하면 흔들리는 금액이 평소의 {tiny.map((p) => (1 / p.mult).toFixed(1)).join("·")}배입니다.</p>}
          {usBoth && us3 && <p>S&amp;P500·나스닥100·다우는 거의 함께 움직입니다. 셋을 같은 위험으로 하면 실제로는 {us3.eff.toFixed(1)}종목에 나눈 정도입니다.</p>}
        </div>
      )}
      <p className="border-t px-4 py-3 text-xs leading-relaxed text-ink-2 sm:px-5">방향을 말하는 배수가 아닙니다. 에너지·축산·통화·금리 스윙과 국내 데이는 검증을 통과하지 못해 배수가 없습니다. <Link href="/backtest#sizing" className="link">검증 결과</Link></p>
    </section>
  );
}
