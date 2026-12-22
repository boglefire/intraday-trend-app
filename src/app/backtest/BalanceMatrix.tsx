// 잔고 반영 판정을 한눈에: 가로는 규칙을 쓸 만한 섹터·방향, 세로는 손익 곡선과 시장의 상태.
// 칸은 그 상태가 높을 때(상위 1/3) 그 뒤가 어땠는지입니다. 초록 = 나았음, 주황 = 덜 좋았음.
import { signed } from "@/lib/labels";
import { SCALE_STATES, SCALE_STATE_LABEL, STAGE7 } from "@/lib/scaleup";

const OUT = { F20: "20일 손익", F60: "60일 손익", DD60: "60일 낙폭" } as const;

export default function BalanceMatrix() {
  const cols = (STAGE7.usable ?? []).filter((u) => u.kind === "스윙");
  const vs = STAGE7.verdicts ?? [];
  const rows = SCALE_STATES.filter((s) => vs.some((v) => v.state === s && cols.some((c) => c.group === v.group && c.dir === v.dir)));
  return (
    <div className="scroll-x rounded-lg border">
      <table className="tbl min-w-[760px]">
        <thead><tr><th scope="col" className="text-left">이 값이 높을 때</th>{cols.map((c) => <th key={c.group + c.dir} scope="col" className="text-left">{c.group}<span className="block text-xs font-normal">{c.dir === "양방향" ? "매수·매도" : `${c.dir}만`}</span></th>)}</tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s} className="border-t">
              <th scope="row" className="whitespace-nowrap !bg-transparent text-left !text-ink">{SCALE_STATE_LABEL[s]}</th>
              {cols.map((c) => {
                const xs = vs.filter((v) => v.state === s && v.group === c.group && v.dir === c.dir);
                return (
                  <td key={c.group + c.dir} className="p-2 align-top">
                    <div className="flex flex-wrap gap-1">
                      {xs.length ? xs.map((v) => (
                        <span key={v.out} className={`chip ${v.diff > 0 ? "chip-good" : "chip-hot"}`} title={`하위 ${signed(v.low, 2)} · 가운데 ${signed(v.mid, 2)} · 상위 ${signed(v.high, 2)} (네 시기 중 ${v.same}번 같은 방향)`}>
                          {OUT[v.out]} {v.out === "DD60" ? (v.diff > 0 ? "얕음" : "깊음") : v.diff > 0 ? "높음" : "낮음"}
                        </span>
                      )) : <span className="text-ink-2">–</span>}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
