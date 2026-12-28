"use client";
// 종가 위에 국면 배경을 깔고, 아래 칸에 판단에 쓰는 지표의 백분위를 그립니다. 끌면 이동, 두 손가락·단추로 확대합니다.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart, createSeriesMarkers, HistogramSeries, LineSeries, LineStyle, LineType, CrosshairMode, PriceScaleMode,
  type IChartApi, type ISeriesPrimitive, type IPrimitivePaneView, type Logical, type Time, type SeriesAttachedParameter, type SeriesMarker,
} from "lightweight-charts";
import type { ChartData } from "@/lib/chartData";
import { keyColor, pctText, toneOf } from "@/lib/labels";
import { SIDE_WORD } from "./Chips";

type Band = { a: number; b: number; s: 1 | -1 };
class Bands implements ISeriesPrimitive<Time> {
  private p: SeriesAttachedParameter<Time> | null = null;
  constructor(private bands: Band[], private color: { good: string; hot: string }, private alpha: number) {}
  attached(p: SeriesAttachedParameter<Time>) { this.p = p; }
  detached() { this.p = null; }
  private readonly views: IPrimitivePaneView[] = [{
    zOrder: () => "bottom",
    renderer: () => ({
      draw: (target) => target.useBitmapCoordinateSpace(({ context: c, bitmapSize, horizontalPixelRatio: k }) => {
        const ts = this.p?.chart.timeScale();
        const x0 = ts?.logicalToCoordinate(0 as Logical), x1 = ts?.logicalToCoordinate(1 as Logical);
        if (!ts || x0 == null || x1 == null) return;
        const w = x1 - x0;
        c.save();
        c.globalAlpha = this.alpha;
        for (const b of this.bands) {
          const l = Math.round((x0 + (b.a - 0.5) * w) * k), r = Math.round((x0 + (b.b + 0.5) * w) * k);
          if (r < 0 || l > bitmapSize.width) continue;
          c.fillStyle = b.s === 1 ? this.color.good : this.color.hot;
          c.fillRect(l, 0, Math.max(1, r - l), bitmapSize.height);
        }
        c.restore();
      }),
    }),
  }];
  paneViews() { return this.views; }
}

// CSS 변수(light-dark)를 캔버스가 읽을 수 있는 rgb 값으로 풉니다.
function resolve(el: HTMLElement, color: string): string {
  const probe = document.createElement("span");
  probe.style.color = color;
  el.appendChild(probe);
  const v = getComputedStyle(probe).color;
  probe.remove();
  return v;
}

function useThemeStamp(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const bump = () => setN((x) => x + 1);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", bump);
    const meta = document.querySelector('meta[name="color-scheme"]');
    const mo = new MutationObserver(bump);
    if (meta) mo.observe(meta, { attributes: true });
    return () => { mq.removeEventListener("change", bump); mo.disconnect(); };
  }, []);
  return n;
}

const TER = (r: number | null | undefined) => (r == null ? "–" : r >= 2 / 3 ? "상위" : r < 1 / 3 ? "하위" : "가운데");

export default function RegimeChart({ data, range, bars, onVisible }: {
  data: ChartData;
  range: [number, number]; // 처음 보일 구간(위치)
  bars: "off" | "signed" | "abs"; // 하루 몸통 막대
  onVisible: (from: number, to: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<IChartApi | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [long, setLong] = useState(false); // 약 3년보다 길게 보는 중
  const theme = useThemeStamp();
  const index = useMemo(() => new Map(data.t.map((t, i) => [t, i])), [data]);
  const cb = useRef(onVisible);
  cb.current = onVisible;
  const rangeRef = useRef(range);
  rangeRef.current = range;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const c = (v: string) => resolve(el, v);
    const ink2 = c("var(--ink-2)"), line = c("var(--line)");
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { color: "transparent" }, textColor: ink2, fontSize: 12, fontFamily: getComputedStyle(document.body).fontFamily, panes: { separatorColor: line, enableResize: false } },
      grid: { vertLines: { visible: false }, horzLines: { color: line } },
      rightPriceScale: { borderVisible: false }, timeScale: { borderColor: line, rightOffset: 2, minBarSpacing: 0.05 },
      crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: ink2, labelBackgroundColor: ink2 }, horzLine: { visible: false, labelVisible: false } },
      localization: { locale: "ko-KR", dateFormat: "yyyy-MM-dd" },
      // 바퀴는 페이지를 굴리는 데 씁니다(차트 위에서 스크롤이 멈추지 않게).
      handleScroll: { mouseWheel: false, vertTouchDrag: false }, handleScale: { mouseWheel: false },
    });
    api.current = chart;
    setLong(false); // 새로 만든 차트는 보통 눈금에서 시작
    const big = Math.max(...data.c), digits = big >= 10000 ? 0 : big >= 100 ? 2 : big >= 1 ? 3 : 5;
    const price = chart.addSeries(LineSeries, { color: c("var(--accent)"), lineWidth: 2, priceLineVisible: false, priceFormat: { type: "price", precision: digits, minMove: 10 ** -digits } });
    price.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: 0.08 } });
    price.setData(data.t.map((time, i) => ({ time, value: data.c[i] })));
    const bands: Band[] = [];
    data.side.forEach((s, i) => {
      if (s !== 1 && s !== -1) return;
      const last = bands.at(-1);
      if (last && last.s === s && last.b === i - 1) last.b = i; else bands.push({ a: i, b: i, s });
    });
    price.attachPrimitive(new Bands(bands, { good: c("var(--good-line)"), hot: c("var(--hot-line)") }, data.rule ? 0.42 : 0.18));
    const up = c("var(--up)"), down = c("var(--down)");
    const marks: SeriesMarker<Time>[] = [];
    data.td.forEach((d, i) => { if (d) marks.push(d > 0 ? { time: data.t[i], position: "aboveBar", shape: "arrowUp", color: up, size: 0.6 } : { time: data.t[i], position: "belowBar", shape: "arrowDown", color: down, size: 0.6 }); });
    const markers = createSeriesMarkers(price, []);
    // 날이 많이 보이면 화살표가 뭉쳐 가격을 가리므로, 약 1년 반까지만 그립니다.
    let shown = false, far = false;
    const lines: { s: ReturnType<typeof chart.addSeries<"Line">>; strong: boolean }[] = [];
    const anyStrong = data.keys.some((k) => k.strong);
    // 길게 볼 때: 가격은 로그 눈금(옛날 움직임도 보이게), 지표는 규칙에 쓰는 것만 가늘게(뭉쳐서 읽을 수 없으므로).
    const syncView = (n: number) => {
      const on = n <= 390, f = n > 800;
      if (on !== shown) { shown = on; markers.setMarkers(on ? marks : []); }
      if (f !== far) {
        far = f;
        setLong(f);
        price.priceScale().applyOptions({ mode: f ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal });
        for (const l of lines) l.s.applyOptions({ visible: !f || l.strong || !anyStrong, lineWidth: l.strong && !f ? 3 : 1 });
      }
    };

    if (data.keys.length || bars !== "off") {
      if (bars !== "off") {
        const h = chart.addSeries(HistogramSeries, { priceScaleId: "body", priceLineVisible: false, lastValueVisible: false }, 1);
        h.setData(data.t.map((time, i) => { const v = data.body[i]; return v === null ? { time } : { time, value: bars === "abs" ? Math.abs(v) : v, color: bars === "abs" ? line : v >= 0 ? up : down }; }));
      }
      for (const [n, k] of data.keys.entries()) {
        const s = chart.addSeries(LineSeries, {
          color: c(keyColor(k.key)), lineWidth: k.strong ? 3 : 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerRadius: 3,
          autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }), priceFormat: { type: "custom", formatter: (v: number) => v.toFixed(0), minMove: 1 },
        }, 1);
        s.setData(data.t.map((time, i) => { const v = data.r[k.key]?.[i]; return v == null ? { time } : { time, value: v * 100 }; }));
        lines.push({ s, strong: k.strong });
        if (!n) for (const [v, title] of [[200 / 3, "상위"], [100 / 3, "하위"]] as const) s.createPriceLine({ price: v, color: ink2, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title });
      }
    }
    const paneOfSize = data.keys.length || bars !== "off" ? 2 : 1;
    if (data.w.length) {
      const s = chart.addSeries(LineSeries, {
        color: c("var(--k-volRatio)"), lineWidth: 2, lineType: LineType.WithSteps, priceLineVisible: false, lastValueVisible: true, crosshairMarkerRadius: 3,
        priceFormat: { type: "custom", formatter: (v: number) => `×${v.toFixed(2)}`, minMove: 0.01 },
        // 1배 선이 늘 보이게 합니다.
        autoscaleInfoProvider: (own: () => { priceRange: { minValue: number; maxValue: number } | null } | null) => { const r = own()?.priceRange; return r ? { priceRange: { minValue: Math.min(0.5, r.minValue), maxValue: Math.max(1.2, r.maxValue) } } : null; },
      }, paneOfSize);
      s.setData(data.t.map((time, i) => { const v = data.w[i]; return v == null ? { time } : { time, value: v }; }));
      s.createPriceLine({ price: 1, color: ink2, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "평소" });
    }
    const [top, ...rest] = chart.panes();
    if (rest.length) { top.setStretchFactor(2.6); rest.forEach((p, n) => p.setStretchFactor(n + 1 === paneOfSize ? 0.6 : 1)); }
    const ts = chart.timeScale();
    let timer: ReturnType<typeof setTimeout> | undefined;
    ts.subscribeVisibleLogicalRangeChange((r) => {
      if (!r) return;
      syncView(r.to - r.from);
      clearTimeout(timer);
      timer = setTimeout(() => cb.current(Math.max(0, Math.ceil(r.from)), Math.min(data.t.length - 1, Math.floor(r.to))), 180);
    });
    ts.setVisibleLogicalRange({ from: rangeRef.current[0] - 0.5, to: rangeRef.current[1] + 2 });
    chart.subscribeCrosshairMove((p) => setAt(p.time ? index.get(p.time as string) ?? null : null));
    return () => { clearTimeout(timer); api.current = null; chart.remove(); };
  }, [data, bars, index, theme]);

  useEffect(() => { api.current?.timeScale().setVisibleLogicalRange({ from: range[0] - 0.5, to: range[1] + 2 }); }, [range]);

  const zoom = (f: number) => {
    const ts = api.current?.timeScale(), r = ts?.getVisibleLogicalRange();
    if (!ts || !r) return;
    ts.setVisibleLogicalRange({ from: Math.max(-5, r.to - (r.to - r.from) * f), to: r.to });
  };
  // 가리키는 날이 없으면 판단을 낸 마지막 날을 보여 줍니다(주말 봉 등은 판단이 없음).
  const i = at ?? (data.now ? index.get(data.now.date) : undefined) ?? data.t.length - 1;
  const chg = i > 0 ? (data.c[i] / data.c[i - 1] - 1) * 100 : null;
  return (
    <div>
      <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums">
        <span className="font-semibold">{data.t[i]}</span>
        <span>{data.judge ?? "종가"} <b>{data.c[i].toLocaleString("ko-KR", { maximumSignificantDigits: 8 })}</b> <span className={toneOf(chg)}>{pctText(chg, 2)}</span></span>
        {data.hasSwing && <span>국면 <b className={data.side[i] === 1 ? "text-good" : data.side[i] === -1 ? "text-hot" : ""}>{data.side[i] === null ? "판단 전" : SIDE_WORD[String(data.side[i])]}</b></span>}
        {data.keys.map((k) => (
          <span key={k.key} className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5" style={{ borderTop: `${k.strong ? 3 : 2}px solid ${keyColor(k.key)}` }} />
            <span className={k.strong ? "font-semibold" : "text-ink-2"}>{k.label}</span> {data.v[k.key]?.[i] ?? "–"} <span className="text-ink-2">{TER(data.r[k.key]?.[i])}</span>
          </span>
        ))}
        {data.w[i] != null && <span className="inline-flex items-center gap-1.5"><span className="inline-block w-3.5" style={{ borderTop: "2px solid var(--k-volRatio)" }} /><span className="text-ink-2">계약 수 배수</span> ×{data.w[i]!.toFixed(2)}</span>}
        {data.td[i] ? <span className={data.td[i]! > 0 ? "text-up" : "text-down"}>{data.td[i]! > 0 ? "▲ 상승 추세일" : "▼ 하락 추세일"}</span> : null}
        {long && <span className="text-ink-2">로그 눈금{data.keys.some((k) => k.strong) && data.keys.length > 1 ? ", 규칙 지표만 표시" : ""}</span>}
        <span className="ml-auto flex gap-1">
          <button type="button" className="btn min-h-8 w-8 px-0" onClick={() => zoom(0.6)} aria-label="확대">＋</button>
          <button type="button" className="btn min-h-8 w-8 px-0" onClick={() => zoom(1.6)} aria-label="축소">−</button>
        </span>
      </div>
      <div ref={box} role="img" aria-label={`${data.judge ?? data.label} 종가와 국면 차트, ${data.t[0]}부터 ${data.t.at(-1)}까지`} className={data.keys.length || bars !== "off" ? (data.w.length ? "h-[460px] sm:h-[540px]" : "h-[400px] sm:h-[460px]") : data.w.length ? "h-[400px]" : "h-[320px]"} />
    </div>
  );
}
