// 한눈에 보기: 모든 종목의 계약 수 배수·국면·잔고 반영을 스크롤 없이 한 화면에.
import Link from "next/link";
import type { OverviewRow } from "@/lib/overview";
import type { Dir } from "@/lib/scaleup";
import { type Mode, type PlanItem, boardColumns, contracts } from "@/lib/plan";

const PILL = { cut: "bg-hot-soft text-hot", add: "bg-good-soft text-good", keep: "text-ink-2" } as const;

function Regime({ r }: { r: OverviewRow }) {
  if (r.side === null) return <span className="text-ink-2">–</span>;
  const w = r.side === 1 ? "유리" : r.side === -1 ? "과열" : "보통";
  const fresh = r.since <= 1 && r.prev !== null;
  // 규칙(주가지수)은 색으로, 참고만 하는 섹터는 회색 글자로
  return (
    <span className={r.rule ? (r.side === 1 ? "font-semibold text-good" : r.side === -1 ? "font-semibold text-hot" : "") : "text-ink-2"} title={`${r.since}일째${r.rule ? "" : ", 참고만"}`}>
      {w}{fresh && <span className="ml-1 rounded bg-accent-soft px-1 text-[11px] font-semibold text-accent">새로</span>}
    </span>
  );
}
function Bal({ r, dir }: { r: OverviewRow; dir: Dir }) {
  const b = r.bal?.[dir];
  if (!b?.usable || !b.lines.length || b.score === 0) return <span className="text-ink-2" aria-label="근거 없음">–</span>;
  return b.score > 0 ? <span className="font-semibold text-good">늘려도 됨</span> : <span className="font-semibold text-hot">미룸</span>;
}

export default function Board({ rows, plan, mode, setMode, base, dir }: { rows: OverviewRow[]; plan: PlanItem[]; mode: Mode; setMode: (m: Mode) => void; base: Record<string, number>; dir: Dir }) {
  const cols = boardColumns(rows, plan);
  return (
    <section className="panel p-3 sm:p-4" aria-label="한눈에 보기">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1">
        <p className="text-[13px] text-ink-2"><b className="text-ink">×0.62</b>면 평소 10계약을 6계약으로. <b className="text-ink">국면</b>은 추세를 따라가기 좋은 때인지, <b className="text-ink">잔고</b>는 번 돈을 잔고에 더해도 되는지입니다. 회색 국면은 참고만 하세요.</p>
        <div className="seg" role="group" aria-label="계약 수를 정하는 방식">
          <button type="button" aria-pressed={mode === "fixed"} onClick={() => setMode("fixed")}>늘 같은 계약 수</button>
          <button type="button" aria-pressed={mode === "atr"} onClick={() => setMode("atr")}>ATR·손절폭으로 계산</button>
        </div>
      </div>
      <div className="grid gap-x-6 gap-y-4 lg:grid-cols-3">
        {cols.map((c) => (
          <table key={c.t} className="w-full table-fixed self-start text-[13px]">
            <colgroup><col /><col className="w-[104px]" /><col className="w-[78px]" />{c.bal && <col className="w-[66px]" />}</colgroup>
            <thead><tr className="text-xs text-ink-2"><th scope="col" className="px-1 pb-1.5 text-left text-sm font-bold text-ink">{c.t}</th><th scope="col" className="pb-1.5 text-left font-normal">계약 수</th><th scope="col" className="pb-1.5 text-left font-normal">국면</th>{c.bal && <th scope="col" className="pb-1.5 text-left font-normal">잔고</th>}</tr></thead>
            <tbody>
              {c.items.map(({ key, name, r, p, day }) => {
                const f = p?.futures.find((x) => base[x.id] > 0), n = f && p ? contracts(base[f.id], p.mult, p.coin).n : null;
                return (
                  <tr key={key} className="border-t hover:bg-raised">
                    <th scope="row" className="truncate px-1 py-[5px] text-left font-medium"><Link className="block truncate hover:text-accent" href={`/chart?asset=${encodeURIComponent(r.id)}`}>{name}</Link></th>
                    <td className="py-[5px] tabular-nums">
                      {p ? <span className={`inline-block min-w-[46px] rounded px-1.5 text-center font-semibold ${PILL[p.act]}`}>{p.act === "keep" ? "그대로" : `×${p.mult.toFixed(2)}`}</span> : <span className="px-1.5 text-ink-2">{mode === "atr" ? "그대로" : "–"}</span>}
                      {n !== null && p!.act !== "keep" && <span className="ml-1.5 text-xs text-ink-2">{n > 0 ? `${n}${p!.coin ? "" : "계약"}` : "1 미만"}</span>}
                    </td>
                    <td className="truncate py-[5px]">{day ? <span className="text-ink-2">–</span> : <Regime r={r} />}</td>
                    {c.bal && <td className="truncate py-[5px]">{day ? <span className="text-ink-2">–</span> : <Bal r={r} dir={dir} />}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}
      </div>
    </section>
  );
}
