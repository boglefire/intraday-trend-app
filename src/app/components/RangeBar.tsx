// 파일: src/app/components/RangeBar.tsx
// 기간을 끌어서 고르는 막대(손잡이 둘). 끄는 동안에는 날짜 글자만 바뀌고, 손을 떼면 한 번만 기간을 바꿉니다
// (끄는 동안 차트마다 요청이 쏟아지지 않게). 손잡이 사이의 막대를 끌면 길이를 유지한 채 기간 전체가 옮겨집니다.
// 키보드: 손잡이에 초점을 두고 ←/→는 하루, PageUp/PageDown은 한 달.
"use client";

import React, { useEffect, useRef, useState } from "react";

const DAY = 86400_000;
const toDay = (s: string) => Math.round(Date.parse(`${s}T00:00:00Z`) / DAY);
const toStr = (d: number) => new Date(d * DAY).toISOString().slice(0, 10);

export default function RangeBar({
  min,
  max,
  start,
  end,
  onCommit,
}: {
  min: string;
  max: string;
  start: string;
  end: string;
  onCommit: (start: string, end: string) => void;
}) {
  const lo = toDay(min);
  const hi = toDay(max);
  const clamp = (d: number) => Math.min(hi, Math.max(lo, d));
  const [a, setA] = useState(() => clamp(toDay(start)));
  const [b, setB] = useState(() => clamp(toDay(end)));
  const drag = useRef<null | { kind: "a" | "b" | "both"; x0: number; a0: number; b0: number }>(null);
  const track = useRef<HTMLDivElement>(null);

  // 바깥에서 날짜가 바뀌면(입력칸, 1M~전체 버튼) 손잡이를 맞춥니다.
  useEffect(() => {
    if (!drag.current) {
      setA(clamp(toDay(start)));
      setB(clamp(toDay(end)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end, min, max]);

  const span = Math.max(1, hi - lo);
  const pct = (d: number) => ((d - lo) / span) * 100;
  const dayAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return clamp(Math.round(lo + ((clientX - r.left) / r.width) * span));
  };
  const commit = (na: number, nb: number) => onCommit(toStr(na), toStr(nb));

  const onPointerDown = (kind: "a" | "b" | "both" | "track") => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    let k = kind;
    if (kind === "track") {
      // 막대 바깥 빈 곳을 누르면 가까운 손잡이를 그리로 옮깁니다.
      const d = dayAt(e.clientX);
      k = Math.abs(d - a) <= Math.abs(d - b) ? "a" : "b";
      if (k === "a") setA(Math.min(d, b - 1));
      else setB(Math.max(d, a + 1));
    }
    drag.current = { kind: k as "a" | "b" | "both", x0: e.clientX, a0: a, b0: b };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const d = dayAt(e.clientX);
    if (g.kind === "a") setA(Math.min(d, b - 1));
    else if (g.kind === "b") setB(Math.max(d, a + 1));
    else {
      const r = track.current!.getBoundingClientRect();
      const delta = Math.round(((e.clientX - g.x0) / r.width) * span);
      const len = g.b0 - g.a0;
      const na = Math.min(hi - len, Math.max(lo, g.a0 + delta));
      setA(na);
      setB(na + len);
    }
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    commit(a, b);
  };
  const onKey = (which: "a" | "b") => (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : e.key === "PageDown" ? -30 : e.key === "PageUp" ? 30 : 0;
    if (!step) return;
    e.preventDefault();
    if (which === "a") {
      const na = clamp(Math.min(a + step, b - 1));
      setA(na);
      commit(na, b);
    } else {
      const nb = clamp(Math.max(b + step, a + 1));
      setB(nb);
      commit(a, nb);
    }
  };

  // 해마다 눈금
  const y0 = Number(min.slice(0, 4));
  const y1 = Number(max.slice(0, 4));
  const years: number[] = [];
  for (let y = y0 + 1; y <= y1; y++) years.push(y);
  const days = b - a;
  const lenText = days >= 365 ? `${(days / 365).toFixed(1)}년` : days >= 31 ? `${Math.round(days / 30.4)}개월` : `${days}일`;

  return (
    <div className="select-none">
      <div className="flex justify-between text-xs mb-1.5 tabular-nums">
        <span className="font-medium">{toStr(a)}</span>
        <span className="text-muted-foreground">{lenText}</span>
        <span className="font-medium">{toStr(b)}</span>
      </div>
      <div
        ref={track}
        className="relative h-6 cursor-pointer touch-none"
        onPointerDown={onPointerDown("track")}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-muted" />
        {years.map((y) => (
          <div key={y} className="absolute top-1/2 -translate-y-1/2 w-px h-3 bg-border" style={{ left: `${pct(toDay(`${y}-01-01`))}%` }} />
        ))}
        <div
          className="absolute top-1/2 -translate-y-1/2 h-2 rounded-full bg-primary/70 cursor-grab active:cursor-grabbing"
          style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }}
          onPointerDown={onPointerDown("both")}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          title="끌면 길이를 유지한 채 기간을 옮깁니다"
        />
        {(["a", "b"] as const).map((k) => (
          <div
            key={k}
            role="slider"
            tabIndex={0}
            aria-label={k === "a" ? "시작일" : "종료일"}
            aria-valuemin={lo}
            aria-valuemax={hi}
            aria-valuenow={k === "a" ? a : b}
            aria-valuetext={toStr(k === "a" ? a : b)}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-background border-2 border-primary shadow cursor-ew-resize focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            style={{ left: `${pct(k === "a" ? a : b)}%` }}
            onPointerDown={onPointerDown(k)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onKeyDown={onKey(k)}
          />
        ))}
      </div>
      <div className="relative h-3 text-[10px] text-muted-foreground">
        {years.filter((y) => years.length <= 12 || y % 5 === 0).map((y) => (
          <span key={y} className="absolute -translate-x-1/2" style={{ left: `${pct(toDay(`${y}-01-01`))}%` }}>
            {years.length <= 12 ? String(y).slice(2) : y}
          </span>
        ))}
      </div>
    </div>
  );
}
