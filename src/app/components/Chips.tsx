// 판단을 글자와 색으로 보여 주는 작은 표시. '규칙'은 색으로 채우고, '참고'는 점선 테두리만 둡니다.
import type { BalanceView, Side } from "@/lib/overview";

export const SIDE_WORD: Record<string, string> = { "1": "유리", "-1": "과열", "0": "보통" };

export function SwingChip({ side, rule, wait }: { side: Side | null; rule: boolean; wait?: boolean }) {
  if (side === null) return <span className="text-[13px] text-ink-2">{wait ? "자료 모으는 중" : "국면 지표 없음"}</span>;
  if (!rule) return <span className="chip chip-ref">참고 · {SIDE_WORD[String(side)]}</span>;
  return <span className={`chip ${side === 1 ? "chip-good" : side === -1 ? "chip-hot" : "chip-mid"}`}>{side === 1 ? "추종 유리" : side === -1 ? "과열 · 줄이기" : "보통"}</span>;
}

export const balanceWord = (score: number) => (score > 0 ? "늘리기 좋음" : score < 0 ? "늘리기 미룸" : "보통");
export function BalanceChip({ b }: { b: BalanceView | null | undefined }) {
  if (!b?.lines.length) return <span className="text-[13px] text-ink-2">근거 없음</span>;
  const tip = b.lines.map((l) => `${l.label}: ${l.ter === null ? "자료 부족" : ["하위 1/3", "가운데", "상위 1/3"][l.ter]}${l.dir > 0 ? " → 좋았던 쪽" : l.dir < 0 ? " → 덜 좋았던 쪽" : ""}`).join("\n");
  const w = balanceWord(b.score);
  if (!b.usable) return <span className="chip chip-ref" title={tip}>참고 · {w}</span>;
  return <span className={`chip ${b.score > 0 ? "chip-good" : b.score < 0 ? "chip-hot" : "chip-mid"}`} title={tip}>{w}</span>;
}

export function DayText({ v }: { v: number | null | undefined }) {
  if (v === null || v === undefined) return <span className="text-[13px] text-ink-2">–</span>;
  return <span className={`text-[13px] ${v ? "text-ink" : "text-ink-2"}`}>{v > 0 ? "움직임 커질 쪽" : v < 0 ? "잦아들 쪽" : "보통"}</span>;
}

export function SizeText({ size }: { size: { w: number; asOf: string } | null }) {
  if (!size) return null;
  return <span className="text-xs tabular-nums text-ink-2" title={`변동성에 맞춘 비중: 지난 1년 변동성의 가운데 값 ÷ 지금 변동성 (${size.asOf} 기준, 매주 바꿈)`}>변동성 비중 <b className="font-semibold text-ink">×{size.w.toFixed(2)}</b></span>;
}

// 백분위 눈금: 1/3·2/3 경계와 오늘 위치
export function Track({ r, strong }: { r: number | null; strong?: boolean }) {
  return (
    <span className="relative block h-1.5 w-full rounded-full bg-line" aria-hidden>
      <span className="absolute -inset-y-0.5 left-1/3 w-px bg-ink-2/50" /><span className="absolute -inset-y-0.5 left-2/3 w-px bg-ink-2/50" />
      {r !== null && <span className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface ${strong ? "bg-ink" : "bg-ink-2"}`} style={{ left: `${Math.min(1, Math.max(0, r)) * 100}%` }} />}
    </span>
  );
}
