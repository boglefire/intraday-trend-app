"use client";
// 첫 화면 '오늘 판단': 질문 세 개를 차례로 답합니다. 이번 주 계약 수, 주가지수 추세 국면, 번 돈을 잔고에 더해도 되는지. 전 종목 표와 읽는 법은 접어 둡니다.
import Link from "next/link";
import { useMemo, useState } from "react";
import { useOverview, useStored } from "@/lib/clientData";
import type { OverviewError, OverviewRow } from "@/lib/overview";
import type { Dir } from "@/lib/scaleup";
import { ACCOUNTS, readAccount } from "@/lib/accounts";
import { FROM_FUTURE, KEY_LABEL, SECTOR_ORDER, byMarket, futureName, pctText, shortName, tinyName, toneOf } from "@/lib/labels";
import { type Mode, buildPlan, headline, isContracts, isMine, isMode } from "@/lib/plan";
import MiniRegime from "./components/MiniRegime";
import RegimeMap from "./components/RegimeMap";
import Sizing from "./components/Sizing";
import { BalanceChip, DayText, SIDE_WORD, SizeText, SwingChip, Track } from "./components/Chips";

const DIRS: Dir[] = ["양방향", "매수", "매도"];
const DIR_LABEL: Record<Dir, string> = { 양방향: "양쪽 모두", 매수: "매수만", 매도: "매도만" };
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isDir = (v: unknown): v is Dir => DIRS.includes(v as Dir);
const isWeights = (v: unknown): v is Record<string, number> => !!v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => typeof x === "number");
const FILTERS = ["전체", "주가지수", "과열", "유리", "바뀜"] as const;
type Filter = (typeof FILTERS)[number];
const chartHref = (id: string) => `/chart?asset=${encodeURIComponent(id)}`;
// 같은 지수로 판단하는 종목(코스피200·미니코스피200)은 판단이 똑같으므로 한 번만 셉니다.
export const onePerIndex = (rows: OverviewRow[]) => byMarket(rows).map((g) => g[0]);
const kst = (iso: string) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

function Regime({ rows, mode }: { rows: OverviewRow[]; mode: Mode }) {
  const moved = rows.filter((r) => r.prev !== null && r.since <= 5).sort((a, b) => a.since - b.since);
  return (
    <section className="panel flex flex-col p-4 sm:p-5" aria-labelledby="map">
      <h2 id="map" className="text-lg font-semibold">주가지수 추세 국면</h2>
      <p className="mb-3 mt-1 text-sm text-ink-2">추세를 따라가는 스윙이 앞으로 20일쯤 유리한지 봅니다. {mode === "fixed" ? "계약 수 조절보다 덜 믿을 만하니 참고만 하세요." : "위의 계약 수는 이 국면으로 정했습니다."}</p>
      <RegimeMap rows={rows} />
      {moved.length > 0 && <p className="mt-3 text-sm"><span className="text-ink-2">최근 5거래일에 바뀐 종목: </span>{moved.map((r) => `${tinyName(r.label)}(${SIDE_WORD[String(r.prev)]}에서 ${SIDE_WORD[String(r.side)]})`).join(", ")}</p>}
    </section>
  );
}

function Balance({ rows, usable, dir, setDir }: { rows: OverviewRow[]; usable: { group: string; dir: Dir }[]; dir: Dir; setDir: (d: Dir) => void }) {
  const [weights, setWeights] = useStored<Record<string, number>>("balanceWeights:v1", {}, isWeights);
  const tradable = rows.filter((r) => !r.twin);
  const pick = (f: (s: number) => boolean) => onePerIndex(tradable).filter((r) => { const b = r.bal?.[dir]; return b?.usable && b.lines.length > 0 && f(b.score); });
  const good = pick((s) => s > 0), bad = pick((s) => s < 0);
  const items = tradable.map((r) => ({ id: r.id, group: r.group, bal: r.bal?.[dir] ?? null }));
  const groups = usable.filter((u) => u.dir === dir).map((u) => u.group);
  const V = {
    good: { t: "더해도 됨", c: "text-good" }, bad: { t: "미루기", c: "text-hot" }, mixed: { t: "뚜렷하지 않음", c: "" },
    norule: { t: "평소대로", c: "text-ink-2" }, none: { t: "", c: "" },
  } as const;
  const accounts = ACCOUNTS.map((a) => ({ a, x: readAccount(a, items, weights) })).filter(({ x }) => x.verdict !== "none");
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="balance">
      <h2 id="balance" className="text-lg font-semibold">번 돈을 잔고에 더해도 되나</h2>
      <p className="mt-1 text-sm text-ink-2">계좌에 쌓인 수익을 매매 기준 잔고에 지금 더할지 봅니다. 내 스윙 시스템의 방향을 고르세요.</p>
      <div className="seg mt-3" role="group" aria-label="내 스윙 시스템의 방향">
        {DIRS.map((d) => <button key={d} type="button" aria-pressed={dir === d} onClick={() => setDir(d)}>{DIR_LABEL[d]}</button>)}
      </div>
      {good.length + bad.length ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {([["더해도 됨", good, "text-good"], ["미루기", bad, "text-hot"]] as const).map(([t, xs, c]) => xs.length > 0 && (
            <div key={t}>
              <h3 className={`text-sm font-semibold ${c}`}>{t} <span className="tabular-nums">{xs.length}</span></h3>
              <p className="mt-1 text-sm leading-7">{xs.map((r, i) => <span key={r.id}>{i > 0 && ", "}<Link href={chartHref(r.id)} className="inline-block hover:text-accent hover:underline">{tinyName(r.label)}</Link></span>)}</p>
            </div>
          ))}
        </div>
      ) : <p className="mt-4 text-sm">{groups.length ? "지금은 더하거나 미룰 이유가 뚜렷한 종목이 없습니다. 평소대로 하세요." : "이 방향에서는 효과가 확인된 기준이 없습니다. 평소대로 하세요."}</p>}
      <p className="mt-3 text-[13px] text-ink-2">{groups.length > 0 && `${groups.join(", ")}만 봅니다. `}효과가 작아 참고로만 쓰세요.</p>
      {accounts.length > 0 && (
        <dl className="mt-4 grid gap-2 sm:grid-cols-3">
          {accounts.map(({ a, x }) => <div key={a} title={`규칙 있는 비중 ${Math.round(x.cover * 100)}%`}><dt className="text-[13px] text-ink-2">{a} 계좌</dt><dd className={`text-sm font-semibold ${V[x.verdict].c}`}>{V[x.verdict].t}</dd></div>)}
        </dl>
      )}
      <details className="mt-3 text-[13px]">
        <summary className="link w-fit py-1">계좌별로 보려면 종목 비중 넣기</summary>
        <p className="mt-2 text-ink-2">종목 판단을 비중으로 평균합니다. 이 브라우저에만 저장됩니다.</p>
        <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-3">
          {ACCOUNTS.map((a) => (
            <fieldset key={a}>
              <legend className="mb-1 font-semibold">{a}</legend>
              {tradable.filter((r) => r.group === a).map((r) => (
                <label key={r.id} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="truncate">{r.trade ? `${r.trade} ${tinyName(r.label)}` : shortName(r.label)}</span>
                  <input type="number" min={0} step="any" inputMode="decimal" placeholder="0" value={weights[r.id] ?? ""} className="field w-20 text-right tabular-nums"
                    onChange={(e) => { const v = parseFloat(e.target.value); const n = { ...weights }; if (v > 0) n[r.id] = v; else delete n[r.id]; setWeights(n); }} />
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      </details>
    </section>
  );
}

const GRID = "lg:grid lg:grid-cols-[minmax(150px,1.3fr)_150px_minmax(150px,1fr)_116px_104px_minmax(180px,1.4fr)_64px] lg:items-center lg:gap-x-5";

function Row({ g, dir, ndx }: { g: OverviewRow[]; dir: Dir; ndx: number | null | undefined }) {
  const r = g[0];
  const day = r.dayHint ? ndx : r.day;
  // 묶인 선물끼리 데이 판단이 다르면(코스피200과 미니) 각각 적습니다.
  const split = !r.dayHint && g.some((x) => x.day !== r.day);
  const from = r.dayHint ? "나스닥100 지수" : r.judge && r.day !== null ? "선물 기준" : null;
  const dayCell = split ? g.map((x) => <span key={x.id} className="block"><span className="text-xs text-ink-2">{futureName(x.label)} </span><DayText v={x.day} /></span>)
    : <><DayText v={day} />{from && <span className="block text-xs text-ink-2">{from}</span>}</>;
  return (
    <li className={`relative border-t px-4 py-3 hover:bg-raised ${GRID}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={chartHref(r.id)} className="text-sm font-semibold after:absolute after:inset-0">{r.judge ?? shortName(r.label)}</Link>
          <div className="text-xs tabular-nums text-ink-2">{r.date.slice(5).replace("-", "/")} 종가 {r.close.toLocaleString("ko-KR", { maximumSignificantDigits: 7 })}</div>
          {(r.judge || r.trade) && <div className="text-xs text-ink-2">매매 종목 <span className="font-medium text-ink">{r.trade ?? g.map((x) => futureName(x.label)).join(", ")}</span></div>}
        </div>
        <span className={`shrink-0 whitespace-nowrap text-sm tabular-nums lg:hidden ${toneOf(r.chg20)}`}>{pctText(r.chg20)}<span className="ml-1 text-xs text-ink-2">20일</span></span>
      </div>
      <div className="mt-2 lg:mt-0"><MiniRegime spark={r.spark} ribbon={r.ribbon} rule={r.rule} width={600} /></div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 lg:mt-0">
        <SwingChip side={r.side} rule={r.rule} wait={r.pct.length > 0 && r.pct.every((p) => p.r === null)} />
        {r.side !== null && <span className="text-xs tabular-nums text-ink-2">{r.since}일째</span>}
        <SizeText size={r.size} />
        <span className="whitespace-nowrap lg:hidden"><span className="text-[13px] text-ink-2">잔고 </span><BalanceChip b={r.bal?.[dir]} /></span>
        {day !== null && day !== undefined && <span className="lg:hidden"><span className="text-xs text-ink-2">데이{from ? `(${from})` : ""} </span>{split ? g.map((x) => <span key={x.id} className="mr-2"><span className="text-xs text-ink-2">{futureName(x.label)} </span><DayText v={x.day} /></span>) : <DayText v={day} />}</span>}
      </div>
      <div className="hidden lg:block"><BalanceChip b={r.bal?.[dir]} /></div>
      <div className="hidden lg:block">{dayCell}</div>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 lg:mt-0">
        {r.pct.map((p) => (
          <div key={p.key} className="grid grid-cols-[1fr_auto] gap-x-2 text-xs" title={`최근 250거래일 백분위 ${p.r === null ? "–" : Math.round(p.r * 100)}`}>
            <span className={p.main ? "font-semibold" : "text-ink-2"}>{KEY_LABEL[p.key]}{r.judge && FROM_FUTURE.includes(p.key) && <span className="font-normal text-ink-2"> (선물)</span>}</span><span className="tabular-nums text-ink-2">{p.r === null ? "–" : Math.round(p.r * 100)}</span>
            <span className="col-span-2 mt-0.5"><Track r={p.r} strong={p.main} /></span>
          </div>
        ))}
      </div>
      <div className={`hidden text-right text-sm tabular-nums lg:block ${toneOf(r.chg20)}`}>{pctText(r.chg20)}</div>
    </li>
  );
}

const SECTOR_NOTE: Record<string, string> = {
  주가지수: "추세 국면을 참고할 만합니다. 값은 모두 지수이고, (선물) 표시가 있는 지표만 선물 값입니다.",
  금속: "추세 국면은 효과가 확인되지 않았습니다.", 축산: "추세 국면은 효과가 확인되지 않았습니다.", 코인: "추세 국면은 효과가 확인되지 않았습니다.",
};

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-t">
      <summary className="flex min-h-12 items-center justify-between gap-3 font-semibold hover:text-accent">{title}<svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0 text-ink-2 transition-transform group-open:rotate-180" aria-hidden><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></summary>
      <div className="pb-6 pt-2">{children}</div>
    </details>
  );
}

function Loading() {
  return (
    <div className="grid gap-4 md:grid-cols-2" role="status" aria-label="불러오는 중">
      <div className="skeleton h-[640px]" /><div className="skeleton h-[420px]" />
    </div>
  );
}

export default function Today() {
  const { data, error, busy, reload } = useOverview();
  const [filter, setFilter] = useState<Filter>("전체");
  const [q, setQ] = useState("");
  const [dir, setDir] = useStored<Dir>("balanceDir:v1", "양방향", isDir);
  const rows = useMemo(() => data?.rows ?? [], [data]);
  const rule = onePerIndex(rows.filter((r) => r.rule && r.side !== null && !r.twin));
  const ndx = rows.find((r) => r.id === "IDX-NDX")?.day;
  const text = q.trim().toLowerCase();
  const show = (r: OverviewRow) =>
    (!text || `${r.label} ${r.id} ${r.sector ?? ""} ${r.judge ?? ""} ${r.trade ?? ""}`.toLowerCase().includes(text)) &&
    (filter === "전체" || (filter === "주가지수" ? r.sector === "주가지수" : filter === "과열" ? r.side === -1 : filter === "유리" ? r.side === 1 : r.side !== null && r.since <= 5 && r.prev !== null));
  const sectors = SECTOR_ORDER.map((s) => ({ s, rows: byMarket(rows.filter((r) => r.sector === s && !r.twin)).filter((g) => g.some(show)) })).filter((g) => g.rows.length);
  const errors: OverviewError[] = data?.errors ?? [];
  const [mode, setMode] = useStored<Mode>("sizingMode:v1", "fixed", isMode);
  const [base, setBases] = useStored<Record<string, number>>("myContracts:v1", {}, isContracts);
  const [mineOnly, setMineOnly] = useStored<boolean>("planMine:v1", false, isBool);
  const plan = useMemo(() => buildPlan(rows, data?.dayUs ?? null, mode), [rows, data, mode]);
  const mine = plan.filter((p) => isMine(p, base));
  const h = headline(mine.length ? mine : plan, mode, mine.length > 0);
  const setBase = (id: string, v: number) => { const n = { ...base }; if (v > 0) n[id] = v; else delete n[id]; setBases(n); };

  return (
    <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{data ? h.big : "이번 주 계약 수"}</h1>
          <p className="mt-1 text-ink-2">{data ? h.small : "모든 종목의 마지막 거래일을 읽고 있습니다."}</p>
        </div>
        <div>
          <button type="button" className="btn" onClick={reload} disabled={busy} title={data ? `${kst(data.generatedAt)}에 계산. 끝난 거래일까지만 씁니다.` : undefined}>{busy ? "받는 중…" : "새로 고침"}</button>
        </div>
      </div>
      {error && <p role="alert" className="panel border-hot-line bg-hot-soft p-3 text-sm text-hot">현황을 받지 못했습니다: {error}. 잠시 뒤 새로 고침을 눌러 주세요.</p>}
      {!data ? (error ? null : <Loading />) : (
        <>
          <Sizing plan={plan} mode={mode} setMode={setMode} base={base} setBase={setBase} mineOnly={mineOnly} setMineOnly={setMineOnly} us3={data.us3} asOf={plan.find((p) => !p.coin && p.row.size)?.row.size?.asOf ?? null}>
            <Regime rows={rule} mode={mode} />
          </Sizing>
          <div className="my-10">
            <Balance rows={rows} usable={data.usable} dir={dir} setDir={setDir} />
          </div>

          <Fold title="전 종목 자세히 보기">
          <section className="space-y-3" aria-label="전 종목">
            <div className="flex flex-wrap items-center justify-end gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="종목이나 섹터 찾기" aria-label="종목이나 섹터 찾기" className="field w-44" />
                <div className="seg" role="group" aria-label="판단으로 거르기">
                  {FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
                </div>
              </div>
            </div>
            <div className="panel overflow-hidden">
              <div className={`hidden bg-raised px-4 py-2 text-xs text-ink-2 ${GRID}`}>
                <span>종목</span><span>최근 90거래일</span><span>추세 국면과 계약 수</span><span>잔고에 더하기</span><span>데이 움직임</span><span>지표 위치(0~100)</span><span className="text-right">20일</span>
              </div>
              {sectors.map(({ s, rows: xs }, i) => (
                <section key={s} aria-label={s}>
                  <h3 className={`flex flex-wrap items-baseline gap-x-3 px-4 pb-2 pt-4 text-sm font-bold ${i ? "border-t" : ""}`}>{s}<span className="text-xs font-normal text-ink-2">{SECTOR_NOTE[s] ?? "추세 국면을 가르는 지표가 없습니다."}</span></h3>
                  <ul>{xs.map((g) => <Row key={g[0].id} g={g} dir={dir} ndx={ndx} />)}</ul>
                </section>
              ))}
              {!sectors.length && <p className="p-8 text-center text-sm text-ink-2">조건에 맞는 종목이 없습니다. <button type="button" className="link" onClick={() => { setFilter("전체"); setQ(""); }}>조건 지우기</button></p>}
            </div>
            {errors.length > 0 && (
              <details className="panel p-4 text-sm">
                <summary className="font-semibold">판단하지 못한 종목 {errors.length}개</summary>
                <ul className="mt-2 space-y-1 text-[13px] text-ink-2">{errors.map((e) => <li key={e.id}><b className="font-medium text-ink">{shortName(e.label)}</b>: {e.error}</li>)}</ul>
              </details>
            )}
          </section>
          </Fold>
          <Fold title="읽는 법과 한계">
            <dl className="grid gap-x-10 gap-y-5 text-sm leading-relaxed text-ink-2 md:grid-cols-2 [&_dt]:font-semibold [&_dt]:text-ink">
              <div><dt>계약 수</dt><dd>지난 1년의 보통 변동성을 지금 변동성으로 나눈 만큼 조절합니다. 과거에 낙폭이 줄어든 주가지수, 금속, 코인에만 쓰고, 농산과 나스닥100 데이는 줄일 때만 씁니다. 이미 ATR이나 손절폭으로 계약 수를 정한다면 다시 줄이지 마세요.</dd></div>
              <div><dt>추세 국면</dt><dd>ADX가 최근 250거래일의 상위 1/3이면 과열, 하위 1/3이면 유리입니다. 가운데면 효율비로 가릅니다. 추세가 이미 강할 때는 그 뒤 20일의 추세 추종 손익이 낮았습니다.</dd></div>
              <div><dt>둘이 엇갈릴 때</dt><dd>&lsquo;줄이기&rsquo;인데 국면은 &lsquo;유리&rsquo;일 수 있습니다. 하나는 얼마나 크게 흔들리는지, 하나는 추세를 따라가기 좋은지입니다. 계약 수를 먼저 따르고 국면은 곱하지 마세요. 둘을 곱하면 최대 낙폭이 14% 더 컸습니다.</dd></div>
              <div><dt>잔고에 더하기</dt><dd>일봉으로 흉내 낸 5일 채널 돌파 손익 곡선의 지금 상태로 봅니다. 실제 시스템의 곡선과 다를 수 있습니다.</dd></div>
              <div><dt>가격</dt><dd>주가지수 선물은 월물 교체 때의 가격 차이를 빼려고 지수로 판단합니다. 주문 가격은 선물 호가로 보세요. 원유, 금, 구리, 은은 원래 크기 선물로 봅니다. 주가지수가 아닌 선물의 20일 등락률에는 월물 교체 차이(보통 1~2%p)가 섞일 수 있습니다.</dd></div>
              <div><dt>데이 움직임</dt><dd>다음 1주일쯤 하루 움직임이 커질지 잦아들지입니다. 커질 때는 추세일과 휩쏘가 함께 늘어납니다. 미국 선물은 나스닥100 지수로 봅니다.</dd></div>
              <div><dt>보는 때</dt><dd>1주일에 한 번이면 됩니다. 과거 통계이며 매매 권유가 아닙니다.</dd></div>
            </dl>
          </Fold>
        </>
      )}
    </main>
  );
}
