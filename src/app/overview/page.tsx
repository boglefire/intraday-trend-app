"use client";
// 전체 현황: 모든 종목의 지금 국면을 한 화면에. 종목마다 최근 약 2년 반 자료를 받아(지표 준비 기간은 서버가 더 받음) 마지막 거래일 판단을 보여 줍니다.
import { useEffect, useMemo, useState } from "react";
import { format, sub } from "date-fns";
import SiteNav from "../components/SiteNav";
import { SYMBOLS } from "@/lib/symbols";
import { IND_LABEL, profileFor } from "@/lib/regimeRules";
import { summarize, SECTOR_ORDER, type OverviewPoint, type OverviewRow } from "@/lib/overview";
import type { RegimeKey } from "@/lib/regime";
import { symbolBalance, SCALE_STATE_LABEL, STAGE7, DIRS, type Balance, type BalancePoint, type Dir } from "@/lib/scaleup";

const SERIES_VERSION = "7"; // 차트 화면(page.tsx)과 같은 값
const CONCURRENCY = 5;
const KEY_LABEL: Record<RegimeKey, string> = {
  niti: IND_LABEL.niti_ma, er: IND_LABEL.er, volRatio: IND_LABEL.vol_ratio, adx: IND_LABEL.adx,
  ac60: "자기상관", trendFrac: "추세일 비율", chopFrac: "휩쏘 비율",
} as Record<RegimeKey, string>;

type Cell = { status: "wait" | "ok" | "err" | "short"; row?: OverviewRow; err?: string; bal?: Record<Dir, Balance | null> };
type Filter = "전체" | "규칙만" | "과열" | "유리";


// 잔고 반영 참고(분석 7단계): 종목마다 자기 스윙 손익 곡선의 지금 상태를 그 섹터·방향에서 검증한 규칙으로 읽습니다.
const DOMESTIC = new Set(["코스피200", "미니코스피200", "코스닥150", "미국달러", "10년국채"]);
const accountOf = (id: string): "국내 선물" | "해외 선물" | "코인" => (id.startsWith("KRW-") || id.endsWith("USDT") ? "코인" : DOMESTIC.has(id) ? "국내 선물" : "해외 선물");
const ACCOUNTS = ["국내 선물", "해외 선물", "코인"] as const;
const W_KEY = "balanceWeights:v1";
const D_KEY = "balanceDir:v1";

function balWord(b: Balance | null | undefined): { text: string; tone: "good" | "bad" | "mid" | "none" } {
  if (!b) return { text: "근거 없음", tone: "none" };
  if (!b.lines.length) return { text: "근거 없음", tone: "none" };
  if (b.score > 0) return { text: "늘려 반영하기 좋은 쪽", tone: "good" };
  if (b.score < 0) return { text: "늘려 반영은 미룰 쪽", tone: "bad" };
  return { text: "보통", tone: "mid" };
}

function BalanceChip({ b }: { b: Balance | null | undefined }) {
  const w = balWord(b);
  if (w.tone === "none") return null;
  const base = "inline-flex rounded-full border px-2 py-0.5 text-xs whitespace-nowrap";
  const ref = !b!.usable;
  const cls = ref ? "border-dashed text-muted-foreground" : w.tone === "good" ? "border-emerald-300 bg-emerald-50 text-emerald-800" : w.tone === "bad" ? "border-amber-300 bg-amber-50 text-amber-800" : "bg-muted border-transparent";
  const tip = b!.lines.map((l) => `${SCALE_STATE_LABEL[l.v.state]} ${l.ter === null ? "–" : ["하위", "가운데", "상위"][l.ter]} → ${l.dir > 0 ? "좋았던 쪽" : l.dir < 0 ? "덜 좋았던 쪽" : "보통"}`).join("\n");
  return <span className={`${base} ${cls}`} title={tip}>{ref ? "참고 · " : ""}잔고: {w.text}</span>;
}

function BalanceCard({ rows, dir, setDir, weights, setWeights }: {
  rows: { id: string; label: string; bal: Balance | null }[]; dir: Dir; setDir: (d: Dir) => void;
  weights: Record<string, number>; setWeights: (w: Record<string, number>) => void;
}) {
  const acc = ACCOUNTS.map((a) => {
    const xs = rows.filter((r) => accountOf(r.id) === a);
    let wsum = 0, wuse = 0, s = 0;
    for (const r of xs) {
      const w = weights[r.id] ?? 0;
      if (!(w > 0)) continue;
      wsum += w;
      if (r.bal && r.bal.usable && r.bal.lines.length) { wuse += w; s += w * Math.sign(r.bal.score); }
    }
    return { a, xs, wsum, cover: wsum ? wuse / wsum : 0, score: wuse ? s / wuse : 0 };
  });
  const good = rows.filter((r) => r.bal?.usable && (r.bal.score ?? 0) > 0);
  const bad = rows.filter((r) => r.bal?.usable && (r.bal.score ?? 0) < 0);
  const nm = (xs: typeof rows) => xs.map((r) => r.label.split(" (")[0]).join(", ");
  return (
    <section className="rounded-xl border bg-background p-3 text-xs space-y-2">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-sm font-semibold">잔고 반영 참고 (종목별 스윙)</h2>
        <span className="text-muted-foreground">번 돈·잃은 돈을 잔고에 반영해 크기를 키우기 좋은 때인지 · 일봉 흉내 손익(5일 채널 돌파) 기준이라 실제 시스템과 다를 수 있음</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted-foreground">내 스윙 시스템:</span>
        {DIRS.map((d) => (
          <button key={d} onClick={() => setDir(d)} aria-pressed={dir === d} className={`rounded-full border px-2.5 py-0.5 ${dir === d ? "bg-foreground text-background" : "bg-background"}`}>{d === "양방향" ? "매수·매도 모두" : `${d}만`}</button>
        ))}
      </div>
      <p className="text-muted-foreground">
        규칙을 쓸 만한 곳(처음 보는 시기에서도 나았음, 효과는 작음): {(STAGE7.usable ?? []).filter((u) => u.dir === dir).map((u) => u.group).join(", ") || "이 방향에는 없음"}.
        나머지 종목은 점선 &apos;참고&apos;로 표시합니다. 데이 시스템과 코인은 종목 단위로 버틴 규칙이 없습니다.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-l-4 border-l-emerald-400 p-2"><div className="font-semibold">늘려 반영하기 좋은 쪽</div><p className="mt-0.5">{good.length ? nm(good) : "없음"}</p></div>
        <div className="rounded-lg border border-l-4 border-l-amber-400 p-2"><div className="font-semibold">늘려 반영은 미룰 쪽</div><p className="mt-0.5">{bad.length ? nm(bad) : "없음"}</p></div>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {acc.map((x) => (
          <div key={x.a} className="rounded-lg border p-2">
            <div className="font-semibold">{x.a} 계좌</div>
            {x.wsum === 0 ? <p className="mt-0.5 text-muted-foreground">아래에 종목 비중을 넣으면 계좌 판단이 나옵니다.</p>
              : x.cover === 0 ? <p className="mt-0.5 text-muted-foreground">비중을 넣은 종목에 쓸 만한 규칙이 없습니다 — 평소대로.</p>
              : <p className={`mt-0.5 font-semibold ${x.score > 0.2 ? "text-emerald-800" : x.score < -0.2 ? "text-amber-800" : ""}`}>
                  {x.score > 0.2 ? "늘려 반영하기 좋은 쪽" : x.score < -0.2 ? "늘려 반영은 미룰 쪽" : "뚜렷하지 않음"}
                  <span className="ml-1 font-normal text-muted-foreground">(비중 합 점수 {x.score >= 0 ? "+" : ""}{x.score.toFixed(2)}, 규칙 있는 비중 {Math.round(x.cover * 100)}%)</span>
                </p>}
          </div>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer text-muted-foreground">종목 비중 넣기 (이 브라우저에만 저장)</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {acc.map((x) => (
            <div key={x.a}>
              <div className="mb-1 font-semibold">{x.a}</div>
              {x.xs.map((r) => (
                <label key={r.id} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="truncate">{r.label.split(" (")[0]}</span>
                  <input type="number" min={0} step="any" inputMode="decimal" value={weights[r.id] ?? ""} placeholder="0"
                    onChange={(e) => { const v = parseFloat(e.target.value); const n = { ...weights }; if (v > 0) n[r.id] = v; else delete n[r.id]; setWeights(n); }}
                    className="w-16 rounded border bg-background px-1 py-0.5 text-right tabular-nums" />
                </label>
              ))}
            </div>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">계좌 판단은 종목마다의 판단(+1·0·−1)을 비중으로 평균한 값입니다. 검증한 것은 섹터별 규칙이고, 비중 합은 판단을 돕는 표시입니다.</p>
      </details>
    </section>
  );
}

function SwingChip({ r }: { r: OverviewRow }) {
  const base = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap";
  if (r.side === null) return <span className={`${base} bg-muted text-muted-foreground border-transparent`}>판정 없음</span>;
  const days = r.since > 1 ? ` · ${r.since}일째` : " · 오늘 바뀜";
  if (!r.rule) {
    const t = r.side === 1 ? "유리 쪽" : r.side === -1 ? "과열 쪽" : "보통";
    return <span className={`${base} border-dashed text-muted-foreground`} title={r.profile.indexProxy ? "지수 차트는 선물에서 검증한 규칙을 빌려 쓴 참고입니다. 스윙은 선물 판단을 따르세요." : undefined}>참고{r.profile.indexProxy ? "(지수)" : ""} · {t}{days}</span>;
  }
  if (r.side === 1) return <span className={`${base} border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold`}>추종 유리{days}</span>;
  if (r.side === -1) return <span className={`${base} border-amber-300 bg-amber-50 text-amber-800 font-semibold`}>과열 · 줄이기{days}</span>;
  return <span className={`${base} bg-muted text-foreground border-transparent`}>보통{days}</span>;
}

function DayChip({ v, ndx }: { v: number | null | undefined; ndx?: boolean }) {
  if (v === null || v === undefined) return null;
  const who = ndx ? "데이(나스닥100 정규장)" : "데이";
  const t = v > 0 ? `${who}: 움직임 커질 쪽` : v < 0 ? `${who}: 잦아들 쪽` : `${who}: 보통`;
  return <span className="inline-flex rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground whitespace-nowrap">참고 · {t}</span>;
}

// 백분위 막대: 1/3·2/3 눈금 위에 오늘 위치를 점으로 표시합니다.
function Pct({ k, r, main }: { k: RegimeKey; r: number | null; main: boolean }) {
  const pos = r === null ? null : Math.min(1, Math.max(0, r));
  const ter = pos === null ? "" : pos >= 2 / 3 ? "상위" : pos < 1 / 3 ? "하위" : "가운데";
  return (
    <div className="flex items-center gap-1.5 text-[11px]" title={`${KEY_LABEL[k]} 최근 250거래일 백분위 ${pos === null ? "–" : Math.round(pos * 100)} (${ter})`}>
      <span className={`w-14 shrink-0 truncate ${main ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{KEY_LABEL[k]}</span>
      <span className="relative h-2 w-16 shrink-0 rounded-full bg-muted">
        <span className="absolute inset-y-0 left-1/3 w-px bg-border" />
        <span className="absolute inset-y-0 left-2/3 w-px bg-border" />
        {pos !== null && <span className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${main ? "bg-foreground" : "bg-muted-foreground"}`} style={{ left: `${pos * 100}%` }} />}
      </span>
      <span className="w-7 text-right tabular-nums text-muted-foreground">{pos === null ? "–" : Math.round(pos * 100)}</span>
    </div>
  );
}

function Row({ id, label, cell, ndxDay, dir }: { id: string; label: string; cell: Cell; ndxDay?: number | null; dir: Dir }) {
  const r = cell.row;
  return (
    <li className="grid gap-x-4 gap-y-1.5 border-t px-3 py-2.5 md:grid-cols-[minmax(150px,1.2fr)_minmax(170px,1.3fr)_minmax(200px,2fr)_70px] md:items-center">
      <div className="flex items-baseline justify-between gap-2 md:block">
        <a href={`/?asset=${encodeURIComponent(id)}`} className="font-medium text-sm hover:underline">{label}</a>
        <div className="text-[11px] text-muted-foreground tabular-nums">
          {r ? <>{r.date}{r.chg20 !== null && <span className={`ml-1.5 md:hidden ${r.chg20 >= 0 ? "text-red-600" : "text-blue-600"}`}>20일 {r.chg20 >= 0 ? "+" : ""}{r.chg20.toFixed(1)}%</span>}</> : cell.status === "wait" ? "불러오는 중…" : cell.status === "short" ? "자료 부족" : "못 받음"}
        </div>
      </div>
      {r ? (
        <>
          <div className="flex flex-wrap gap-1.5"><SwingChip r={r} />{r.profile.dayHint ? <DayChip v={ndxDay} ndx /> : <DayChip v={r.day} />}<BalanceChip b={cell.bal?.[dir]} /></div>
          <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">{r.pct.length ? r.pct.map((p) => <Pct key={p.key} k={p.key} r={p.r} main={p.main} />) : <span className="text-[11px] text-muted-foreground">검증을 통과한 지표 없음</span>}</div>
          <div className={`hidden md:block text-right text-xs tabular-nums ${r.chg20 === null ? "" : r.chg20 >= 0 ? "text-red-600" : "text-blue-600"}`}>{r.chg20 === null ? "–" : `${r.chg20 >= 0 ? "+" : ""}${r.chg20.toFixed(1)}%`}</div>
        </>
      ) : cell.status === "err" ? <div className="text-xs text-destructive md:col-span-3">{cell.err}</div> : null}
    </li>
  );
}

export default function Overview() {
  const [cells, setCells] = useState<Record<string, Cell>>(() => Object.fromEntries(SYMBOLS.map((s) => [s.id, { status: "wait" }])));
  const [filter, setFilter] = useState<Filter>("전체");
  const [stamp, setStamp] = useState(0);
  const [dir, setDirState] = useState<Dir>("양방향");
  const [weights, setWeightsState] = useState<Record<string, number>>({});
  useEffect(() => {
    try {
      const d = localStorage.getItem(D_KEY); if (d && (DIRS as string[]).includes(d)) setDirState(d as Dir);
      const w = localStorage.getItem(W_KEY); if (w) setWeightsState(JSON.parse(w));
    } catch { /* 저장소를 못 쓰면 기본값 */ }
  }, []);
  const setDir = (d: Dir) => { setDirState(d); try { localStorage.setItem(D_KEY, d); } catch { /* */ } };
  const setWeights = (w: Record<string, number>) => { setWeightsState(w); try { localStorage.setItem(W_KEY, JSON.stringify(w)); } catch { /* */ } };

  useEffect(() => {
    const ctrl = new AbortController();
    const end = format(new Date(), "yyyy-MM-dd");
    // 잔고 반영 판단은 자기 손익 곡선의 250일 백분위가 필요해 약 2년 반을 받습니다(끝난 해는 저장본이라 빠름).
    const start = format(sub(new Date(), { months: 30 }), "yyyy-MM-dd");
    const queue = [...SYMBOLS];
    setCells(Object.fromEntries(SYMBOLS.map((s) => [s.id, { status: "wait" }])));
    const work = async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        const q = new URLSearchParams({ asset: s.id, startDate: start, endDate: end, maPeriod: "20", v: SERIES_VERSION });
        let cell: Cell;
        try {
          const res = await fetch(`/api/krx?${q}`, { signal: ctrl.signal });
          const j = await res.json();
          if (!res.ok) throw new Error(j.details || j.error || `HTTP ${res.status}`);
          const row = summarize(s.id, j.points as OverviewPoint[]);
          const sec = profileFor(s.id).sector;
          const bal = Object.fromEntries(DIRS.map((d) => [d, symbolBalance(s.id, sec, d, j.points as BalancePoint[])])) as Record<Dir, Balance | null>;
          cell = row ? { status: "ok", row, bal } : { status: "short" };
        } catch (e) {
          if (ctrl.signal.aborted) return;
          cell = { status: "err", err: e instanceof Error ? e.message : String(e) };
        }
        const id = s.id;
        setCells((c) => ({ ...c, [id]: cell }));
      }
    };
    Promise.all(Array.from({ length: CONCURRENCY }, work));
    return () => ctrl.abort();
  }, [stamp]);

  const rows = SYMBOLS.map((s) => ({ s, c: cells[s.id] }));
  const done = rows.filter((x) => x.c.status !== "wait").length;
  const ok = rows.filter((x) => x.c.row).map((x) => x.c.row!);
  const latest = ok.map((r) => r.date).sort().at(-1);

  const summary = useMemo(() => {
    const cnt = (xs: OverviewRow[], f: (r: OverviewRow) => boolean) => xs.filter(f);
    const rule = ok.filter((r) => r.rule && r.side !== null);
    const ref = ok.filter((r) => !r.rule && r.side !== null && !r.profile.indexProxy); // 지수는 선물과 겹치므로 세지 않습니다
    const day = ok.filter((r) => r.day !== null);
    return {
      rule: { hot: cnt(rule, (r) => r.side === -1), good: cnt(rule, (r) => r.side === 1), mid: cnt(rule, (r) => r.side === 0) },
      ref: { hot: cnt(ref, (r) => r.side === -1), good: cnt(ref, (r) => r.side === 1), mid: cnt(ref, (r) => r.side === 0) },
      day: { up: cnt(day, (r) => (r.day ?? 0) > 0), down: cnt(day, (r) => (r.day ?? 0) < 0), mid: cnt(day, (r) => r.day === 0) },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells]);

  const keep = (c: Cell) => {
    if (filter === "전체") return true;
    const r = c.row;
    if (!r) return false;
    if (filter === "규칙만") return r.rule && r.side !== null;
    if (filter === "과열") return r.side === -1;
    return r.side === 1;
  };
  const sectors = SECTOR_ORDER.map((sec) => ({
    sec,
    items: rows.filter((x) => profileFor(x.s.id).sector === sec && keep(x.c)),
  })).filter((g) => g.items.length);
  const unknown = rows.filter((x) => !SECTOR_ORDER.includes(profileFor(x.s.id).sector ?? "") && keep(x.c));
  const names = (xs: OverviewRow[]) => xs.map((r) => SYMBOLS.find((s) => s.id === r.asset)?.label.split(" (")[0] ?? r.asset).join(", ");

  return (
    <div className="min-h-screen bg-secondary">
      <div className="mx-auto max-w-6xl space-y-4 p-3 sm:p-6">
        <header className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold tracking-tighter text-primary">전체 현황</h1>
              <p className="text-xs text-muted-foreground">모든 종목의 지금 국면 · {latest ? `${latest}까지` : "불러오는 중"} · {done}/{rows.length}개 · 과거 통계일 뿐 매매 권유가 아닙니다</p>
            </div>
            <button onClick={() => setStamp((x) => x + 1)} className="rounded-md border bg-background px-3 py-1.5 text-xs">새로 고침</button>
          </div>
          <SiteNav current="/overview" />
        </header>

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-l-4 border-l-emerald-500 bg-background p-3 text-xs">
            <div className="text-sm font-semibold">스윙 · 규칙 (주가지수 선물)</div>
            <div className="mt-1 text-lg font-bold tabular-nums">과열 {summary.rule.hot.length} · 유리 {summary.rule.good.length} · 보통 {summary.rule.mid.length}</div>
            {summary.rule.hot.length > 0 && <p className="mt-1 text-amber-800">비중 줄이는 쪽: {names(summary.rule.hot)}</p>}
            {summary.rule.good.length > 0 && <p className="mt-0.5 text-emerald-800">추종 유리: {names(summary.rule.good)}</p>}
          </div>
          <div className="rounded-xl border border-l-4 border-l-slate-300 bg-background p-3 text-xs">
            <div className="text-sm font-semibold">스윙 · 참고 (금속·축산·코인)</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-muted-foreground">과열 쪽 {summary.ref.hot.length} · 유리 쪽 {summary.ref.good.length} · 보통 {summary.ref.mid.length}</div>
            <p className="mt-1 text-muted-foreground">차이는 있었지만 비중 규칙으로는 나아지지 않은 판단입니다.</p>
          </div>
          <div className="rounded-xl border border-l-4 border-l-slate-300 bg-background p-3 text-xs">
            <div className="text-sm font-semibold">데이 · 참고 (국내 선물·나스닥100)</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-muted-foreground">커질 쪽 {summary.day.up.length} · 잦아들 쪽 {summary.day.down.length} · 보통 {summary.day.mid.length}</div>
            {summary.day.up.length > 0 && <p className="mt-1 text-muted-foreground">다음 1주일쯤 추세일·휩쏘가 많아질 쪽: {names(summary.day.up)}</p>}
          </div>
        </section>

        <BalanceCard dir={dir} setDir={setDir} weights={weights} setWeights={setWeights}
          rows={rows.filter((x) => !x.s.id.startsWith("IDX-")).map((x) => ({ id: x.s.id, label: x.s.label, bal: x.c.bal?.[dir] ?? null }))} />

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["전체", "규칙만", "과열", "유리"] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={`rounded-full border px-3 py-1 ${filter === f ? "bg-foreground text-background" : "bg-background"}`}>{f}</button>
          ))}
          <span className="text-muted-foreground">막대: 최근 250거래일 안 위치(눈금 = 1/3·2/3), 굵은 이름 = 규칙에 쓰는 지표</span>
        </div>

        {sectors.map(({ sec, items }) => (
          <section key={sec} className="overflow-hidden rounded-xl border bg-background">
            <h2 className="flex items-baseline gap-2 bg-muted/50 px-3 py-2 text-sm font-semibold">
              {sec}
              <span className="text-[11px] font-normal text-muted-foreground">
                {sec === "주가지수" ? "스윙 규칙은 선물 · 지수는 참고(선물과 다르면 선물을 따름) · 미국 데이는 나스닥100 지수" : ["금속", "축산", "코인"].includes(sec) ? "스윙 참고" : "검증을 통과한 국면 지표 없음"}
              </span>
            </h2>
            <div className="hidden md:grid grid-cols-[minmax(150px,1.2fr)_minmax(170px,1.3fr)_minmax(200px,2fr)_70px] gap-x-4 px-3 py-1 text-[11px] text-muted-foreground">
              <span>종목 · 기준일</span><span>판단</span><span>지표 백분위</span><span className="text-right">20일 변화</span>
            </div>
            <ul>{items.map(({ s, c }) => <Row key={s.id} id={s.id} label={s.label} cell={c} ndxDay={cells["IDX-NDX"]?.row?.day} dir={dir} />)}</ul>
          </section>
        ))}
        {unknown.length > 0 && (
          <section className="overflow-hidden rounded-xl border bg-background">
            <h2 className="bg-muted/50 px-3 py-2 text-sm font-semibold">섹터 정보 없음</h2>
            <ul>{unknown.map(({ s, c }) => <Row key={s.id} id={s.id} label={s.label} cell={c} dir={dir} />)}</ul>
          </section>
        )}
        <p className="pb-6 text-[11px] text-muted-foreground">
          판단은 차트 화면과 같은 규칙으로 마지막 거래일 기준입니다. &apos;n일째&apos;는 같은 스윙 판단이 이어진 거래일 수입니다. 종목 이름을 누르면 차트로 갑니다. 국면은 몇 주 안에 자주 바뀌니(20일 뒤 같은 국면일 확률 약 33~42%) 며칠마다 다시 보세요.
        </p>
      </div>
    </div>
  );
}
