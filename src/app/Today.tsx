"use client";
// 첫 화면 '오늘 판단': 모든 종목의 배수·국면·잔고를 한 화면 표로. 계산기·지도·잔고·전 종목 표는 접어 두고 필요할 때 펼치게 보여 줍니다.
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
import Board from "./components/Board";
import PlanPanel from "./components/PlanPanel";
import { BalanceChip, DayText, SIDE_WORD, SizeText, SwingChip, Track } from "./components/Chips";

const DIRS: Dir[] = ["양방향", "매수", "매도"];
const DIR_LABEL: Record<Dir, string> = { 양방향: "매수·매도 모두", 매수: "매수만", 매도: "매도만" };
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
const isDir = (v: unknown): v is Dir => DIRS.includes(v as Dir);
const isWeights = (v: unknown): v is Record<string, number> => !!v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every((x) => typeof x === "number");
const FILTERS = ["전체", "규칙", "과열", "유리", "바뀜"] as const;
type Filter = (typeof FILTERS)[number];
const chartHref = (id: string) => `/chart?asset=${encodeURIComponent(id)}`;
// 같은 지수로 판단하는 종목(코스피200·미니코스피200)은 판단이 똑같으므로 한 번만 셉니다.
export const onePerIndex = (rows: OverviewRow[]) => byMarket(rows).map((g) => g[0]);
const names = (rows: OverviewRow[]) => rows.map((r) => tinyName(r.label)).join(", ");
const num = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(2)}`;
const kst = (iso: string) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

function Changes({ rows }: { rows: OverviewRow[] }) {
  const xs = onePerIndex(rows).filter((r) => r.side !== null && r.prev !== null && r.since <= 5 && !r.twin).sort((a, b) => Number(b.rule) - Number(a.rule) || a.since - b.since).slice(0, 8);
  return (
    <section className="panel flex flex-col p-4 sm:p-5" aria-labelledby="changes">
      <h2 id="changes" className="text-base font-semibold">최근 5거래일에 바뀐 판단</h2>
      {xs.length ? (
        <ul className="mt-2 divide-y">
          {xs.map((r) => (
            <li key={r.id}>
              <Link href={chartHref(r.id)} className="flex min-h-10 items-center justify-between gap-3 py-1.5 hover:text-accent">
                <span className="truncate text-sm font-medium">{tinyName(r.label)}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[13px]">
                  <span className="text-ink-2">{SIDE_WORD[String(r.prev)]} →</span>
                  <SwingChip side={r.side} rule={r.rule} />
                  <span className="w-10 text-right tabular-nums text-ink-2">{r.since}일째</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-ink-2">바뀐 종목이 없습니다. 지난 판단을 그대로 이어 가면 됩니다.</p>}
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
    good: { t: "늘려 반영하기 좋은 쪽", c: "text-good" }, bad: { t: "늘려 반영은 미룰 쪽", c: "text-hot" }, mixed: { t: "뚜렷하지 않음", c: "" },
    norule: { t: "쓸 만한 규칙 없음, 평소대로", c: "text-ink-2" }, none: { t: "비중을 넣으면 나옵니다", c: "text-ink-2" },
  } as const;
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="balance">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="balance" className="text-base font-semibold">잔고를 늘려 반영할 때인가</h2>
          <p className="mt-0.5 text-[13px] text-ink-2">종목마다 흉내 낸 스윙 손익 곡선의 지금 상태로 봅니다. 위의 스윙 판단과 묻는 것이 달라 서로 엇갈릴 수 있습니다(스윙은 다음 매매의 비중, 여기는 번 돈을 잔고에 더할지). 이 방향에서 규칙이 있는 섹터: {groups.join(", ") || "없음"}</p>
        </div>
        <div className="seg" role="group" aria-label="내 스윙 시스템의 방향">
          {DIRS.map((d) => <button key={d} type="button" aria-pressed={dir === d} onClick={() => setDir(d)}>{DIR_LABEL[d]}</button>)}
        </div>
      </div>
      <div className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-2">
        {([["늘려 반영하기 좋은 쪽", good, "chip-good"], ["늘려 반영은 미룰 쪽", bad, "chip-hot"]] as const).map(([t, xs, c]) => (
          <div key={t}>
            <h3 className="text-[13px] font-medium text-ink-2">{t} <span className="tabular-nums">{xs.length}</span></h3>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {xs.length ? xs.map((r) => <Link key={r.id} href={chartHref(r.id)} className={`chip ${c}`}>{tinyName(r.label)}</Link>) : <span className="text-sm text-ink-2">없음</span>}
            </div>
          </div>
        ))}
      </div>
      <dl className="mt-4 grid border-t pt-3 sm:grid-cols-3 sm:gap-6">
        {ACCOUNTS.map((a) => {
          const x = readAccount(a, items, weights);
          return (
            <div key={a} className="flex items-baseline justify-between gap-2 py-1 sm:block">
              <dt className="text-[13px] text-ink-2">{a} 계좌</dt>
              <dd className={`text-sm font-semibold ${V[x.verdict].c}`}>{V[x.verdict].t}
                {x.verdict !== "none" && x.verdict !== "norule" && <span className="block text-xs font-normal text-ink-2">점수 {x.score >= 0 ? "+" : "−"}{Math.abs(x.score).toFixed(2)}, 규칙 있는 비중 {Math.round(x.cover * 100)}%</span>}
              </dd>
            </div>
          );
        })}
      </dl>
      <details className="mt-3 text-[13px]">
        <summary className="link w-fit">종목 비중 넣기</summary>
        <p className="mt-2 text-ink-2">이 브라우저에만 저장합니다. 계좌 판단은 종목 판단(+1·0·−1)을 비중으로 평균한 값이고, 검증한 것은 섹터별 규칙입니다.</p>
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
          <div className="text-xs tabular-nums text-ink-2">{r.date.slice(5).replace("-", "/")} · {r.close.toLocaleString("ko-KR", { maximumSignificantDigits: 7 })}</div>
          {(r.judge || r.trade) && <div className="text-xs text-ink-2">매매 종목 <span className="font-medium text-ink">{r.trade ?? g.map((x) => futureName(x.label)).join(", ")}</span></div>}
        </div>
        <span className={`shrink-0 whitespace-nowrap text-sm tabular-nums lg:hidden ${toneOf(r.chg20)}`}>{pctText(r.chg20)}<span className="ml-1 text-xs text-ink-2">20일</span></span>
      </div>
      <div className="mt-2 lg:mt-0"><MiniRegime spark={r.spark} ribbon={r.ribbon} rule={r.rule} width={600} /></div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 lg:mt-0">
        <SwingChip side={r.side} rule={r.rule} wait={r.pct.length > 0 && r.pct.every((p) => p.r === null)} />
        {r.side !== null && <span className="text-xs tabular-nums text-ink-2">{r.since}일째</span>}
        <SizeText size={r.size} />
        <span className="whitespace-nowrap lg:hidden"><span className="text-xs text-ink-2">잔고 </span><BalanceChip b={r.bal?.[dir]} /></span>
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
  주가지수: "규칙입니다. 이름·종가·등락률·판단이 모두 지수 값이고, 매매하는 선물은 이름 아래에 적었습니다. (선물) 표시가 있는 지표만 선물 값입니다.", 금속: "차이는 있었지만 비중 규칙으로는 나아지지 않아 참고만 합니다.", 축산: "처음 보는 시기에서 버티지 못해 참고만 합니다.", 코인: "2020년 뒤 규칙으로 나아지지 않아 참고만 합니다.",
};

function Fold({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="panel flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 group-open:mb-3 sm:px-5"><span><span className="font-semibold">{title}</span> <span className="ml-1 text-[13px] text-ink-2">{note}</span></span><span className="link shrink-0 text-[13px] group-open:hidden">펼치기</span><span className="link hidden shrink-0 text-[13px] group-open:inline">접기</span></summary>
      {children}
    </details>
  );
}

function Loading() {
  return (
    <div className="space-y-4" role="status" aria-label="불러오는 중">
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]"><div className="skeleton h-64" /><div className="skeleton h-64" /></div>
      <div className="skeleton h-40" />
      {Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-14" />)}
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
    (filter === "전체" || (filter === "규칙" ? r.rule && r.side !== null : filter === "과열" ? r.side === -1 : filter === "유리" ? r.side === 1 : r.side !== null && r.since <= 5 && r.prev !== null));
  const sectors = SECTOR_ORDER.map((s) => ({ s, rows: byMarket(rows.filter((r) => r.sector === s && !r.twin)).filter((g) => g.some(show)) })).filter((g) => g.rows.length);
  const errors: OverviewError[] = data?.errors ?? [];
  const [mode, setMode] = useStored<Mode>("sizingMode:v1", "fixed", isMode);
  const [base, setBases] = useStored<Record<string, number>>("myContracts:v1", {}, isContracts);
  const [mineOnly, setMineOnly] = useStored<boolean>("planMine:v1", false, isBool);
  const plan = useMemo(() => buildPlan(rows, data?.dayUs ?? null, mode), [rows, data, mode]);
  const mine = plan.filter((p) => isMine(p, base));
  const h = headline(mine.length ? mine : plan, mode, mine.length > 0);
  const setBase = (id: string, v: number) => { const n = { ...base }; if (v > 0) n[id] = v; else delete n[id]; setBases(n); };
  const days = rows.filter((r) => r.day !== null && r.day !== undefined);

  return (
    <main className="mx-auto max-w-[1400px] space-y-3 px-3 py-5 sm:px-6 sm:py-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{data ? h.big : "오늘의 시장 국면"}</h1>
          <p className="mt-1 max-w-[56rem] text-sm text-ink-2">{data ? h.small : "모든 종목의 마지막 거래일을 읽고 있습니다."}</p>
        </div>
        <div className="flex items-center gap-3">
          {data && <span className="text-xs tabular-nums text-ink-2">{kst(data.generatedAt)} 계산 · 끝난 거래일만</span>}
          <button type="button" className="btn" onClick={reload} disabled={busy}>{busy ? "받는 중…" : "새로 고침"}</button>
        </div>
      </div>
      {error && <p role="alert" className="panel border-hot-line bg-hot-soft p-3 text-sm text-hot">현황을 받지 못했습니다: {error}. 잠시 뒤 새로 고침을 눌러 주세요.</p>}
      {!data ? (error ? null : <Loading />) : (
        <>
          <Board rows={rows} plan={plan} mode={mode} setMode={setMode} base={base} dir={dir} />

          <Fold title="내 계약 수 계산" note={mine.length ? `${mine.length}개 종목 입력됨` : "평소 계약 수를 넣으면 이번 주 계약 수가 나오고, 위 표에도 표시됩니다"}>
          <PlanPanel plan={plan} mode={mode} base={base} setBase={setBase} mineOnly={mineOnly} setMineOnly={setMineOnly} us3={data.us3} asOf={plan.find((p) => !p.coin && p.row.size)?.row.size?.asOf ?? null} />
          </Fold>

          <Fold title="국면 지도와 바뀐 판단" note="주가지수의 추세가 어디쯤인지, 최근 5거래일에 무엇이 바뀌었는지">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
            <section className="panel flex flex-col p-4 sm:p-5" aria-labelledby="map">
              <h2 id="map" className="text-base font-semibold">주가지수 국면 지도 <span className="font-normal text-ink-2">· 스윙</span></h2>
              <p className="mb-3 mt-0.5 text-[13px] text-ink-2">지금 추세를 따라가기 좋은 때인지 봅니다. 규칙을 고를 때 쓰지 않은 시기에서는 효과가 크게 줄어, 변동성 비중보다 덜 믿을 만합니다.</p>
              <RegimeMap rows={rule} />
              <div className="mt-4 border-t pt-3 text-sm">
                <span className="font-semibold">데이 참고</span>{" "}
                <span className="text-ink-2">
                  {(() => {
                    const up = days.filter((r) => r.day! > 0), dn = days.filter((r) => r.day! < 0);
                    if (!up.length && !dn.length) return "모두 보통입니다.";
                    return [up.length ? `다음 1주일쯤 움직임이 커질 쪽(추세일과 휩쏘가 함께 늘어남): ${names(up)}.` : "", dn.length ? `잦아들 쪽: ${names(dn)}.` : ""].filter(Boolean).join(" ");
                  })()}
                </span>
                <p className="mt-1.5"><span className="font-semibold">새 자료 성적</span>{" "}
                  <span className="text-ink-2">{data.forward.days ? `규칙을 고정한 뒤 ${data.forward.days}거래일: 규칙 ${num(data.forward.curve.at(-1)!.rule)}, 비중 그대로 ${num(data.forward.curve.at(-1)!.base)} ATR. 1년이 안 된 성적으로는 결론을 내리지 않습니다.` : "규칙을 고정한 뒤의 결과가 아직 없습니다. 다음 거래일부터 쌓입니다."}</span>{" "}
                  <Link href="/backtest#forward" className="link">성적표</Link>
                </p>
              </div>
            </section>
            <Changes rows={rows} />
          </div>
          </Fold>

          <Fold title="잔고를 늘려 반영할 때인가" note="매수·매도 방향 바꾸기, 계좌별 판단">
          <Balance rows={rows} usable={data.usable} dir={dir} setDir={setDir} />
          </Fold>

          <Fold title="전 종목 표" note={`${rows.length}개 종목의 지표 위치·데이 참고`}>
          <section className="space-y-3" aria-label="전 종목">
            <div className="flex flex-wrap items-center justify-end gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="종목·섹터 찾기" aria-label="종목·섹터 찾기" className="field w-40" />
                <div className="seg" role="group" aria-label="판단으로 거르기">
                  {FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
                </div>
              </div>
            </div>
            <div className="panel overflow-hidden">
              <div className={`hidden bg-raised px-4 py-2 text-xs text-ink-2 ${GRID}`}>
                <span>종목 · 기준일</span><span>90거래일 추이와 판단</span><span>스윙 · 변동성 비중</span><span>잔고 반영</span><span>데이 참고</span><span>지표 위치(0~100)</span><span className="text-right">20일</span>
              </div>
              {sectors.map(({ s, rows: xs }, i) => (
                <section key={s} aria-label={s}>
                  <h3 className={`flex flex-wrap items-baseline gap-x-3 px-4 pb-2 pt-4 text-sm font-bold ${i ? "border-t" : ""}`}>{s}<span className="text-xs font-normal text-ink-2">{SECTOR_NOTE[s] ?? "검증을 통과한 스윙 국면 지표가 없습니다. 스윙은 국면 판단 없이 운용합니다."}</span></h3>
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
          <details className="panel p-4 text-sm">
            <summary className="font-semibold">읽는 법</summary>
            <ul className="mt-2 max-w-[80ch] list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-ink-2">
              <li><b className="text-ink">변동성 비중</b>은 지금 변동성이 지난 1년의 보통보다 크면 1보다 작아집니다. 계약 수에 곱해 쓰는 값이고, 검증에서 낙폭이 줄어든 섹터(주가지수·금속·코인, 농산은 줄일 때만)에만 나옵니다. 이미 변동성에 맞춰 계약 수를 정하고 있다면 다시 곱하지 마세요. 변동성 비중과 국면 비중을 함께 곱하면 수익 대비 흔들림은 나아졌지만 최대 낙폭이 변동성 비중만 쓸 때보다 14% 커져, 계약 수가 늘 같다면 변동성 비중만 곱하고 국면은 참고만 합니다. ATR로 정한 계약 수에 국면 비중을 곱할 때도 낙폭은 줄지 않았습니다.</li>
              <li><b className="text-ink">채운 색은 규칙, 점선은 참고</b>입니다. 국면 판단 가운데 처음 보는 시기에서도 비중 조절이 나았던 것은 주가지수 스윙뿐입니다.</li>
              <li><b className="text-ink">주가지수 과열</b>은 ADX가 최근 250거래일의 상위 1/3이라는 뜻입니다. ADX가 가운데면 효율비로 가릅니다. 추세가 이미 강할 때 그 뒤 20일의 추세 추종 손익이 낮았습니다. 검증에 쓴 크기는 과열 0.5배, 유리 1.5배이고, 개선 폭이 작아 이보다 크게 바꿀 근거는 없습니다.</li>
              <li><b className="text-ink">잔고 반영</b>은 일봉으로 흉내 낸 5일 채널 돌파 손익 곡선이 기준입니다. 효과가 작고, 실제 시스템의 곡선과 다를 수 있습니다.</li>
              <li><b className="text-ink">주가지수 선물은 지수로 판단</b>합니다. 실제 매매는 월물을 갈아타므로 교체 때의 가격 차이는 손익이 아닙니다. 그래서 화면의 종가는 증권사 화면의 선물 가격과 다릅니다. 주문 가격은 선물 호가로 보세요. 코스피200과 미니코스피200은 같은 지수로 판단해 한 줄로 묶었습니다. 국내 데이 참고만 하루 안의 움직임이라 선물로 봅니다. 주가지수가 아닌 선물은 원래 크기의 연결선물로 보고(원유·금·구리·은을 마이크로로 매매해도 같음), 20일 등락률에 만기 교체 때의 가격 차이(보통 1~2%p)가 섞일 수 있습니다. 국면 판단은 큰 교체 차이를 빼고 계산합니다.</li>
              <li><b className="text-ink">데이 참고</b>의 미국 선물은 나스닥100 지수(정규장)로 봅니다.</li>
              <li>장이 끝난 날의 봉만 씁니다. 국면은 몇 주 안에 자주 바뀌고 효과는 20일쯤 이어지니, 1주일에 한 번쯤 보면 됩니다. 과거 통계이며 매매 권유가 아닙니다.</li>
            </ul>
          </details>
        </>
      )}
    </main>
  );
}
