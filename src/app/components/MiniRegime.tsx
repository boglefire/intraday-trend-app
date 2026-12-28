// 작은 추이 그림: 최근 90거래일 종가 위에 그날그날의 스윙 판단을 배경색으로 깝니다(큰 차트와 같은 색).
import type { Side } from "@/lib/overview";

export default function MiniRegime({ spark, ribbon, rule, width = 150, height = 38 }: { spark: number[]; ribbon: (Side | null)[]; rule: boolean; width?: number; height?: number }) {
  const n = spark.length;
  if (n < 2) return null;
  const x = (i: number) => (i / (n - 1)) * 100;
  const y = (v: number) => 36 - v * 0.32;
  const bands: { a: number; b: number; s: 1 | -1 }[] = [];
  ribbon.forEach((s, i) => {
    if (s !== 1 && s !== -1) return;
    const last = bands.at(-1);
    if (last && last.s === s && last.b === i - 1) last.b = i;
    else bands.push({ a: i, b: i, s });
  });
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" width={width} height={height} className="block w-full rounded lg:w-auto lg:max-w-full" aria-hidden>
      <rect width="100" height="40" fill="var(--raised)" />
      {bands.map((b) => (
        <rect key={b.a} x={Math.max(0, x(b.a - 0.5))} width={Math.min(100, x(b.b + 0.5)) - Math.max(0, x(b.a - 0.5))} height="40" fill={b.s === 1 ? "var(--good-line)" : "var(--hot-line)"} opacity={rule ? 0.6 : 0.28} />
      ))}
      <polyline points={spark.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ")} fill="none" stroke="var(--ink)" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
