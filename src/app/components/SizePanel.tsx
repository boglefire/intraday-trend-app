// 변동성에 맞춘 비중: 검증을 통과한 섹터만, 작은 것부터. 가운데 눈금이 1(평소)입니다.
import Link from "next/link";
import type { Overview, OverviewRow } from "@/lib/overview";
import { tinyName } from "@/lib/labels";

const pos = (w: number) => ((Math.log2(Math.min(2, Math.max(0.25, w))) + 2) / 3) * 100; // 0.25~2배를 로그 눈금으로
const ONE = pos(1);

export function SizeBar({ w }: { w: number }) {
  const p = pos(w);
  return (
    <span className="relative block h-2 rounded-full bg-line" aria-hidden>
      <span className={`absolute inset-y-0 rounded-full ${w < 1 ? "bg-hot" : "bg-good"}`} style={{ left: `${Math.min(p, ONE)}%`, width: `${Math.max(1.5, Math.abs(p - ONE))}%` }} />
      <span className="absolute -inset-y-1 w-0.5 bg-ink-2" style={{ left: `${ONE}%` }} />
    </span>
  );
}

function Item({ href, name, w }: { href: string; name: string; w: number }) {
  return (
    <li>
      <Link href={href} className="grid min-h-8 grid-cols-[minmax(84px,1fr)_minmax(80px,1.3fr)_44px] items-center gap-3 text-[13px] hover:text-accent">
        <span className="truncate font-medium">{name}</span><SizeBar w={w} /><span className="text-right font-semibold tabular-nums">×{w.toFixed(2)}</span>
      </Link>
    </li>
  );
}

// 업비트와 Binance의 같은 코인을 구별합니다.
const nameOf = (r: OverviewRow) => (r.id.startsWith("KRW-") ? `${tinyName(r.label)} (업비트)` : tinyName(r.label));

export default function SizePanel({ rows, dayUs, us3 }: { rows: OverviewRow[]; dayUs: Overview["dayUs"]; us3: Overview["us3"] }) {
  const xs = rows.filter((r) => r.size);
  if (!xs.length) return null;
  const sectors = ["주가지수", "코인", "금속", "농산"].filter((s) => xs.some((r) => r.sector === s)).map((s) => ({ s, rows: xs.filter((r) => r.sector === s).sort((a, b) => a.size!.w - b.size!.w) }))
    .map((x) => ({ ...x, far: x.rows.filter((r) => Math.abs(r.size!.w - 1) >= 0.1), near: x.rows.filter((r) => Math.abs(r.size!.w - 1) < 0.1) }));
  const calm = sectors.filter((x) => !x.far.length);
  const low = xs.filter((r) => r.size!.w < 0.8).sort((a, b) => a.size!.w - b.size!.w);
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="size">
      <h2 id="size" className="text-base font-semibold">이번 주 변동성 비중</h2>
      <p className="mt-0.5 max-w-[90ch] text-[13px] text-ink-2">
        {low.length ? `${xs.length}종 가운데 ${low.length}종이 평소보다 20% 넘게 줄일 만큼 흔들립니다. 가장 크게 줄이는 곳은 ${nameOf(low[0])}(×${low[0].size!.w.toFixed(2)})입니다.` : "평소보다 크게 줄일 만큼 흔들리는 종목이 없습니다."} 계약 수에 곱해 쓰고, 매주 마지막 거래일에 바뀝니다.
      </p>
      <div className="mt-4 grid gap-x-10 gap-y-5 md:grid-cols-2">
        {sectors.filter((x) => x.far.length).map(({ s, far, near }) => (
          <div key={s}>
            <h3 className="mb-1 flex items-baseline justify-between text-[13px] font-medium text-ink-2"><span>{s}{s === "농산" && " (줄일 때만)"}</span><span className="text-xs font-normal">세로선이 평소(×1)</span></h3>
            <ul>{far.map((r) => <Item key={r.id} href={`/chart?asset=${encodeURIComponent(r.id)}`} name={nameOf(r)} w={r.size!.w} />)}
              {s === "주가지수" && dayUs && <Item href="/chart?asset=IDX-NDX" name="나스닥100 데이 (줄일 때만)" w={dayUs.w} />}</ul>
            {near.length > 0 && <p className="mt-1.5 text-[13px] text-ink-2">평소와 비슷: {near.map((r) => nameOf(r)).join(", ")}</p>}
          </div>
        ))}
      </div>
      {calm.length > 0 && <p className="mt-3 text-[13px] text-ink-2">{calm.map((x) => x.s).join("·")}은 모두 평소와 비슷합니다.</p>}
      <p className="mt-4 border-t pt-3 text-[13px] leading-relaxed text-ink-2">
        <b className="text-ink">이미 ATR로 계약 수를 정하고 있다면 다시 곱하지 마세요.</b> 같은 일을 두 번 하게 됩니다.
        {us3 && ` S&P500·나스닥100·다우를 함께 하면 실제로는 ${us3.eff.toFixed(1)}종목에 나눈 정도라, 셋을 더한 위험을 따로 봐야 합니다.`}{" "}
        <Link href="/backtest#sizing" className="link">검증 결과</Link>
      </p>
    </section>
  );
}
