"use client";
// 모든 화면 위에 붙는 머리글: 세 화면 이동과 테마(시스템 → 반대 테마) 단추.
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "오늘 판단" },
  { href: "/chart", label: "차트" },
  { href: "/backtest", label: "지표 검증" },
] as const;

function toggleTheme() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) return;
  const system = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const shown = meta.content === "light" || meta.content === "dark" ? meta.content : system;
  const target = shown === "dark" ? "light" : "dark";
  meta.content = target === system ? "light dark" : target;
  try {
    if (target === system) localStorage.removeItem("color-scheme");
    else localStorage.setItem("color-scheme", target);
  } catch { /* 기억만 못 함 */ }
}

export default function AppHeader() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-30 border-b bg-surface">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-3 sm:gap-6 sm:px-6">
        <Link href="/" className="hidden items-center gap-2 text-[15px] font-bold sm:flex">
          {/* 탭 아이콘(src/app/icon.svg)과 같은 그림 */}
          <svg width="24" height="24" viewBox="0 0 64 64" className="rounded-[5px]" aria-hidden>
            <path fill="#334050" d="M0 0h64v64H0z" />
            <path fill="#1c8f6a" d="M0 0h20v64H0z" />
            <path fill="#cf7418" d="M44 0h20v64H44z" />
            <path d="M9 47 22 37l11 6 18-24" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="51" cy="19" r="6.5" fill="#fff" />
          </svg>
          시장 국면 판독
        </Link>
        <nav aria-label="화면" className="flex h-full flex-1 gap-1">
          {TABS.map((t) => {
            const on = path === t.href;
            return (
              <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
                className={`relative flex items-center px-3 text-sm ${on ? "font-semibold text-ink after:absolute after:inset-x-2 after:bottom-0 after:border-b-[3px] after:border-accent" : "text-ink-2 hover:text-ink"}`}>
                {t.label}
              </Link>
            );
          })}
        </nav>
        <button type="button" onClick={toggleTheme} className="btn w-9 px-0" aria-label="밝은 테마와 어두운 테마 바꾸기" title="밝은 테마 ↔ 어두운 테마">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M9 2a7 7 0 0 1 0 14z" fill="currentColor" /></svg>
        </button>
      </div>
    </header>
  );
}
