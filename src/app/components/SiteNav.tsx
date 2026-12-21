// 세 화면(차트·전체 현황·지표 검증)을 오가는 탭. 지금 화면은 진하게 표시합니다.
const TABS = [
  { href: "/", label: "차트" },
  { href: "/overview", label: "전체 현황" },
  { href: "/backtest", label: "지표 검증" },
] as const;

export default function SiteNav({ current }: { current: "/" | "/overview" | "/backtest" }) {
  return (
    <nav aria-label="화면" className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
      {TABS.map((t) => (
        <a
          key={t.href}
          href={t.href}
          aria-current={t.href === current ? "page" : undefined}
          className={`flex-1 rounded-md px-3 py-1.5 text-center whitespace-nowrap ${t.href === current ? "bg-background font-semibold text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
        >
          {t.label}
        </a>
      ))}
    </nav>
  );
}
